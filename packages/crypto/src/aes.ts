import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  type CipherGCM,
  type DecipherGCM,
} from 'node:crypto';
import { Transform, type TransformCallback } from 'node:stream';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const KEY_LENGTH = 32;

export interface EncryptionResult {
  encrypted: Buffer;
  iv: string;
  authTag: string;
}

export interface DecryptionInput {
  encrypted: Buffer;
  iv: string;
  authTag: string;
}

/**
 * Encrypt a buffer using AES-256-GCM.
 * Returns the encrypted data along with the IV and auth tag needed for decryption.
 */
export function encrypt(data: Buffer, key: Buffer): EncryptionResult {
  if (key.length !== KEY_LENGTH) {
    throw new Error(`Encryption key must be exactly ${KEY_LENGTH} bytes`);
  }

  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  }) as CipherGCM;

  const encrypted = Buffer.concat([cipher.update(data), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    encrypted,
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
  };
}

/**
 * Decrypt a buffer using AES-256-GCM.
 * Requires the same IV and auth tag produced during encryption.
 */
export function decrypt(input: DecryptionInput, key: Buffer): Buffer {
  if (key.length !== KEY_LENGTH) {
    throw new Error(`Encryption key must be exactly ${KEY_LENGTH} bytes`);
  }

  const iv = Buffer.from(input.iv, 'base64');
  const authTag = Buffer.from(input.authTag, 'base64');

  const decipher = createDecipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  }) as DecipherGCM;
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(input.encrypted),
    decipher.final(),
  ]);
  return decrypted;
}

/**
 * Create a transform stream that encrypts data as it flows through.
 * After the stream ends, retrieve the IV and auth tag from the stream instance.
 */
export class EncryptStream extends Transform {
  private readonly cipher: CipherGCM;
  private readonly ivBuffer: Buffer;

  constructor(key: Buffer) {
    super();
    if (key.length !== KEY_LENGTH) {
      throw new Error(`Encryption key must be exactly ${KEY_LENGTH} bytes`);
    }

    this.ivBuffer = randomBytes(IV_LENGTH);
    this.cipher = createCipheriv(ALGORITHM, key, this.ivBuffer, {
      authTagLength: AUTH_TAG_LENGTH,
    }) as CipherGCM;
  }

  override _transform(
    chunk: Buffer,
    _encoding: BufferEncoding,
    callback: TransformCallback,
  ): void {
    try {
      const encrypted = this.cipher.update(chunk);
      this.push(encrypted);
      callback();
    } catch (err) {
      callback(err instanceof Error ? err : new Error(String(err)));
    }
  }

  override _flush(callback: TransformCallback): void {
    try {
      const final = this.cipher.final();
      this.push(final);
      callback();
    } catch (err) {
      callback(err instanceof Error ? err : new Error(String(err)));
    }
  }

  get iv(): string {
    return this.ivBuffer.toString('base64');
  }

  get authTag(): string {
    return this.cipher.getAuthTag().toString('base64');
  }
}

/**
 * Create a transform stream that decrypts data as it flows through.
 * NOTE: For GCM, the auth tag must be set before any data is processed.
 * This means streaming decryption with GCM requires knowing the auth tag upfront.
 */
export class DecryptStream extends Transform {
  private readonly decipher: DecipherGCM;

  constructor(key: Buffer, iv: string, authTag: string) {
    super();
    if (key.length !== KEY_LENGTH) {
      throw new Error(`Encryption key must be exactly ${KEY_LENGTH} bytes`);
    }

    const ivBuffer = Buffer.from(iv, 'base64');
    const authTagBuffer = Buffer.from(authTag, 'base64');

    this.decipher = createDecipheriv(ALGORITHM, key, ivBuffer, {
      authTagLength: AUTH_TAG_LENGTH,
    }) as DecipherGCM;
    this.decipher.setAuthTag(authTagBuffer);
  }

  override _transform(
    chunk: Buffer,
    _encoding: BufferEncoding,
    callback: TransformCallback,
  ): void {
    try {
      const decrypted = this.decipher.update(chunk);
      this.push(decrypted);
      callback();
    } catch (err) {
      callback(err instanceof Error ? err : new Error(String(err)));
    }
  }

  override _flush(callback: TransformCallback): void {
    try {
      const final = this.decipher.final();
      this.push(final);
      callback();
    } catch (err) {
      callback(err instanceof Error ? err : new Error(String(err)));
    }
  }
}

export { IV_LENGTH, AUTH_TAG_LENGTH, KEY_LENGTH, ALGORITHM };
