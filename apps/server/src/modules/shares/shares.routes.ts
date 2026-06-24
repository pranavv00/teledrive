import { type FastifyInstance } from 'fastify';
import { eq, and, desc } from 'drizzle-orm';
import { z } from 'zod';
import { createHash } from 'node:crypto';

import { db, shares, files, folders } from '@teledrive/db';
import { generateShareToken } from '@teledrive/crypto';
import { authenticate, optionalAuth } from '../../middleware/authenticate.js';

const createShareSchema = z.object({
  fileId: z.string().uuid().optional(),
  folderId: z.string().uuid().optional(),
  permission: z.enum(['viewer', 'editor', 'owner']).default('viewer'),
  isPublic: z.boolean().default(false),
  password: z.string().min(1).optional(),
  expiresAt: z.string().datetime().optional(),
  maxDownloads: z.number().min(1).optional(),
}).refine((data) => data.fileId || data.folderId, {
  message: 'Either fileId or folderId must be provided',
});

const updateShareSchema = z.object({
  permission: z.enum(['viewer', 'editor', 'owner']).optional(),
  isPublic: z.boolean().optional(),
  password: z.string().min(1).nullable().optional(),
  expiresAt: z.string().datetime().nullable().optional(),
  maxDownloads: z.number().min(1).nullable().optional(),
  isActive: z.boolean().optional(),
});

const accessShareSchema = z.object({
  password: z.string().optional(),
});

function hashPassword(password: string): string {
  return createHash('sha256').update(password).digest('hex');
}

