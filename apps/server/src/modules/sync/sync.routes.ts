import { type FastifyInstance } from 'fastify';
import { eq, and, gt, desc } from 'drizzle-orm';
import { z } from 'zod';

import { db, syncQueue } from '@teledrive/db';
import { authenticate } from '../../middleware/authenticate.js';

const syncChangesSchema = z.object({
  cursor: z.string().datetime().optional(),
  deviceId: z.string().optional(),
  limit: z.coerce.number().min(1).max(500).default(100),
});

const syncAckSchema = z.object({
  ids: z.array(z.string().uuid()),
});

export async function syncRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);

  /**
   * GET /api/v1/sync/changes — Get pending changes since cursor
   */
  app.get('/changes', async (request, reply) => {
    const query = syncChangesSchema.safeParse(request.query);
    if (!query.success) {
      return reply.status(400).send({
        error: 'Validation Error',
        message: query.error.flatten(),
        statusCode: 400,
      });
    }

    const { cursor, limit } = query.data;
    const conditions = [
      eq(syncQueue.userId, request.userId),
      eq(syncQueue.status, 'pending'),
    ];

    if (cursor) {
      conditions.push(gt(syncQueue.createdAt, new Date(cursor)));
    }

    const changes = await db
      .select()
      .from(syncQueue)
      .where(and(...conditions))
      .orderBy(desc(syncQueue.createdAt))
      .limit(limit);

    const newCursor = changes.length > 0
      ? changes[changes.length - 1]?.createdAt?.toISOString()
      : cursor;

    return reply.status(200).send({
      changes,
      cursor: newCursor,
      hasMore: changes.length === limit,
    });
  });

  /**
   * POST /api/v1/sync/ack — Acknowledge processed changes
   */
  app.post('/ack', async (request, reply) => {
    const body = syncAckSchema.safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({
        error: 'Validation Error',
        message: body.error.flatten(),
        statusCode: 400,
      });
    }

    for (const id of body.data.ids) {
      await db
        .update(syncQueue)
        .set({ status: 'completed', processedAt: new Date() })
        .where(and(eq(syncQueue.id, id), eq(syncQueue.userId, request.userId)));
    }

    return reply.status(200).send({ acknowledged: body.data.ids.length });
  });

  /**
   * WebSocket /api/v1/sync/ws — Real-time sync channel
   */
  app.get('/ws', { websocket: true }, (socket, request) => {
    const userId = request.userId;

    socket.on('message', (message: Buffer) => {
      try {
        const data = JSON.parse(message.toString()) as { type: string; payload: unknown };
        
        switch (data.type) {
          case 'ping':
            socket.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
            break;
          case 'subscribe':
            // Client subscribes to real-time updates
            socket.send(JSON.stringify({ type: 'subscribed', userId }));
            break;
          default:
            socket.send(JSON.stringify({ type: 'error', message: 'Unknown message type' }));
        }
      } catch {
        socket.send(JSON.stringify({ type: 'error', message: 'Invalid JSON' }));
      }
    });

    socket.on('close', () => {
      // Cleanup on disconnect
    });
  });
}
