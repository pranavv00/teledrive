import { randomBytes, createHash } from 'node:crypto';

import { encrypt, decrypt, type EncryptionResult } from './aes.js';

/**
 * Generate a cryptographically secure random token.
 */
export function generateToken(length = 32): string {
  return randomBytes(length).toString('base64url');
}

/**
 * Generate a cryptographically secure share token.
 * Uses URL-safe base64 encoding for use in URLs.
 */
export function generateShareToken(): string {
  return randomBytes(24).toString('base64url');
}

/**
 * Encrypt a session string for secure database storage.
 * Uses a server-side key (from SESSION_SECRET env var).
 */
export function encryptSession(session: string, serverKey: Buffer): EncryptionResult {
  const data = Buffer.from(session, 'utf-8');
  return encrypt(data, serverKey);
}

/**
 * Decrypt a session string from database storage.
 */
export function decryptSession(
  encryptedSession: string,
  iv: string,
  authTag: string,
  serverKey: Buffer,
): string {
  const result = decrypt(
    {
      encrypted: Buffer.from(encryptedSession, 'base64'),
      iv,
      authTag,
    },
    serverKey,
  );
  return result.toString('utf-8');
}

/**
 * Create a hash suitable for storing server-side key material.
 * The key is derived from the SESSION_SECRET environment variable.
 */
export function deriveServerKey(secret: string): Buffer {
  return createHash('sha256').update(secret).digest();
}
