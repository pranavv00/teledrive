import { type FastifyInstance } from 'fastify';
import { eq, and, isNull, asc } from 'drizzle-orm';
import { z } from 'zod';

import { db, folders, files } from '@teledrive/db';
import { authenticate } from '../../middleware/authenticate.js';
import { cacheDel } from '../../config/redis.js';

const createFolderSchema = z.object({
  name: z.string().min(1).max(255),
  parentId: z.string().uuid().nullable().optional(),
  color: z.string().max(20).optional(),
  icon: z.string().max(50).optional(),
});

const updateFolderSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  parentId: z.string().uuid().nullable().optional(),
  color: z.string().max(20).nullable().optional(),
  icon: z.string().max(50).nullable().optional(),
  isPinned: z.boolean().optional(),
  isFavorite: z.boolean().optional(),
});

export async function folderRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);

  /**
   * POST /api/v1/folders — Create folder
   */
  app.post('/', async (request, reply) => {
    const body = createFolderSchema.safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({
        error: 'Validation Error',
        message: body.error.flatten(),
        statusCode: 400,
      });
    }

    let parentPath = '/';
    let parentDepth = 0;

    if (body.data.parentId) {
      const [parent] = await db
        .select({ path: folders.path, depth: folders.depth })
        .from(folders)
        .where(and(eq(folders.id, body.data.parentId), eq(folders.userId, request.userId)))
        .limit(1);

      if (!parent) {
        return reply.status(404).send({
          error: 'Not Found',
          message: 'Parent folder not found',
          statusCode: 404,
        });
      }

      parentPath = parent.path;
      parentDepth = parent.depth;
    }

    let telegramChatId: number | null = null;
    try {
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
          const { getTelegramClient } = await import('../../telegram/client.js');
          const client = await getTelegramClient(request.userId, sessionString);
          const { Api } = await import('telegram/tl/index.js');
          
          const result = await client.invoke(
            new Api.channels.CreateChannel({
              broadcast: true,
              megagroup: false,
              title: body.data.name,
              about: 'TeleDrive Storage Folder',
            })
          ) as any;
          
          if (result && result.chats && result.chats.length > 0) {
            telegramChatId = Number(result.chats[0].id);
          }
        }
      }
    } catch (err) {
      request.log.error('Failed to create Telegram channel for folder:', err);
    }

    const [folder] = await db.insert(folders).values({
      userId: request.userId,
      name: body.data.name,
      parentId: body.data.parentId ?? null,
      path: `${parentPath}${body.data.name}/`,
      depth: parentDepth + 1,
      color: body.data.color,
      icon: body.data.icon,
      telegramChatId,
    }).returning();

    await cacheDel(`folders:${request.userId}:*`);

    return reply.status(201).send({ folder });
  });

  /**
   * GET /api/v1/folders/root — Get root folder contents
   */
  app.get('/root', async (request, reply) => {
    const rootFolders = await db
      .select()
      .from(folders)
      .where(
        and(
          eq(folders.userId, request.userId),
          isNull(folders.parentId),
          eq(folders.isTrash, false),
        ),
      )
      .orderBy(asc(folders.name));

    const rootFiles = await db
      .select()
      .from(files)
      .where(
        and(
          eq(files.userId, request.userId),
          isNull(files.folderId),
          eq(files.isTrash, false),
        ),
      )
      .orderBy(asc(files.name));

    return reply.status(200).send({
      folders: rootFolders,
      files: rootFiles,
      path: '/',
      breadcrumb: [{ id: null, name: 'My Drive', path: '/' }],
    });
  });

  /**
   * GET /api/v1/folders/:id — Get folder contents
   */
  app.get<{ Params: { id: string } }>('/:id', async (request, reply) => {
    const [folder] = await db
      .select()
      .from(folders)
      .where(and(eq(folders.id, request.params.id), eq(folders.userId, request.userId)))
      .limit(1);

    if (!folder) {
      return reply.status(404).send({
        error: 'Not Found',
        message: 'Folder not found',
        statusCode: 404,
      });
    }

    const childFolders = await db
      .select()
      .from(folders)
      .where(
        and(
          eq(folders.userId, request.userId),
          eq(folders.parentId, folder.id),
          eq(folders.isTrash, false),
        ),
      )
      .orderBy(asc(folders.name));

    const childFiles = await db
      .select()
      .from(files)
      .where(
        and(
          eq(files.userId, request.userId),
          eq(files.folderId, folder.id),
          eq(files.isTrash, false),
        ),
      )
      .orderBy(asc(files.name));

    // Build breadcrumb
    const breadcrumb = await buildBreadcrumb(folder.id, request.userId);

    return reply.status(200).send({
      folder,
      folders: childFolders,
      files: childFiles,
      breadcrumb,
    });
  });

  /**
   * GET /api/v1/folders/:id/tree — Get folder tree (recursive)
   */
  app.get<{ Params: { id: string } }>('/:id/tree', async (request, reply) => {
    const tree = await buildFolderTree(request.params.id, request.userId);
    return reply.status(200).send({ tree });
  });

  /**
   * PATCH /api/v1/folders/:id — Update folder
   */
  app.patch<{ Params: { id: string } }>('/:id', async (request, reply) => {
    const body = updateFolderSchema.safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({
        error: 'Validation Error',
        message: body.error.flatten(),
        statusCode: 400,
      });
    }

    const updateData: Record<string, unknown> = { updatedAt: new Date() };
    if (body.data.name !== undefined) updateData.name = body.data.name;
    if (body.data.color !== undefined) updateData.color = body.data.color;
    if (body.data.icon !== undefined) updateData.icon = body.data.icon;
    if (body.data.isPinned !== undefined) updateData.isPinned = body.data.isPinned;
    if (body.data.isFavorite !== undefined) updateData.isFavorite = body.data.isFavorite;

    if (body.data.parentId !== undefined) {
      // Moving folder - recalculate path
      let newPath = '/';
      let newDepth = 0;

      if (body.data.parentId !== null) {
        const [newParent] = await db
          .select({ path: folders.path, depth: folders.depth })
          .from(folders)
          .where(and(eq(folders.id, body.data.parentId), eq(folders.userId, request.userId)))
          .limit(1);

        if (!newParent) {
          return reply.status(404).send({
            error: 'Not Found',
            message: 'Target parent folder not found',
            statusCode: 404,
          });
        }
        newPath = newParent.path;
        newDepth = newParent.depth;
      }

      const currentName = body.data.name ?? '';
      updateData.parentId = body.data.parentId;
      updateData.depth = newDepth + 1;

      if (currentName) {
        updateData.path = `${newPath}${currentName}/`;
      }
    }

    if (body.data.name !== undefined) {
      // Find the folder to get telegramChatId
      const [existingFolder] = await db
        .select({ telegramChatId: folders.telegramChatId })
        .from(folders)
        .where(and(eq(folders.id, request.params.id), eq(folders.userId, request.userId)))
        .limit(1);

      if (existingFolder && existingFolder.telegramChatId) {
        try {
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
              const { getTelegramClient } = await import('../../telegram/client.js');
              const client = await getTelegramClient(request.userId, sessionString);
              const { Api } = await import('telegram/tl/index.js');
              
              await client.invoke(
                new Api.channels.EditTitle({
                  channel: existingFolder.telegramChatId,
                  title: body.data.name,
                })
              );
            }
          }
        } catch (err) {
          request.log.error('Failed to rename Telegram channel for folder:', err);
        }
      }
    }

    const [folder] = await db
      .update(folders)
      .set(updateData)
      .where(and(eq(folders.id, request.params.id), eq(folders.userId, request.userId)))
      .returning();

    if (!folder) {
      return reply.status(404).send({
        error: 'Not Found',
        message: 'Folder not found',
        statusCode: 404,
      });
    }

    await cacheDel(`folders:${request.userId}:*`);
    return reply.status(200).send({ folder });
  });

  /**
   * DELETE /api/v1/folders/:id — Trash folder recursively
   */
  app.delete<{ Params: { id: string } }>('/:id', async (request, reply) => {
    const [folder] = await db
      .select()
      .from(folders)
      .where(and(eq(folders.id, request.params.id), eq(folders.userId, request.userId)))
      .limit(1);

    if (!folder) {
      return reply.status(404).send({
        error: 'Not Found',
        message: 'Folder not found',
        statusCode: 404,
      });
    }

    // Trash this folder and all children
    await trashFolderRecursive(folder.id, request.userId);

    await cacheDel(`folders:${request.userId}:*`);
    await cacheDel(`files:${request.userId}:*`);

    return reply.status(200).send({ message: 'Folder moved to trash' });
  });

  /**
   * POST /api/v1/folders/:id/restore — Restore folder
   */
  app.post<{ Params: { id: string } }>('/:id/restore', async (request, reply) => {
    await restoreFolderRecursive(request.params.id, request.userId);

    await cacheDel(`folders:${request.userId}:*`);
    await cacheDel(`files:${request.userId}:*`);

    return reply.status(200).send({ message: 'Folder restored' });
  });

  /**
   * GET /api/v1/folders/breadcrumb/:id — Get breadcrumb path
   */
  app.get<{ Params: { id: string } }>('/breadcrumb/:id', async (request, reply) => {
    const breadcrumb = await buildBreadcrumb(request.params.id, request.userId);
    return reply.status(200).send({ breadcrumb });
  });
}

