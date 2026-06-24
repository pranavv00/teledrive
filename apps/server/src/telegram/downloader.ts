import { type TelegramClient } from 'telegram';
import { Api } from 'telegram/tl/index.js';

import { checksumBuffer, verifyChecksum } from '@teledrive/crypto';
import { getStorageEntity } from './client.js';

export interface DownloadProgress {
  chunkIndex: number;
  totalChunks: number;
  bytesDownloaded: number;
  totalBytes: number;
  percentage: number;
}

export interface DownloadResult {
  data: Buffer;
  checksum: string;
  size: number;
}

/**
 * Download a single file from Telegram by message ID.
 */
export async function downloadFile(
  client: TelegramClient,
  messageId: number,
  targetChatId?: number | null,
  onProgress?: (progress: number) => void,
): Promise<Buffer> {
  let entity: string | number | bigint = getStorageEntity();
  if (targetChatId != null) {
    if (typeof targetChatId === 'number' && targetChatId > 0) {
      entity = BigInt(`-100${targetChatId}`);
    } else {
      entity = targetChatId;
    }
  }

  const messages = await client.getMessages(entity, {
    ids: [messageId],
  });

  const message = messages[0];
  if (!message?.media) {
    throw new Error(`Message ${messageId} not found or has no media`);
  }

  const buffer = await client.downloadMedia(message, {
    progressCallback: onProgress
      ? (downloaded: any, total: any) => {
          const progress = Number(downloaded) / Number(total);
          onProgress(progress);
        }
      : undefined,
  });

  if (!buffer || !(buffer instanceof Buffer)) {
    throw new Error(`Failed to download media from message ${messageId}`);
  }

  return buffer;
}

/**
 * Download a file and verify its checksum.
 */
export async function downloadAndVerify(
  client: TelegramClient,
  messageId: number,
  expectedChecksum: string,
  targetChatId?: number | null,
  onProgress?: (progress: number) => void,
): Promise<DownloadResult> {
  const data = await downloadFile(client, messageId, targetChatId, onProgress);
  const checksum = checksumBuffer(data);

  if (!verifyChecksum(data, expectedChecksum)) {
    throw new Error(
      `Checksum mismatch for message ${messageId}: expected ${expectedChecksum}, got ${checksum}`,
    );
  }

  return {
    data,
    checksum,
    size: data.length,
  };
}

/**
 * Download a chunked file by downloading each chunk and merging them.
 * Chunks are downloaded in order and concatenated.
 */
export async function downloadChunked(
  client: TelegramClient,
  chunkMessageIds: { messageId: number; checksum: string; size: number }[],
  expectedTotalChecksum: string,
  targetChatId?: number | null,
  onProgress?: (progress: DownloadProgress) => void,
): Promise<DownloadResult> {
  const totalSize = chunkMessageIds.reduce((sum, chunk) => sum + chunk.size, 0);
  const buffers: Buffer[] = [];
  let bytesDownloaded = 0;

  for (let i = 0; i < chunkMessageIds.length; i++) {
    const chunkInfo = chunkMessageIds[i];
    if (!chunkInfo) continue;

    const chunkData = await downloadFile(
      client,
      chunkInfo.messageId,
      targetChatId,
      (progress: number) => {
        if (onProgress) {
          const chunkBytes = Math.round(progress * chunkInfo.size);
          onProgress({
            chunkIndex: i,
            totalChunks: chunkMessageIds.length,
            bytesDownloaded: bytesDownloaded + chunkBytes,
            totalBytes: totalSize,
            percentage: ((bytesDownloaded + chunkBytes) / totalSize) * 100,
          });
        }
      },
    );

    // Verify chunk checksum
    if (!verifyChecksum(chunkData, chunkInfo.checksum)) {
      throw new Error(
        `Chunk ${i} checksum mismatch: expected ${chunkInfo.checksum}, got ${checksumBuffer(chunkData)}`,
      );
    }

    buffers.push(chunkData);
    bytesDownloaded += chunkData.length;
  }

  const merged = Buffer.concat(buffers);

  // Verify total checksum
  if (!verifyChecksum(merged, expectedTotalChecksum)) {
    throw new Error('Total file checksum mismatch after merging chunks');
  }

  return {
    data: merged,
    checksum: expectedTotalChecksum,
    size: merged.length,
  };
}

/**
 * Delete a file from Telegram by removing its message.
 */
export async function deleteFile(
  client: TelegramClient,
  messageIds: number[],
): Promise<void> {

  await client.invoke(
    new Api.messages.DeleteMessages({
      id: messageIds,
      revoke: true,
    }),
  );
}

/**
 * Stream a file from Telegram using iterDownload.
 * Supports HTTP Range requests by providing start and end bytes.
 */
export async function* streamFile(
  client: TelegramClient,
  messageId: number,
  start: number,
  end: number,
  targetChatId?: number | null,
): AsyncGenerator<Buffer, void, unknown> {
  let entity: string | number | bigint = getStorageEntity();
  if (targetChatId != null) {
    if (typeof targetChatId === 'number' && targetChatId > 0) {
      entity = BigInt(`-100${targetChatId}`);
    } else {
      entity = targetChatId;
    }
  }

  const messages = await client.getMessages(entity, {
    ids: [messageId],
  });

  const message = messages[0];
  if (!message?.media) {
    throw new Error(`Message ${messageId} not found or has no media`);
  }

  // Telegram chunk size is 1MB for iterDownload
  const chunkSize = 1048576;
  
  // Telegram requires offset to be a multiple of chunk size, so we calculate the part to skip
  const offsetChunk = Math.floor(start / chunkSize) * chunkSize;
  const skipBytes = start - offsetChunk;

  let bytesToRead = end - start + 1;
  let isFirstChunk = true;

  for await (const chunk of client.iterDownload({
    file: message.media,
    offset: offsetChunk,
    requestSize: chunkSize,
  })) {
    if (bytesToRead <= 0) break;

    let chunkBuffer = chunk as Buffer;

    if (isFirstChunk && skipBytes > 0) {
      chunkBuffer = chunkBuffer.subarray(skipBytes);
      isFirstChunk = false;
    }

    if (chunkBuffer.length > bytesToRead) {
      chunkBuffer = chunkBuffer.subarray(0, bytesToRead);
    }

    yield chunkBuffer;
    bytesToRead -= chunkBuffer.length;
  }
}

/**
 * Stream a chunked file from Telegram.
 * Supports HTTP Range requests by providing start and end bytes.
 */
export async function* streamChunkedFile(
  client: TelegramClient,
  chunkMessageIds: { messageId: number; checksum: string; size: number }[],
  start: number,
  end: number,
  targetChatId?: number | null,
): AsyncGenerator<Buffer, void, unknown> {
  let currentOffset = 0;
  let bytesToRead = end - start + 1;

  for (const chunk of chunkMessageIds) {
    if (bytesToRead <= 0) break;

    const chunkEnd = currentOffset + chunk.size - 1;

    // Check if the requested range overlaps with this chunk
    if (start <= chunkEnd && end >= currentOffset) {
      // Calculate start and end relative to this chunk
      const chunkStart = Math.max(0, start - currentOffset);
      const chunkEndOffset = Math.min(chunk.size - 1, end - currentOffset);

      // Stream from this chunk
      for await (const data of streamFile(client, chunk.messageId, chunkStart, chunkEndOffset, targetChatId)) {
        yield data;
        bytesToRead -= data.length;
      }
    }

    currentOffset += chunk.size;
  }
}
