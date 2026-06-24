import {
  pgTable,
  text,
  bigint,
  integer,
  uuid,
  index,
  timestamp,
} from 'drizzle-orm/pg-core';

import { files } from './files.js';

export const chunks = pgTable(
  'chunks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    fileId: uuid('file_id')
      .notNull()
      .references(() => files.id, { onDelete: 'cascade' }),
    chunkIndex: integer('chunk_index').notNull(),
    telegramMessageId: integer('telegram_message_id'),
    telegramChatId: bigint('telegram_chat_id', { mode: 'number' }),
    size: bigint('size', { mode: 'number' }).notNull(),
    checksum: text('checksum').notNull(),
    encryptionIv: text('encryption_iv'),
    encryptionTag: text('encryption_tag'),
    uploadStatus: text('upload_status').notNull().default('pending'),
    uploadedAt: timestamp('uploaded_at', { withTimezone: true }),
  },
  (table) => [
    index('chunks_file_index_idx').on(table.fileId, table.chunkIndex),
    index('chunks_upload_status_idx').on(table.uploadStatus),
  ],
);

export type Chunk = typeof chunks.$inferSelect;
export type NewChunk = typeof chunks.$inferInsert;
