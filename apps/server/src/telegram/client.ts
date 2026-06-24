import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';

import { env } from '../config/env.js';

interface ClientInstance {
  client: TelegramClient;
  userId: string;
  lastUsed: number;
}

const clientPool = new Map<string, ClientInstance>();
const MAX_POOL_SIZE = 50;
const IDLE_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes

/**
 * Get or create a TelegramClient for a specific user.
 * Manages a pool of client instances with LRU eviction.
 */
export async function getTelegramClient(
  userId: string,
  sessionString: string,
): Promise<TelegramClient> {
  const existing = clientPool.get(userId);
  if (existing) {
    existing.lastUsed = Date.now();
    if (existing.client.connected) {
      return existing.client;
    }
    // Reconnect if disconnected
    try {
      await existing.client.connect();
      return existing.client;
    } catch {
      clientPool.delete(userId);
    }
  }

  // Evict oldest if pool is full
  if (clientPool.size >= MAX_POOL_SIZE) {
    let oldestKey: string | undefined;
    let oldestTime = Infinity;
    for (const [key, instance] of clientPool) {
      if (instance.lastUsed < oldestTime) {
        oldestTime = instance.lastUsed;
        oldestKey = key;
      }
    }
    if (oldestKey) {
      const old = clientPool.get(oldestKey);
      if (old) {
        await old.client.disconnect().catch(() => {});
      }
      clientPool.delete(oldestKey);
    }
  }

  const session = new StringSession(sessionString);
  const client = new TelegramClient(session, env.TELEGRAM_API_ID, env.TELEGRAM_API_HASH, {
    connectionRetries: 5,
    retryDelay: 1000,
    autoReconnect: true,
    useWSS: false,
  });

  await client.connect();

  clientPool.set(userId, {
    client,
    userId,
    lastUsed: Date.now(),
  });

  return client;
}

/**
 * Create a new TelegramClient for the authentication flow.
 * This client is not pooled — it's used during login only.
 */
export function createAuthClient(sessionString = ''): TelegramClient {
  const session = new StringSession(sessionString);
  return new TelegramClient(session, env.TELEGRAM_API_ID, env.TELEGRAM_API_HASH, {
    connectionRetries: 5,
    retryDelay: 1000,
  });
}

/**
 * Disconnect and remove a user's client from the pool.
 */
export async function disconnectClient(userId: string): Promise<void> {
  const instance = clientPool.get(userId);
  if (instance) {
    await instance.client.disconnect().catch(() => {});
    clientPool.delete(userId);
  }
}

/**
 * Disconnect all clients and clear the pool.
 */
export async function disconnectAll(): Promise<void> {
  const promises: Promise<void>[] = [];
  for (const [, instance] of clientPool) {
    promises.push(instance.client.disconnect().catch(() => {}));
  }
  await Promise.all(promises);
  clientPool.clear();
}

/**
 * Get the storage entity for file uploads.
 * Returns 'me' for Saved Messages or a specific chat ID.
 */
export function getStorageEntity(): string | number {
  const chatId = env.TELEGRAM_STORAGE_CHAT_ID;
  if (chatId === 'me') {
    return 'me';
  }
  const parsed = parseInt(chatId, 10);
  return isNaN(parsed) ? chatId : parsed;
}

// Periodic cleanup of idle connections
setInterval(() => {
  const now = Date.now();
  for (const [key, instance] of clientPool) {
    if (now - instance.lastUsed > IDLE_TIMEOUT_MS) {
      instance.client.disconnect().catch(() => {});
      clientPool.delete(key);
    }
  }
}, 60_000);
