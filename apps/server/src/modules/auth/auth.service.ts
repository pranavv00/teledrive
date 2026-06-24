import { createHmac, randomUUID } from 'node:crypto';

import { eq, and } from 'drizzle-orm';
import { SignJWT } from 'jose';

import { db, users, sessions, type User, type NewUser } from '@teledrive/db';
import { generateToken, deriveServerKey, encryptSession } from '@teledrive/crypto';

import { env } from '../../config/env.js';
import { cacheGet, cacheSet, cacheDel } from '../../config/redis.js';
import { createAuthClient } from '../../telegram/client.js';
import { type TelegramLoginInput } from './auth.schema.js';

const jwtSecret = new TextEncoder().encode(env.JWT_SECRET);
const serverKey = deriveServerKey(env.SESSION_SECRET);

interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}



/**
 * Verify the Telegram Login Widget callback data.
 * Uses HMAC-SHA256 with the bot token as key.
 */
export function verifyTelegramLogin(data: TelegramLoginInput, botToken: string): boolean {
  const { hash, ...rest } = data;
  const sortedKeys = Object.keys(rest).sort() as (keyof typeof rest)[];
  const dataCheckString = sortedKeys
    .map((key) => `${key}=${rest[key] ?? ''}`)
    .join('\n');

  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const computedHash = createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  return computedHash === hash;
}

/**
 * Find or create a user from Telegram Login Widget data.
 */
