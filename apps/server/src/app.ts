import Fastify, { type FastifyInstance, type FastifyError } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import multipart from '@fastify/multipart';
import websocket from '@fastify/websocket';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';

import { env } from './config/env.js';
import { redis } from './config/redis.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { fileRoutes } from './modules/files/files.routes.js';
import { folderRoutes } from './modules/folders/folders.routes.js';
import { searchRoutes } from './modules/search/search.routes.js';
import { shareRoutes } from './modules/shares/shares.routes.js';
import { userRoutes } from './modules/users/users.routes.js';
import { syncRoutes } from './modules/sync/sync.routes.js';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: env.NODE_ENV === 'production' ? 'info' : 'debug',
      transport:
        env.NODE_ENV === 'development'
          ? { target: 'pino-pretty', options: { colorize: true } }
          : undefined,
    },
    trustProxy: true,
    maxParamLength: 200,
  });

  // --- Security Headers ---
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", 'telegram.org'],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'https:'],
        connectSrc: ["'self'", env.CORS_ORIGIN],
        frameSrc: ["'self'", 'oauth.telegram.org'],
      },
    },
    crossOriginEmbedderPolicy: false,
  });

  // --- CORS ---
  await app.register(cors, {
    origin: env.CORS_ORIGIN.split(','),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Device-Id'],
    exposedHeaders: ['X-Total-Count', 'X-Total-Pages'],
  });

  // --- Cookies ---
  await app.register(cookie, {
    secret: env.SESSION_SECRET,
    parseOptions: {
      httpOnly: true,
      secure: env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/',
    },
  });

  // --- Rate Limiting ---
  await app.register(rateLimit, {
    global: true,
    max: 100,
    timeWindow: '1 minute',
    redis,
    keyGenerator: (request) => {
      return request.headers['x-forwarded-for'] as string || request.ip;
    },
  });

  // --- File Upload ---
  await app.register(multipart, {
    limits: {
      fileSize: 4 * 1024 * 1024 * 1024, // 4GB max (Telegram Premium limit)
      files: 10,
      fields: 20,
    },
  });

  // --- WebSocket ---
  await app.register(websocket);

  // --- API Documentation ---
  await app.register(swagger, {
    openapi: {
      info: {
        title: 'TeleDrive API',
        description: 'Cloud storage powered by Telegram',
        version: '1.0.0',
      },
      servers: [
        {
          url: `http://${env.SERVER_HOST}:${env.SERVER_PORT}`,
          description: 'Development server',
        },
      ],
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
          },
        },
      },
    },
  });

  await app.register(swaggerUi, {
    routePrefix: '/docs',
    uiConfig: {
      docExpansion: 'list',
      deepLinking: false,
    },
  });

  // --- Health Check ---
  app.get('/health', async () => {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    };
  });

  // --- API Routes ---
  await app.register(authRoutes, { prefix: '/api/v1/auth' });
  await app.register(fileRoutes, { prefix: '/api/v1/files' });
  await app.register(folderRoutes, { prefix: '/api/v1/folders' });
  await app.register(searchRoutes, { prefix: '/api/v1/search' });
  await app.register(shareRoutes, { prefix: '/api/v1/shares' });
  await app.register(userRoutes, { prefix: '/api/v1/users' });
  await app.register(syncRoutes, { prefix: '/api/v1/sync' });

  // --- Global Error Handler ---
  app.setErrorHandler((error: FastifyError, request, reply) => {
    const statusCode = error.statusCode ?? 500;

    request.log.error(
      { err: error, requestId: request.id },
      `Error processing request: ${error.message}`,
    );

    if (statusCode >= 500) {
      return reply.status(statusCode).send({
        error: 'Internal Server Error',
        message: env.NODE_ENV === 'production' ? 'An unexpected error occurred' : error.message,
        statusCode,
      });
    }

    return reply.status(statusCode).send({
      error: error.name,
      message: error.message,
      statusCode,
    });
  });

  // --- Graceful Shutdown ---
  const shutdown = async (signal: string) => {
    app.log.info(`Received ${signal}. Shutting down gracefully...`);
    await app.close();
    await redis.quit();
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));

  return app;
}