async function buildBreadcrumb(folderId: string, userId: string) {
  const crumbs: { id: string | null; name: string; path: string }[] = [
    { id: null, name: 'My Drive', path: '/' },
  ];

  let currentId: string | null = folderId;

  while (currentId) {
    const [folder] = await db
      .select({ id: folders.id, name: folders.name, path: folders.path, parentId: folders.parentId })
      .from(folders)
      .where(and(eq(folders.id, currentId), eq(folders.userId, userId)))
      .limit(1);

    if (!folder) break;
    crumbs.splice(1, 0, { id: folder.id, name: folder.name, path: folder.path });
    currentId = folder.parentId;
  }

  return crumbs;
}

async function buildFolderTree(folderId: string, userId: string): Promise<unknown> {
  const [folder] = await db
    .select()
    .from(folders)
    .where(and(eq(folders.id, folderId), eq(folders.userId, userId)))
    .limit(1);

  if (!folder) return null;

  const children = await db
    .select()
    .from(folders)
    .where(and(eq(folders.parentId, folderId), eq(folders.userId, userId), eq(folders.isTrash, false)))
    .orderBy(asc(folders.name));

  const childTrees = await Promise.all(
    children.map((child) => buildFolderTree(child.id, userId)),
  );

  return {
    ...folder,
    children: childTrees.filter(Boolean),
  };
}

