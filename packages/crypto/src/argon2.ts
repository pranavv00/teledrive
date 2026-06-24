import { randomBytes } from 'node:crypto';

import argon2 from 'argon2';

const SALT_LENGTH = 32;

export interface KeyDerivationResult {
  key: Buffer;
  salt: string;
}

/**
 * Derive a 256-bit encryption key from a user password using Argon2id.
 * If no salt is provided, a new random salt is generated.
 *
 * Parameters are tuned for security:
 * - memoryCost: 65536 KB (64 MB) — resistant to GPU attacks
 * - timeCost: 3 iterations — balanced speed vs. security
 * - parallelism: 4 threads
 * - hashLength: 32 bytes (256 bits for AES-256)
 */
export async function deriveKey(
  password: string,
  existingSalt?: string,
): Promise<KeyDerivationResult> {
  if (password.length === 0) {
    throw new Error('Password cannot be empty');
  }

  const salt = existingSalt ? Buffer.from(existingSalt, 'base64') : randomBytes(SALT_LENGTH);

  const key = await argon2.hash(password, {
    type: argon2.argon2id,
    salt,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
    hashLength: 32,
    raw: true,
  });

  return {
    key,
    salt: salt.toString('base64'),
  };
}

/**
 * Generate a random salt for key derivation.
 * Returns base64-encoded salt string.
 */
export function generateSalt(): string {
  return randomBytes(SALT_LENGTH).toString('base64');
}

export { SALT_LENGTH };
