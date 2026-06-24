import { type FastifyInstance } from 'fastify';

import { authenticate } from '../../middleware/authenticate.js';
import {
  telegramLoginSchema,
  mtprotoInitSchema,
  mtprotoVerifySchema,
  refreshTokenSchema,
  qrStatusSchema,
} from './auth.schema.js';
import {
  verifyTelegramLogin,
  findOrCreateUser,
  initMtprotoAuth,
  completeMtprotoAuth,
  generateTokens,
  createSession,
  refreshAccessToken,
  revokeSession,
  revokeAllSessions,
  listSessions,
  initQrAuth,
  checkQrAuthStatus,
} from './auth.service.js';
import { env } from '../../config/env.js';

export async function authRoutes(app: FastifyInstance): Promise<void> {
  /**
   * POST /api/v1/auth/telegram — Telegram Login Widget callback
   */
  app.post('/telegram', async (request, reply) => {
    const body = telegramLoginSchema.safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({
        error: 'Validation Error',
        message: body.error.flatten(),
        statusCode: 400,
      });
    }

    if (env.TELEGRAM_BOT_TOKEN) {
      const isValid = verifyTelegramLogin(body.data, env.TELEGRAM_BOT_TOKEN);
      if (!isValid) {
        return reply.status(401).send({
          error: 'Unauthorized',
          message: 'Invalid Telegram login data',
          statusCode: 401,
        });
      }
    }

    const user = await findOrCreateUser(body.data);
    const tokens = await generateTokens(user.id, '', user.telegramId);
    const sessionId = await createSession(user.id, '', tokens, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
      deviceId: request.headers['x-device-id'] as string | undefined,
    });

    // Re-generate tokens with the real session ID
    const finalTokens = await generateTokens(user.id, sessionId, user.telegramId);

    return reply.status(200).send({
      user: {
        id: user.id,
        telegramId: user.telegramId,
        firstName: user.firstName,
        lastName: user.lastName,
        username: user.username,
        avatarUrl: user.avatarUrl,
        isPremium: user.isPremium,
      },
      tokens: {
        accessToken: finalTokens.accessToken,
        refreshToken: finalTokens.refreshToken,
        expiresIn: finalTokens.expiresIn,
      },
      sessionId,
    });
  });

  /**
   * POST /api/v1/auth/mtproto/init — Start MTProto authentication
   */
  app.post('/mtproto/init', {
    config: {
      rateLimit: { max: 5, timeWindow: '1 minute' },
    },
  }, async (request, reply) => {
    const body = mtprotoInitSchema.safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({
        error: 'Validation Error',
        message: body.error.flatten(),
        statusCode: 400,
      });
    }

    try {
      const result = await initMtprotoAuth(body.data.phoneNumber);
      return reply.status(200).send(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to send code';
      return reply.status(400).send({
        error: 'MTProto Error',
        message,
        statusCode: 400,
      });
    }
  });

  /**
   * POST /api/v1/auth/mtproto/verify — Verify code and establish session
   */
  app.post('/mtproto/verify', {
    config: {
      rateLimit: { max: 10, timeWindow: '1 minute' },
    },
  }, async (request, reply) => {
    const body = mtprotoVerifySchema.safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({
        error: 'Validation Error',
        message: body.error.flatten(),
        statusCode: 400,
      });
    }

    try {
      const { sessionString, telegramUser } = await completeMtprotoAuth(
        body.data.phoneNumber,
        body.data.phoneCode,
        body.data.phoneCodeHash,
      );

      const user = await findOrCreateUser({
        id: telegramUser.id,
        first_name: telegramUser.firstName,
        last_name: telegramUser.lastName,
        username: telegramUser.username,
        auth_date: Math.floor(Date.now() / 1000),
        hash: '',
      });

      // Update premium status
      if (telegramUser.premium) {
        const { db, users } = await import('@teledrive/db');
        const { eq } = await import('drizzle-orm');
        await db.update(users).set({ isPremium: true }).where(eq(users.id, user.id));
      }

      const tokens = await generateTokens(user.id, '', user.telegramId);
      const sessionId = await createSession(user.id, sessionString, tokens, {
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
        deviceId: request.headers['x-device-id'] as string | undefined,
      });

      const finalTokens = await generateTokens(user.id, sessionId, user.telegramId);

      return reply.status(200).send({
        user: {
          id: user.id,
          telegramId: user.telegramId,
          firstName: user.firstName,
          lastName: user.lastName,
          username: user.username,
          avatarUrl: user.avatarUrl,
          isPremium: user.isPremium || telegramUser.premium,
        },
        tokens: {
          accessToken: finalTokens.accessToken,
          refreshToken: finalTokens.refreshToken,
          expiresIn: finalTokens.expiresIn,
        },
        sessionId,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Verification failed';
      return reply.status(400).send({
        error: 'Verification Error',
        message,
        statusCode: 400,
      });
    }
  });

  /**
   * GET /api/v1/auth/qr/init — Start QR Code authentication
   */
  app.get('/qr/init', async (_request, reply) => {
    try {
      const result = await initQrAuth();
      return reply.status(200).send(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to init QR auth';
      return reply.status(400).send({
        error: 'QR Auth Error',
        message,
        statusCode: 400,
      });
    }
  });

  /**
   * POST /api/v1/auth/qr/status — Poll QR Code status
   */
  app.post('/qr/status', async (request, reply) => {
    const body = qrStatusSchema.safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({
        error: 'Validation Error',
        message: body.error.flatten(),
        statusCode: 400,
      });
    }

    try {
      const result = await checkQrAuthStatus(body.data.token);
      
      if (result.status === 'success' && result.telegramUser && result.sessionString) {
        const user = await findOrCreateUser({
          id: result.telegramUser.id,
          first_name: result.telegramUser.firstName,
          last_name: result.telegramUser.lastName,
          username: result.telegramUser.username,
          auth_date: Math.floor(Date.now() / 1000),
          hash: '',
        });

        if (result.telegramUser.premium) {
          const { db, users } = await import('@teledrive/db');
          const { eq } = await import('drizzle-orm');
          await db.update(users).set({ isPremium: true }).where(eq(users.id, user.id));
        }

        const tokens = await generateTokens(user.id, '', user.telegramId);
        const sessionId = await createSession(user.id, result.sessionString, tokens, {
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'],
          deviceId: request.headers['x-device-id'] as string | undefined,
        });

        const finalTokens = await generateTokens(user.id, sessionId, user.telegramId);

        return reply.status(200).send({
          status: 'success',
          user: {
            id: user.id,
            telegramId: user.telegramId,
            firstName: user.firstName,
            lastName: user.lastName,
            username: user.username,
            avatarUrl: user.avatarUrl,
            isPremium: user.isPremium || result.telegramUser.premium,
          },
          tokens: {
            accessToken: finalTokens.accessToken,
            refreshToken: finalTokens.refreshToken,
            expiresIn: finalTokens.expiresIn,
          },
          sessionId,
        });
      }

      return reply.status(200).send({ status: 'waiting' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'QR status check failed';
      return reply.status(400).send({
        error: 'QR Status Error',
        message,
        statusCode: 400,
      });
    }
  });

  /**
   * POST /api/v1/auth/refresh — Refresh access token
   */
  app.post('/refresh', async (request, reply) => {
    const body = refreshTokenSchema.safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({
        error: 'Validation Error',
        message: body.error.flatten(),
        statusCode: 400,
      });
    }

    const result = await refreshAccessToken(body.data.refreshToken);
    if (!result) {
      return reply.status(401).send({
        error: 'Unauthorized',
        message: 'Invalid or expired refresh token',
        statusCode: 401,
      });
    }

    return reply.status(200).send({
      tokens: {
        accessToken: result.tokens.accessToken,
        refreshToken: result.tokens.refreshToken,
        expiresIn: result.tokens.expiresIn,
      },
    });
  });

  /**
   * POST /api/v1/auth/logout — Logout current session
   */
  app.post('/logout', { preHandler: [authenticate] }, async (request, reply) => {
    await revokeSession(request.sessionId, request.userId);
    return reply.status(200).send({ message: 'Logged out successfully' });
  });

  /**
   * POST /api/v1/auth/logout-all — Logout all sessions
   */
  app.post('/logout-all', { preHandler: [authenticate] }, async (request, reply) => {
    await revokeAllSessions(request.userId);
    return reply.status(200).send({ message: 'All sessions revoked' });
  });

  /**
   * GET /api/v1/auth/sessions — List active sessions
   */
  app.get('/sessions', { preHandler: [authenticate] }, async (request, reply) => {
    const activeSessions = await listSessions(request.userId);
    return reply.status(200).send({
      sessions: activeSessions,
      currentSessionId: request.sessionId,
    });
  });

  /**
   * DELETE /api/v1/auth/sessions/:id — Revoke specific session
   */
  app.delete<{ Params: { id: string } }>('/sessions/:id', {
    preHandler: [authenticate],
  }, async (request, reply) => {
    await revokeSession(request.params.id, request.userId);
    return reply.status(200).send({ message: 'Session revoked' });
  });
}
