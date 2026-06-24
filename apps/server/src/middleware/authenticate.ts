import { type FastifyRequest, type FastifyReply } from 'fastify';
import { jwtVerify, type JWTPayload } from 'jose';
import { eq, and } from 'drizzle-orm';

import { db, sessions } from '@teledrive/db';
import { env } from '../config/env.js';

export interface AuthPayload extends JWTPayload {
  userId: string;
  sessionId: string;
  telegramId: number;
}

declare module 'fastify' {
  interface FastifyRequest {
    userId: string;
    sessionId: string;
    telegramId: number;
  }
}

const secret = new TextEncoder().encode(env.JWT_SECRET);

/**
 * Authentication middleware — verifies JWT from Authorization header,
 * validates session is still active in database, and decorates request
 * with userId, sessionId, and telegramId.
 */
export async function authenticate(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  let token: string;

  const authHeader = request.headers.authorization;
  const queryToken = (request.query as { token?: string })?.token;

  if (authHeader?.startsWith('Bearer ')) {
    token = authHeader.slice(7);
  } else if (queryToken) {
    token = queryToken;
  } else {
    return reply.status(401).send({
      error: 'Unauthorized',
      message: 'Missing or invalid authorization header',
      statusCode: 401,
    });
  }

  try {
    const { payload } = await jwtVerify(token, secret, {
      algorithms: ['HS256'],
    });

    const authPayload = payload as AuthPayload;

    if (!authPayload.userId || !authPayload.sessionId) {
      return reply.status(401).send({
        error: 'Unauthorized',
        message: 'Invalid token payload',
        statusCode: 401,
      });
    }

    // Verify session is still active in database
    const [session] = await db
      .select({ id: sessions.id })
      .from(sessions)
      .where(
        and(
          eq(sessions.id, authPayload.sessionId),
          eq(sessions.userId, authPayload.userId),
          eq(sessions.isActive, true),
        ),
      )
      .limit(1);

    if (!session) {
      return reply.status(401).send({
        error: 'Unauthorized',
        message: 'Session has been revoked',
        statusCode: 401,
      });
    }

    // Update last used timestamp (fire and forget)
    void db
      .update(sessions)
      .set({ lastUsedAt: new Date() })
      .where(eq(sessions.id, authPayload.sessionId));

    request.userId = authPayload.userId;
    request.sessionId = authPayload.sessionId;
    request.telegramId = authPayload.telegramId;
  } catch {
    return reply.status(401).send({
      error: 'Unauthorized',
      message: 'Invalid or expired token',
      statusCode: 401,
    });
  }
}

/**
 * Optional authentication — does not fail if no token present.
 * Used for public share endpoints that may have optional auth.
 */
export async function optionalAuth(
  request: FastifyRequest,
  _reply: FastifyReply,
): Promise<void> {
  let token: string | undefined;

  const authHeader = request.headers.authorization;
  const queryToken = (request.query as { token?: string })?.token;

  if (authHeader?.startsWith('Bearer ')) {
    token = authHeader.slice(7);
  } else if (queryToken) {
    token = queryToken;
  }

  if (!token) return;

  try {
    const { payload } = await jwtVerify(token, secret, {
      algorithms: ['HS256'],
    });

    const authPayload = payload as AuthPayload;

    if (authPayload.userId && authPayload.sessionId) {
      const [session] = await db
        .select({ id: sessions.id })
        .from(sessions)
        .where(
          and(
            eq(sessions.id, authPayload.sessionId),
            eq(sessions.userId, authPayload.userId),
            eq(sessions.isActive, true),
          ),
        )
        .limit(1);

      if (session) {
        request.userId = authPayload.userId;
        request.sessionId = authPayload.sessionId;
        request.telegramId = authPayload.telegramId;
      }
    }
  } catch {
    // Silently ignore invalid tokens for optional auth
  }
}