export async function shareRoutes(app: FastifyInstance): Promise<void> {
  /**
   * POST /api/v1/shares — Create share link (authenticated)
   */
  app.post('/', { preHandler: [authenticate] }, async (request, reply) => {
    const body = createShareSchema.safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({
        error: 'Validation Error',
        message: body.error.flatten(),
        statusCode: 400,
      });
    }

    // Verify ownership
    if (body.data.fileId) {
      const [file] = await db
        .select({ id: files.id })
        .from(files)
        .where(and(eq(files.id, body.data.fileId), eq(files.userId, request.userId)))
        .limit(1);

      if (!file) {
        return reply.status(404).send({
          error: 'Not Found',
          message: 'File not found',
          statusCode: 404,
        });
      }
    }

    if (body.data.folderId) {
      const [folder] = await db
        .select({ id: folders.id })
        .from(folders)
        .where(and(eq(folders.id, body.data.folderId), eq(folders.userId, request.userId)))
        .limit(1);

      if (!folder) {
        return reply.status(404).send({
          error: 'Not Found',
          message: 'Folder not found',
          statusCode: 404,
        });
      }
    }

    const shareToken = generateShareToken();
    const hashedPassword = body.data.password ? hashPassword(body.data.password) : null;

    const [share] = await db.insert(shares).values({
      fileId: body.data.fileId ?? null,
      folderId: body.data.folderId ?? null,
      ownerId: request.userId,
      shareToken,
      permission: body.data.permission,
      isPublic: body.data.isPublic,
      password: hashedPassword,
      expiresAt: body.data.expiresAt ? new Date(body.data.expiresAt) : null,
      maxDownloads: body.data.maxDownloads ?? null,
    }).returning();

    return reply.status(201).send({
      share: {
        ...share,
        shareUrl: `${request.protocol}://${request.hostname}/share/${shareToken}`,
      },
    });
  });

  /**
   * GET /api/v1/shares/:token — Access shared resource (public)
   */
  app.get<{ Params: { token: string } }>('/:token', {
    preHandler: [optionalAuth],
  }, async (request, reply) => {
    const [share] = await db
      .select()
      .from(shares)
      .where(and(eq(shares.shareToken, request.params.token), eq(shares.isActive, true)))
      .limit(1);

    if (!share) {
      return reply.status(404).send({
        error: 'Not Found',
        message: 'Share link not found or has been revoked',
        statusCode: 404,
      });
    }

    // Check expiry
    if (share.expiresAt && share.expiresAt < new Date()) {
      return reply.status(410).send({
        error: 'Gone',
        message: 'Share link has expired',
        statusCode: 410,
      });
    }

    // Check download limit
    if (share.maxDownloads && share.downloadCount >= share.maxDownloads) {
      return reply.status(410).send({
        error: 'Gone',
        message: 'Download limit reached',
        statusCode: 410,
      });
    }

    // Check password
    if (share.password) {
      const body = accessShareSchema.safeParse(request.query);
      const providedPassword = body.success ? body.data.password : undefined;

      if (!providedPassword || hashPassword(providedPassword) !== share.password) {
        return reply.status(200).send({
          requiresPassword: true,
          shareId: share.id,
        });
      }
    }

    // Fetch the shared resource
    let sharedItem: unknown = null;

    if (share.fileId) {
      const [file] = await db.select().from(files).where(eq(files.id, share.fileId)).limit(1);
      sharedItem = { type: 'file', file };
    }

    if (share.folderId) {
      const [folder] = await db.select().from(folders).where(eq(folders.id, share.folderId)).limit(1);
      const childFiles = await db
        .select()
        .from(files)
        .where(and(eq(files.folderId, share.folderId), eq(files.isTrash, false)));
      sharedItem = { type: 'folder', folder, files: childFiles };
    }

    return reply.status(200).send({
      share: {
        permission: share.permission,
        expiresAt: share.expiresAt,
      },
      item: sharedItem,
    });
  });

  /**
   * GET /api/v1/shares/my — List my shares
   */
  app.get('/my', { preHandler: [authenticate] }, async (request, reply) => {
    const myShares = await db
      .select()
      .from(shares)
      .where(and(eq(shares.ownerId, request.userId), eq(shares.isActive, true)))
      .orderBy(desc(shares.createdAt));

    return reply.status(200).send({ shares: myShares });
  });

  /**
   * PATCH /api/v1/shares/:id — Update share settings
   */
  app.patch<{ Params: { id: string } }>('/:id', {
    preHandler: [authenticate],
  }, async (request, reply) => {
    const body = updateShareSchema.safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({
        error: 'Validation Error',
        message: body.error.flatten(),
        statusCode: 400,
      });
    }

    const updateData: Record<string, unknown> = {};
    if (body.data.permission !== undefined) updateData.permission = body.data.permission;
    if (body.data.isPublic !== undefined) updateData.isPublic = body.data.isPublic;
    if (body.data.isActive !== undefined) updateData.isActive = body.data.isActive;
    if (body.data.maxDownloads !== undefined) updateData.maxDownloads = body.data.maxDownloads;
    if (body.data.expiresAt !== undefined) {
      updateData.expiresAt = body.data.expiresAt ? new Date(body.data.expiresAt) : null;
    }
    if (body.data.password !== undefined) {
      updateData.password = body.data.password ? hashPassword(body.data.password) : null;
    }

    const [share] = await db
      .update(shares)
      .set(updateData)
      .where(and(eq(shares.id, request.params.id), eq(shares.ownerId, request.userId)))
      .returning();

    if (!share) {
      return reply.status(404).send({
        error: 'Not Found',
        message: 'Share not found',
        statusCode: 404,
      });
    }

    return reply.status(200).send({ share });
  });

  /**
   * DELETE /api/v1/shares/:id — Revoke share
   */
  app.delete<{ Params: { id: string } }>('/:id', {
    preHandler: [authenticate],
  }, async (request, reply) => {
    const [share] = await db
      .update(shares)
      .set({ isActive: false })
      .where(and(eq(shares.id, request.params.id), eq(shares.ownerId, request.userId)))
      .returning();

    if (!share) {
      return reply.status(404).send({
        error: 'Not Found',
        message: 'Share not found',
        statusCode: 404,
      });
    }

    return reply.status(200).send({ message: 'Share revoked' });
  });
}