export async function findOrCreateUser(data: TelegramLoginInput): Promise<User> {
  const [existing] = await db
    .select()
    .from(users)
    .where(eq(users.telegramId, data.id))
    .limit(1);

  if (existing) {
    const [updated] = await db
      .update(users)
      .set({
        firstName: data.first_name,
        lastName: data.last_name ?? null,
        username: data.username ?? null,
        avatarUrl: data.photo_url ?? null,
        lastActiveAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(users.id, existing.id))
      .returning();

    return updated ?? existing;
  }

  const newUser: NewUser = {
    telegramId: data.id,
    firstName: data.first_name,
    lastName: data.last_name ?? null,
    username: data.username ?? null,
    avatarUrl: data.photo_url ?? null,
  };

  const [created] = await db.insert(users).values(newUser).returning();
  if (!created) {
    throw new Error('Failed to create user');
  }

  return created;
}

/**
 * Start MTProto authentication flow — sends verification code.
 */
export async function initMtprotoAuth(phoneNumber: string): Promise<{
  phoneCodeHash: string;
}> {
  const client = createAuthClient();
  await client.connect();

  const result = await client.invoke(
    new (await import('telegram/tl/index.js')).Api.auth.SendCode({
      phoneNumber,
      apiId: env.TELEGRAM_API_ID,
      apiHash: env.TELEGRAM_API_HASH,
      settings: new (await import('telegram/tl/index.js')).Api.CodeSettings({}),
    }),
  );

  const sessionString = client.session.save() as unknown as string;
  await client.disconnect();

  if ('phoneCodeHash' in result) {
    // Store the temporary auth session for 10 minutes (600 seconds)
    await cacheSet(`auth:session:${phoneNumber}`, sessionString, 600);
    return { phoneCodeHash: result.phoneCodeHash };
  }
  throw new Error('Failed to send verification code');
}

/**
 * Complete MTProto authentication — verify code and establish session.
 */
export async function completeMtprotoAuth(
  phoneNumber: string,
  phoneCode: string,
  phoneCodeHash: string,
): Promise<{ sessionString: string; telegramUser: { id: number; firstName: string; lastName?: string; username?: string; premium?: boolean } }> {
  const sessionStringStr = await cacheGet(`auth:session:${phoneNumber}`);
  if (!sessionStringStr) {
    throw new Error('Authentication session expired or invalid. Please request a new code.');
  }

  const client = createAuthClient(sessionStringStr);
  await client.connect();

  await client.invoke(
    new (await import('telegram/tl/index.js')).Api.auth.SignIn({
      phoneNumber,
      phoneCode,
      phoneCodeHash,
    }),
  );

  const me = await client.getMe();
  const finalSessionString = client.session.save() as unknown as string;

  await client.disconnect();
  await cacheDel(`auth:session:${phoneNumber}`);

  return {
    sessionString: finalSessionString,
    telegramUser: {
      id: Number(me.id),
      firstName: me.firstName ?? '',
      lastName: me.lastName ?? undefined,
      username: me.username ?? undefined,
      premium: me.premium ?? false,
    },
  };
}

const qrClients = new Map<string, any>(); // Store TelegramClient instances

/**
 * Initialize QR Code Authentication.
 */
export async function initQrAuth(): Promise<{ token: string; expiresOn: number }> {
  const client = createAuthClient();
  await client.connect();

  const { Api } = await import('telegram/tl/index.js');
  const result = await client.invoke(
    new Api.auth.ExportLoginToken({
      apiId: env.TELEGRAM_API_ID,
      apiHash: env.TELEGRAM_API_HASH,
      exceptIds: [],
    })
  );

  if (result.className === 'auth.LoginToken') {
    const tokenBuffer = result.token;
    const tokenStr = tokenBuffer.toString('base64url');
    
    // Store the active client in memory
    qrClients.set(tokenStr, client);
    
    // Clean up after 2 minutes
    setTimeout(async () => {
      const activeClient = qrClients.get(tokenStr);
      if (activeClient) {
        qrClients.delete(tokenStr);
        try { await activeClient.disconnect(); } catch (e) {}
      }
    }, 120_000);

    return {
      token: tokenStr,
      expiresOn: result.expires * 1000,
    };
  }

  await client.disconnect();
  throw new Error('Failed to generate QR login token');
}

/**
 * Check the status of a QR login token.
 */
export async function checkQrAuthStatus(tokenStr: string): Promise<{
  status: 'waiting' | 'success';
  sessionString?: string;
  telegramUser?: { id: number; firstName: string; lastName?: string; username?: string; premium?: boolean };
}> {
  const client = qrClients.get(tokenStr);
  if (!client) {
    throw new Error('QR session expired or invalid. Please refresh the QR code.');
  }

  const { Api } = await import('telegram/tl/index.js');
  
  let result;
  try {
    result = await client.invoke(
      new Api.auth.ExportLoginToken({
        apiId: env.TELEGRAM_API_ID,
        apiHash: env.TELEGRAM_API_HASH,
        exceptIds: [],
      })
    );
    
    // Handle DC migration
    if (result.className === 'auth.LoginTokenMigrateTo') {
      await client._switchDC(result.dcId);
      const migrateResult = await client.invoke(
        new Api.auth.ImportLoginToken({ token: result.token })
      );
      if (migrateResult.className === 'auth.LoginTokenSuccess') {
        result = migrateResult;
      } else {
        throw new Error('Failed to migrate to new DC during QR login');
      }
    }
  } catch (err) {
    qrClients.delete(tokenStr);
    try { await client.disconnect(); } catch (e) {}
    throw err;
  }

  if (result.className === 'auth.LoginTokenSuccess') {
    const me = await client.getMe();
    
    // Generate the final session string
    const finalSessionString = client.session.save() as unknown as string;
    
    qrClients.delete(tokenStr);
    try { await client.disconnect(); } catch (e) {}

    return {
      status: 'success',
      sessionString: finalSessionString,
      telegramUser: {
        id: Number(me.id),
        firstName: me.firstName ?? '',
        lastName: me.lastName ?? undefined,
        username: me.username ?? undefined,
        premium: me.premium ?? false,
      },
    };
  }

  // Update session string in cache if token rotated
  if (result.className === 'auth.LoginToken') {
    const newTokenStr = result.token.toString('base64url');
    
    // If the token changed, we update the map key
    if (newTokenStr !== tokenStr) {
      qrClients.delete(tokenStr);
      qrClients.set(newTokenStr, client);
      
      // Update cleanup timeout
      setTimeout(async () => {
        const activeClient = qrClients.get(newTokenStr);
        if (activeClient) {
          qrClients.delete(newTokenStr);
          try { await activeClient.disconnect(); } catch (e) {}
        }
      }, 120_000);
    }
  }

  return { status: 'waiting' };
}


/**
 * Generate JWT access and refresh tokens.
 */
export async function generateTokens(
  userId: string,
  sessionId: string,
  telegramId: number,
): Promise<AuthTokens> {
  const accessToken = await new SignJWT({
    userId,
    sessionId,
    telegramId,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(env.JWT_ACCESS_EXPIRY)
    .setJti(randomUUID())
    .sign(jwtSecret);

  const refreshToken = generateToken(48);

  return {
    accessToken,
    refreshToken,
    expiresIn: parseExpiry(env.JWT_ACCESS_EXPIRY),
  };
}

/**
 * Create a new session in the database with encrypted MTProto session.
 */
export async function createSession(
  userId: string,
  telegramSession: string,
  tokens: AuthTokens,
  deviceInfo: { deviceId?: string; deviceName?: string; platform?: string; ipAddress?: string; userAgent?: string },
): Promise<string> {
  // Encrypt the Telegram session string for secure storage
  const encResult = encryptSession(telegramSession, serverKey);
  const encryptedSession = encResult.encrypted.toString('base64') +
    '|' + encResult.iv + '|' + encResult.authTag;

  const refreshExpiry = new Date(Date.now() + parseExpiry(env.JWT_REFRESH_EXPIRY) * 1000);

  const [session] = await db.insert(sessions).values({
    userId,
    telegramSession: encryptedSession,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    refreshTokenExpiresAt: refreshExpiry,
    deviceId: deviceInfo.deviceId ?? randomUUID(),
    deviceName: deviceInfo.deviceName ?? 'Unknown Device',
    platform: deviceInfo.platform ?? 'web',
    ipAddress: deviceInfo.ipAddress,
    userAgent: deviceInfo.userAgent,
  }).returning();

  if (!session) {
    throw new Error('Failed to create session');
  }

  return session.id;
}

/**
 * Refresh access token using a valid refresh token.
 * Implements refresh token rotation — old token is invalidated.
 */
export async function refreshAccessToken(refreshToken: string): Promise<{
  tokens: AuthTokens;
  sessionId: string;
  userId: string;
} | null> {
  const [session] = await db
    .select()
    .from(sessions)
    .where(
      and(
        eq(sessions.refreshToken, refreshToken),
        eq(sessions.isActive, true),
      ),
    )
    .limit(1);

  if (!session) {
    return null;
  }

  if (session.refreshTokenExpiresAt && session.refreshTokenExpiresAt < new Date()) {
    await db.update(sessions).set({ isActive: false }).where(eq(sessions.id, session.id));
    return null;
  }

  const [user] = await db.select().from(users).where(eq(users.id, session.userId)).limit(1);
  if (!user) {
    return null;
  }

  const tokens = await generateTokens(session.userId, session.id, user.telegramId);
  const refreshExpiry = new Date(Date.now() + parseExpiry(env.JWT_REFRESH_EXPIRY) * 1000);

  await db
    .update(sessions)
    .set({
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      refreshTokenExpiresAt: refreshExpiry,
      lastUsedAt: new Date(),
    })
    .where(eq(sessions.id, session.id));

  return { tokens, sessionId: session.id, userId: session.userId };
}

/**
 * Revoke a specific session.
 */
export async function revokeSession(sessionId: string, userId: string): Promise<void> {
  await db
    .update(sessions)
    .set({ isActive: false })
    .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)));
}

