import { type FastifyInstance } from 'fastify';
import { eq, and, desc, sql } from 'drizzle-orm';

import { db, users, devices, auditLogs, files } from '@teledrive/db';
import { authenticate } from '../../middleware/authenticate.js';

export async function userRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);

  /**
   * GET /api/v1/users/me — Current user profile
   */
  app.get('/me', async (request, reply) => {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, request.userId))
      .limit(1);

    if (!user) {
      return reply.status(404).send({
        error: 'Not Found',
        message: 'User not found',
        statusCode: 404,
      });
    }

    return reply.status(200).send({
      user: {
        id: user.id,
        telegramId: user.telegramId,
        firstName: user.firstName,
        lastName: user.lastName,
        username: user.username,
        avatarUrl: user.avatarUrl,
        isPremium: user.isPremium,
        storageUsed: user.storageUsed,
        encryptionEnabled: user.encryptionEnabled,
        createdAt: user.createdAt,
        lastActiveAt: user.lastActiveAt,
      },
    });
  });

  /**
   * PATCH /api/v1/users/me — Update profile/settings
   */
  app.patch('/me', async (request, reply) => {
    const body = request.body as Record<string, unknown>;

    const updateData: Record<string, unknown> = { updatedAt: new Date() };
    if (typeof body.encryptionEnabled === 'boolean') {
      updateData.encryptionEnabled = body.encryptionEnabled;
    }
    if (typeof body.encryptionSalt === 'string') {
      updateData.encryptionSalt = body.encryptionSalt;
    }

    const [user] = await db
      .update(users)
      .set(updateData)
      .where(eq(users.id, request.userId))
      .returning();

    return reply.status(200).send({ user });
  });

  /**
   * GET /api/v1/users/me/storage — Storage usage breakdown
   */
  app.get('/me/storage', async (request, reply) => {
    const [user] = await db
      .select({ storageUsed: users.storageUsed, isPremium: users.isPremium })
      .from(users)
      .where(eq(users.id, request.userId))
      .limit(1);

    // Group by extension
    const byExtension = await db
      .select({
        extension: files.extension,
        count: sql<number>`count(*)::int`,
        totalSize: sql<number>`sum(${files.size})::bigint`,
      })
      .from(files)
      .where(and(eq(files.userId, request.userId), eq(files.isTrash, false)))
      .groupBy(files.extension);

    // Count totals
    const [totals] = await db
      .select({
        totalFiles: sql<number>`count(*)::int`,
        totalSize: sql<number>`coalesce(sum(${files.size}), 0)::bigint`,
      })
      .from(files)
      .where(and(eq(files.userId, request.userId), eq(files.isTrash, false)));

    // Telegram gives unlimited storage, so we show usage relative to a conceptual limit
    const storageLimit = user?.isPremium ? Infinity : Infinity; // Telegram = unlimited

    return reply.status(200).send({
      used: user?.storageUsed ?? 0,
      limit: storageLimit,
      totalFiles: totals?.totalFiles ?? 0,
      totalSize: totals?.totalSize ?? 0,
      byExtension: byExtension.map((e) => ({
        extension: e.extension ?? 'unknown',
        count: e.count,
        totalSize: e.totalSize,
      })),
    });
  });

  /**
   * GET /api/v1/users/me/devices — List devices
   */
  app.get('/me/devices', async (request, reply) => {
    const userDevices = await db
      .select()
      .from(devices)
      .where(and(eq(devices.userId, request.userId), eq(devices.isActive, true)))
      .orderBy(desc(devices.lastSyncAt));

    return reply.status(200).send({ devices: userDevices });
  });

  /**
   * DELETE /api/v1/users/me/devices/:id — Remove device
   */
  app.delete<{ Params: { id: string } }>('/me/devices/:id', async (request, reply) => {
    await db
      .update(devices)
      .set({ isActive: false })
      .where(and(eq(devices.id, request.params.id), eq(devices.userId, request.userId)));

    return reply.status(200).send({ message: 'Device removed' });
  });

  /**
   * GET /api/v1/users/me/audit-log — Audit log
   */
  app.get('/me/audit-log', async (request, reply) => {
    const query = request.query as { page?: string; limit?: string };
    const page = parseInt(query.page ?? '1', 10);
    const limit = Math.min(parseInt(query.limit ?? '50', 10), 100);
    const offset = (page - 1) * limit;

    const logs = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.userId, request.userId))
      .orderBy(desc(auditLogs.createdAt))
      .limit(limit)
      .offset(offset);

    return reply.status(200).send({ auditLogs: logs, page, limit });
  });
}
