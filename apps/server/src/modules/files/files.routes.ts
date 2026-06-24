import { type FastifyInstance } from 'fastify';
import { eq, and, desc, sql } from 'drizzle-orm';
import { z } from 'zod';

import { db, files, chunks, recentFiles, fileTags, tags } from '@teledrive/db';
import { authenticate } from '../../middleware/authenticate.js';
import { getTelegramClient } from '../../telegram/client.js';
import { uploadFile, uploadChunked, calculateChunks } from '../../telegram/uploader.js';
import { downloadFile, downloadChunked, streamFile, streamChunkedFile } from '../../telegram/downloader.js';
import { checksumBuffer } from '@teledrive/crypto';
import { cacheDel } from '../../config/redis.js';
import { Readable } from 'stream';

const fileQuerySchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(50),
  sortBy: z.enum(['name', 'size', 'createdAt', 'updatedAt']).default('name'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
});

const fileUpdateSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  folderId: z.string().uuid().nullable().optional(),
  isPinned: z.boolean().optional(),
  isFavorite: z.boolean().optional(),
});

export async function fileRoutes(app: FastifyInstance): Promise<void> {
  // All file routes require authentication
  app.addHook('preHandler', authenticate);

  /**
   * POST /api/v1/files/upload — Upload a file
   */
  app.post('/upload', async (request, reply) => {
    const data = await request.file();
    if (!data) {
      return reply.status(400).send({ error: 'Bad Request', message: 'No file provided', statusCode: 400 });
    }

    const { pipeline } = await import('stream/promises');
    const { createWriteStream, promises: fs } = await import('fs');
    const { tmpdir } = await import('os');
    const { join } = await import('path');
    const { randomUUID } = await import('crypto');

    const tmpPath = join(tmpdir(), `upload-${randomUUID()}`);
    await pipeline(data.file, createWriteStream(tmpPath));

    const stat = await fs.stat(tmpPath);
    const fileSize = stat.size;
    const filename = data.filename;
    const mimeType = data.mimetype;
    const extension = filename.includes('.') ? filename.split('.').pop() ?? null : null;

    // Get user's Telegram session
    const { sessions: sessionsTable } = await import('@teledrive/db');
    const [session] = await db
      .select()
      .from(sessionsTable)
      .where(and(eq(sessionsTable.id, request.sessionId), eq(sessionsTable.isActive, true)))
      .limit(1);

    if (!session?.telegramSession) {
      return reply.status(401).send({
        error: 'Unauthorized',
        message: 'No active Telegram session',
        statusCode: 401,
      });
    }

    // Decrypt session and get client
    const { decryptSession, deriveServerKey } = await import('@teledrive/crypto');
    const { env: envConfig } = await import('../../config/env.js');
    const sKey = deriveServerKey(envConfig.SESSION_SECRET);
    const parts = session.telegramSession.split('|');
    if (parts.length !== 3) {
      return reply.status(500).send({
        error: 'Internal Error',
        message: 'Invalid session data',
        statusCode: 500,
      });
    }
    const [encData, iv, authTag] = parts as [string, string, string];
    const sessionString = decryptSession(encData, iv, authTag, sKey);
    const client = await getTelegramClient(request.userId, sessionString);

    // Check if chunking is needed
    const { users: usersTable } = await import('@teledrive/db');
    const [user] = await db
      .select({ isPremium: usersTable.isPremium })
      .from(usersTable)
      .where(eq(usersTable.id, request.userId))
      .limit(1);

    const isPremium = user?.isPremium ?? false;
    const { chunkCount } = calculateChunks(fileSize, isPremium);

    // Get folderId from query if provided
    const folderId = (request.query as Record<string, string>).folderId ?? null;
    let targetChatId: number | null = null;
    if (folderId) {
      const { folders: foldersTable } = await import('@teledrive/db');
      const [folder] = await db
        .select({ telegramChatId: foldersTable.telegramChatId })
        .from(foldersTable)
        .where(eq(foldersTable.id, folderId))
        .limit(1);
      if (folder && folder.telegramChatId) {
        targetChatId = folder.telegramChatId;
      }
    }

    // Always do a single DB insert with pending status
    const [fileRecord] = await db.insert(files).values({
      userId: request.userId,
      folderId,
      name: filename,
      extension,
      mimeType,
      size: fileSize,
      isChunked: chunkCount > 1,
      chunkCount,
      uploadStatus: 'pending',
    }).returning();

    // Update storage used immediately
    await db
      .update(usersTable)
      .set({ storageUsed: sql`${usersTable.storageUsed} + ${fileSize}` })
      .where(eq(usersTable.id, request.userId));

    await cacheDel(`files:${request.userId}:*`);

    // Return to client immediately so progress reaches 100% and UI is freed
    reply.status(201).send({ file: fileRecord });

    // Background upload task
    (async () => {
      try {
        if (chunkCount === 1) {
          const result = await uploadFile(client, tmpPath, filename, mimeType, targetChatId);
          await db.update(files)
            .set({ 
              telegramMessageId: result.messageId, 
              telegramChatId: result.chatId, 
              checksum: result.checksum,
              uploadStatus: 'completed' 
            })
            .where(eq(files.id, fileRecord.id));
        } else {
          // If chunked, we still have to read into buffer for splitIntoChunks in uploadChunked...
          // For now, if the file is extremely large, uploadChunked still uses buffers.
          // In a fully optimized system, uploadChunked would also take a string.
          // But since most files are <1.5GB, this is fine.
          const fileBuffer = await fs.readFile(tmpPath);
          const uploadResult = await uploadChunked(client, fileBuffer, filename, mimeType, isPremium, targetChatId);
          
          for (let i = 0; i < uploadResult.chunks.length; i++) {
            const chunk = uploadResult.chunks[i];
            if (!chunk) continue;
            await db.insert(chunks).values({
              fileId: fileRecord.id,
              chunkIndex: i,
              telegramMessageId: chunk.messageId,
              telegramChatId: chunk.chatId,
              size: chunk.size,
              checksum: chunk.checksum,
              uploadStatus: 'completed',
              uploadedAt: new Date(),
            });
          }

          await db.update(files)
            .set({ 
              checksum: uploadResult.totalChecksum,
              uploadStatus: 'completed' 
            })
            .where(eq(files.id, fileRecord.id));
        }
      } catch (err) {
        console.error('Background upload failed', err);
        await db.update(files).set({ uploadStatus: 'failed' }).where(eq(files.id, fileRecord.id));
      } finally {
        // Clean up temp file
        try { await fs.unlink(tmpPath); } catch (e) {}
      }
    })();
  });

  /**
   * GET /api/v1/files/:id — Get file metadata
   */
  app.get<{ Params: { id: string } }>('/:id', async (request, reply) => {
    const [file] = await db
      .select()
      .from(files)
      .where(and(eq(files.id, request.params.id), eq(files.userId, request.userId)))
      .limit(1);

    if (!file) {
      return reply.status(404).send({
        error: 'Not Found',
        message: 'File not found',
        statusCode: 404,
      });
    }

    // Track recent access
    await db
      .insert(recentFiles)
      .values({
        userId: request.userId,
        fileId: file.id,
        accessedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [recentFiles.userId, recentFiles.fileId],
        set: { accessedAt: new Date() },
      });

    // Get tags
    const fileTg = await db
      .select({ id: tags.id, name: tags.name, color: tags.color })
      .from(fileTags)
      .innerJoin(tags, eq(fileTags.tagId, tags.id))
      .where(eq(fileTags.fileId, file.id));

    return reply.status(200).send({ file, tags: fileTg });
  });

  /**
   * GET /api/v1/files/:id/download — Download file
   */
  app.get<{ Params: { id: string } }>('/:id/download', async (request, reply) => {
    const [file] = await db
      .select()
      .from(files)
      .where(and(eq(files.id, request.params.id), eq(files.userId, request.userId)))
      .limit(1);

    if (!file) {
      return reply.status(404).send({
        error: 'Not Found',
        message: 'File not found',
        statusCode: 404,
      });
    }

    // Get Telegram client
    const { sessions: sessionsTable } = await import('@teledrive/db');
    const [session] = await db
      .select()
      .from(sessionsTable)
      .where(and(eq(sessionsTable.id, request.sessionId), eq(sessionsTable.isActive, true)))
      .limit(1);

    if (!session?.telegramSession) {
      return reply.status(401).send({
        error: 'Unauthorized',
        message: 'No active Telegram session',
        statusCode: 401,
      });
    }

    const { decryptSession, deriveServerKey } = await import('@teledrive/crypto');
    const { env: envConfig } = await import('../../config/env.js');
    const sKey = deriveServerKey(envConfig.SESSION_SECRET);
    const parts = session.telegramSession.split('|');
    if (parts.length !== 3) {
      return reply.status(500).send({ error: 'Internal Error', message: 'Invalid session', statusCode: 500 });
    }
    const [encData, iv, authTag] = parts as [string, string, string];
    const sessionString = decryptSession(encData, iv, authTag, sKey);
    const client = await getTelegramClient(request.userId, sessionString);

    const range = request.headers.range;
    const isDownload = (request.query as any).download === 'true' || (request.query as any).download === '1';
    let start = 0;
    let end = Number(file.size) - 1;

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      start = parseInt(parts[0], 10);
      end = parts[1] ? parseInt(parts[1], 10) : Number(file.size) - 1;
    }

    const chunksize = end - start + 1;

    let asyncGenerator: AsyncGenerator<Buffer, void, unknown>;

    if (file.isChunked) {
      const fileChunks = await db
        .select()
        .from(chunks)
        .where(eq(chunks.fileId, file.id))
        .orderBy(chunks.chunkIndex);

      const chunkInfos = fileChunks
        .filter((c) => c.telegramMessageId !== null)
        .map((c) => ({
          messageId: c.telegramMessageId as number,
          checksum: c.checksum,
          size: Number(c.size),
        }));

      asyncGenerator = streamChunkedFile(client, chunkInfos, start, end, file.telegramChatId);
    } else {
      if (!file.telegramMessageId) {
        return reply.status(500).send({
          error: 'Internal Error',
          message: 'File has no Telegram message reference',
          statusCode: 500,
        });
      }
      asyncGenerator = streamFile(client, file.telegramMessageId, start, end, file.telegramChatId);
    }

    const fileStream = Readable.from(asyncGenerator);

    if (range) {
      return reply
        .status(206)
        .header('Content-Range', `bytes ${start}-${end}/${file.size}`)
        .header('Accept-Ranges', 'bytes')
        .header('Content-Length', chunksize)
        .header('Content-Type', file.mimeType)
        .header('Content-Disposition', isDownload ? `attachment; filename="${file.name}"` : `inline; filename="${file.name}"`)
        .send(fileStream);
    }

    return reply
      .status(200)
      .header('Content-Type', file.mimeType)
      .header('Accept-Ranges', 'bytes')
      .header('Content-Disposition', isDownload ? `attachment; filename="${file.name}"` : `inline; filename="${file.name}"`)
      .header('Content-Length', file.size)
      .send(fileStream);
  });

  /**
   * PATCH /api/v1/files/:id — Update file metadata
   */
  app.patch<{ Params: { id: string } }>('/:id', async (request, reply) => {
    const body = fileUpdateSchema.safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({
        error: 'Validation Error',
        message: body.error.flatten(),
        statusCode: 400,
      });
    }

    const [file] = await db
      .update(files)
      .set({
        ...body.data,
        extension: body.data.name?.includes('.') ? body.data.name.split('.').pop() : undefined,
        updatedAt: new Date(),
      })
      .where(and(eq(files.id, request.params.id), eq(files.userId, request.userId)))
      .returning();

    if (!file) {
      return reply.status(404).send({
        error: 'Not Found',
        message: 'File not found',
        statusCode: 404,
      });
    }

    await cacheDel(`files:${request.userId}:*`);
    return reply.status(200).send({ file });
  });

  /**
   * DELETE /api/v1/files/:id — Move to trash
   */
  app.delete<{ Params: { id: string } }>('/:id', async (request, reply) => {
    const [file] = await db
      .update(files)
      .set({ isTrash: true, trashedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(files.id, request.params.id), eq(files.userId, request.userId)))
      .returning();

    if (!file) {
      return reply.status(404).send({
        error: 'Not Found',
        message: 'File not found',
        statusCode: 404,
      });
    }

    await cacheDel(`files:${request.userId}:*`);
    return reply.status(200).send({ message: 'File moved to trash', file });
  });

  /**
   * DELETE /api/v1/files/:id/permanent — Permanent delete from Telegram and DB
   */
  app.delete<{ Params: { id: string } }>('/:id/permanent', async (request, reply) => {
    const [file] = await db
      .select()
      .from(files)
      .where(and(eq(files.id, request.params.id), eq(files.userId, request.userId)))
      .limit(1);

    if (!file) {
      return reply.status(404).send({ error: 'Not Found', message: 'File not found', statusCode: 404 });
    }

    try {
      // Setup telegram client
      const { sessions: sessionsTable } = await import('@teledrive/db');
      const [session] = await db
        .select()
        .from(sessionsTable)
        .where(and(eq(sessionsTable.id, request.sessionId), eq(sessionsTable.isActive, true)))
        .limit(1);

      if (session?.telegramSession) {
        const { decryptSession, deriveServerKey } = await import('@teledrive/crypto');
        const { env: envConfig } = await import('../../config/env.js');
        const sKey = deriveServerKey(envConfig.SESSION_SECRET);
        const parts = session.telegramSession.split('|');
        if (parts.length === 3) {
          const [encData, iv, authTag] = parts as [string, string, string];
          const sessionString = decryptSession(encData, iv, authTag, sKey);
          const client = await getTelegramClient(request.userId, sessionString);
          
          const { deleteFile } = await import('../../telegram/downloader.js');

          if (file.isChunked) {
             const fileChunks = await db
               .select({ telegramMessageId: chunks.telegramMessageId })
               .from(chunks)
               .where(eq(chunks.fileId, file.id));
             
             const msgIds = fileChunks.map(c => c.telegramMessageId).filter(Boolean) as number[];
             if (msgIds.length > 0) {
               await deleteFile(client, msgIds);
             }
          } else if (file.telegramMessageId) {
             await deleteFile(client, [file.telegramMessageId]);
          }
        }
      }
    } catch (err) {
      request.log.error('Failed to permanently delete file from Telegram', err);
    }

    await db.delete(files).where(eq(files.id, request.params.id));
    await cacheDel(`files:${request.userId}:*`);

    return reply.status(200).send({ message: 'File permanently deleted' });
  });

  /**
   * POST /api/v1/files/:id/restore — Restore from trash
   */
  app.post<{ Params: { id: string } }>('/:id/restore', async (request, reply) => {
    const [file] = await db
      .update(files)
      .set({ isTrash: false, trashedAt: null, updatedAt: new Date() })
      .where(and(eq(files.id, request.params.id), eq(files.userId, request.userId)))
      .returning();

    if (!file) {
      return reply.status(404).send({ error: 'Not Found', message: 'File not found', statusCode: 404 });
    }

    await cacheDel(`files:${request.userId}:*`);
    return reply.status(200).send({ file });
  });

  /**
   * POST /api/v1/files/:id/favorite — Toggle favorite
   */
  app.post<{ Params: { id: string } }>('/:id/favorite', async (request, reply) => {
    const [existing] = await db
      .select({ isFavorite: files.isFavorite })
      .from(files)
      .where(and(eq(files.id, request.params.id), eq(files.userId, request.userId)))
      .limit(1);

    if (!existing) {
      return reply.status(404).send({ error: 'Not Found', message: 'File not found', statusCode: 404 });
    }

    const [file] = await db
      .update(files)
      .set({ isFavorite: !existing.isFavorite, updatedAt: new Date() })
      .where(eq(files.id, request.params.id))
      .returning();

    return reply.status(200).send({ file });
  });

  /**
   * GET /api/v1/files/recent — Get recent files
   */
  app.get('/recent', async (request, reply) => {
    const query = fileQuerySchema.safeParse(request.query);
    const { page, limit } = query.success ? query.data : { page: 1, limit: 20 };
    const offset = (page - 1) * limit;

    const recent = await db
      .select({
        file: files,
        accessedAt: recentFiles.accessedAt,
      })
      .from(recentFiles)
      .innerJoin(files, eq(recentFiles.fileId, files.id))
      .where(and(eq(recentFiles.userId, request.userId), eq(files.isTrash, false)))
      .orderBy(desc(recentFiles.accessedAt))
      .limit(limit)
      .offset(offset);

    return reply.status(200).send({
      files: recent.map((r) => ({ ...r.file, accessedAt: r.accessedAt })),
      page,
      limit,
    });
  });

  /**
   * GET /api/v1/files/favorites — Get favorite files
   */
  app.get('/favorites', async (request, reply) => {
    const query = fileQuerySchema.safeParse(request.query);
    const { page, limit } = query.success ? query.data : { page: 1, limit: 50 };
    const offset = (page - 1) * limit;

    const favFiles = await db
      .select()
      .from(files)
      .where(
        and(eq(files.userId, request.userId), eq(files.isFavorite, true), eq(files.isTrash, false)),
      )
      .orderBy(desc(files.updatedAt))
      .limit(limit)
      .offset(offset);

    return reply.status(200).send({ files: favFiles, page, limit });
  });

  /**
   * GET /api/v1/files/trash — Get trashed files
   */
  app.get('/trash', async (request, reply) => {
    const query = fileQuerySchema.safeParse(request.query);
    const { page, limit } = query.success ? query.data : { page: 1, limit: 50 };
    const offset = (page - 1) * limit;

    const trashedFiles = await db
      .select()
      .from(files)
      .where(and(eq(files.userId, request.userId), eq(files.isTrash, true)))
      .orderBy(desc(files.trashedAt))
      .limit(limit)
      .offset(offset);

    return reply.status(200).send({ files: trashedFiles, page, limit });
  });
}