async function trashFolderRecursive(folderId: string, userId: string): Promise<void> {
  const now = new Date();

  // Trash the folder
  await db
    .update(folders)
    .set({ isTrash: true, trashedAt: now, updatedAt: now })
    .where(and(eq(folders.id, folderId), eq(folders.userId, userId)));

  // Trash files in this folder
  await db
    .update(files)
    .set({ isTrash: true, trashedAt: now, updatedAt: now })
    .where(and(eq(files.folderId, folderId), eq(files.userId, userId)));

  // Find child folders and recurse
  const childFolders = await db
    .select({ id: folders.id })
    .from(folders)
    .where(and(eq(folders.parentId, folderId), eq(folders.userId, userId)));

  for (const child of childFolders) {
    await trashFolderRecursive(child.id, userId);
  }
}

async function restoreFolderRecursive(folderId: string, userId: string): Promise<void> {
  const now = new Date();

  await db
    .update(folders)
    .set({ isTrash: false, trashedAt: null, updatedAt: now })
    .where(and(eq(folders.id, folderId), eq(folders.userId, userId)));

  await db
    .update(files)
    .set({ isTrash: false, trashedAt: null, updatedAt: now })
    .where(and(eq(files.folderId, folderId), eq(files.userId, userId)));

  const childFolders = await db
    .select({ id: folders.id })
    .from(folders)
    .where(and(eq(folders.parentId, folderId), eq(folders.userId, userId)));

  for (const child of childFolders) {
    await restoreFolderRecursive(child.id, userId);
  }
}
