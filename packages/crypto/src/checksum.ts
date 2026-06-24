import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';

const ALGORITHM = 'sha256';

/**
 * Compute SHA-256 checksum of a buffer.
 */
export function checksumBuffer(data: Buffer): string {
  return createHash(ALGORITHM).update(data).digest('hex');
}

/**
 * Compute SHA-256 checksum of a file using streaming to handle large files.
 */
export async function checksumFile(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash(ALGORITHM);
    const stream = createReadStream(filePath);

    stream.on('data', (chunk: string | Buffer) => {
      hash.update(chunk);
    });

    stream.on('end', () => {
      resolve(hash.digest('hex'));
    });

    stream.on('error', (err) => {
      reject(err);
    });
  });
}

/**
 * Verify a buffer's checksum against an expected value.
 * Uses constant-time comparison to prevent timing attacks.
 */
export function verifyChecksum(data: Buffer, expected: string): boolean {
  const actual = checksumBuffer(data);

  if (actual.length !== expected.length) {
    return false;
  }

  let result = 0;
  for (let i = 0; i < actual.length; i++) {
    result |= (actual.charCodeAt(i) ?? 0) ^ (expected.charCodeAt(i) ?? 0);
  }
  return result === 0;
}

/**
 * Verify a file's checksum against an expected value.
 */
export async function verifyFileChecksum(filePath: string, expected: string): Promise<boolean> {
  const actual = await checksumFile(filePath);

  if (actual.length !== expected.length) {
    return false;
  }

  let result = 0;
  for (let i = 0; i < actual.length; i++) {
    result |= (actual.charCodeAt(i) ?? 0) ^ (expected.charCodeAt(i) ?? 0);
  }
  return result === 0;
}