/**
 * Revoke all sessions for a user.
 */
export async function revokeAllSessions(userId: string, exceptSessionId?: string): Promise<void> {
  if (exceptSessionId) {
    await db
      .update(sessions)
      .set({ isActive: false })
      .where(
        and(
          eq(sessions.userId, userId),
          eq(sessions.isActive, true),
        ),
      );
  } else {
    await db
      .update(sessions)
      .set({ isActive: false })
      .where(eq(sessions.userId, userId));
  }
}

/**
 * List active sessions for a user.
 */
export async function listSessions(userId: string) {
  return db
    .select({
      id: sessions.id,
      deviceName: sessions.deviceName,
      platform: sessions.platform,
      ipAddress: sessions.ipAddress,
      isTrusted: sessions.isTrusted,
      lastUsedAt: sessions.lastUsedAt,
      createdAt: sessions.createdAt,
    })
    .from(sessions)
    .where(and(eq(sessions.userId, userId), eq(sessions.isActive, true)));
}

/**
 * Parse a time string like "15m" or "7d" into seconds.
 */
function parseExpiry(expiry: string): number {
  const match = expiry.match(/^(\d+)([smhd])$/);
  if (!match) return 900; // default 15m

  const value = parseInt(match[1] ?? '15', 10);
  const unit = match[2];

  switch (unit) {
    case 's': return value;
    case 'm': return value * 60;
    case 'h': return value * 3600;
    case 'd': return value * 86400;
    default: return 900;
  }
}
