import { type TelegramClient } from 'telegram';
import { CustomFile } from 'telegram/client/uploads.js';
import { Api } from 'telegram/tl/index.js';

import { checksumBuffer } from '@teledrive/crypto';
import { getStorageEntity } from './client.js';

const DEFAULT_CHUNK_SIZE = 1.5 * 1024 * 1024 * 1024; // 1.5GB
const UPLOAD_WORKERS = 8;

export interface UploadProgress {
  fileId: string;
  chunkIndex: number;
  totalChunks: number;
  bytesUploaded: number;
  totalBytes: number;
  percentage: number;
}

export interface UploadResult {
  messageId: number;
  chatId: number;
  size: number;
  checksum: string;
}

export interface ChunkedUploadResult {
  chunks: UploadResult[];
  totalSize: number;
  totalChecksum: string;
  chunkCount: number;
}

/**
 * Upload a single file (or chunk) to Telegram.
 * Returns the message ID and chat ID for metadata storage.
 */
export async function uploadFile(
  client: TelegramClient,
  data: Buffer | string,
  filename: string,
  _mimeType: string,
  targetChatId?: number | string | null,
  onProgress?: (progress: number) => void,
): Promise<UploadResult> {
  let entity: string | number | bigint = getStorageEntity();
  if (targetChatId != null) {
    // If it's a positive number, it's likely a bare channel ID that needs the -100 prefix for GramJS
    if (typeof targetChatId === 'number' && targetChatId > 0) {
      entity = BigInt(`-100${targetChatId}`);
    } else {
      entity = targetChatId;
    }
  }
  const isBuffer = Buffer.isBuffer(data);
  const size = isBuffer ? data.length : (await import('fs')).promises.stat(data).then(s => s.size);
  const fileSize = await size;
  
  const checksum = isBuffer ? checksumBuffer(data) : await (await import('@teledrive/crypto')).checksumFile(data);

  const file = isBuffer 
    ? new CustomFile(filename, fileSize, '', data)
    : new CustomFile(filename, fileSize, data);

  const result = await client.sendFile(entity, {
    file,
    caption: JSON.stringify({
      app: 'teledrive',
      filename,
      checksum,
      timestamp: Date.now(),
    }),
    workers: UPLOAD_WORKERS,
    forceDocument: true,
    progressCallback: onProgress
      ? (progress: number) => {
          onProgress(progress);
        }
      : undefined,
  });

  const message = result as Api.Message;

  return {
    messageId: message.id,
    chatId: Number(message.peerId && 'userId' in message.peerId ? message.peerId.userId : 0),
    size: fileSize,
    checksum,
  };
}

/**
 * Determine optimal chunk sizes for a file.
 * Premium accounts get 4GB limit, free accounts get 2GB.
 */
export function calculateChunks(
  totalSize: number,
  isPremium: boolean,
): { chunkSizes: number[]; chunkCount: number } {
  const maxChunkSize = isPremium
    ? 3.5 * 1024 * 1024 * 1024 // 3.5GB per chunk for premium (safety margin)
    : DEFAULT_CHUNK_SIZE;

  if (totalSize <= maxChunkSize) {
    return { chunkSizes: [totalSize], chunkCount: 1 };
  }

  const chunkCount = Math.ceil(totalSize / maxChunkSize);
  const chunkSizes: number[] = [];

  let remaining = totalSize;
  for (let i = 0; i < chunkCount; i++) {
    const size = Math.min(remaining, maxChunkSize);
    chunkSizes.push(size);
    remaining -= size;
  }

  return { chunkSizes, chunkCount };
}

/**
 * Split a buffer into chunks of specified sizes.
 */
export function splitIntoChunks(data: Buffer, chunkSizes: number[]): Buffer[] {
  const chunks: Buffer[] = [];
  let offset = 0;

  for (const size of chunkSizes) {
    chunks.push(data.subarray(offset, offset + size));
    offset += size;
  }

  return chunks;
}

/**
 * Upload a large file by splitting into chunks and uploading each separately.
 * Each chunk is uploaded as an individual Telegram message.
 */
export async function uploadChunked(
  client: TelegramClient,
  data: Buffer,
  filename: string,
  mimeType: string,
  isPremium: boolean,
  targetChatId?: number | string | null,
  onProgress?: (progress: UploadProgress) => void,
): Promise<ChunkedUploadResult> {
  const totalChecksum = checksumBuffer(data);
  const { chunkSizes, chunkCount } = calculateChunks(data.length, isPremium);

  if (chunkCount === 1) {
    const result = await uploadFile(client, data, filename, mimeType, targetChatId);
    return {
      chunks: [result],
      totalSize: data.length,
      totalChecksum,
      chunkCount: 1,
    };
  }

  const bufferChunks = splitIntoChunks(data, chunkSizes);
  const results: UploadResult[] = [];
  let bytesUploaded = 0;

  for (let i = 0; i < bufferChunks.length; i++) {
    const chunk = bufferChunks[i];
    if (!chunk) continue;

    const chunkFilename = `${filename}.tdchunk.${i + 1}of${chunkCount}`;

    const result = await uploadFile(
      client,
      chunk,
      chunkFilename,
      'application/octet-stream',
      targetChatId,
      (progress: number) => {
        if (onProgress) {
          const chunkBytes = Math.round(progress * chunk.length);
          onProgress({
            fileId: filename,
            chunkIndex: i,
            totalChunks: chunkCount,
            bytesUploaded: bytesUploaded + chunkBytes,
            totalBytes: data.length,
            percentage: ((bytesUploaded + chunkBytes) / data.length) * 100,
          });
        }
      },
    );

    results.push(result);
    bytesUploaded += chunk.length;
  }

  return {
    chunks: results,
    totalSize: data.length,
    totalChecksum,
    chunkCount,
  };
}
