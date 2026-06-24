import {
  pgTable,
  text,
  timestamp,
  boolean,
  bigint,
  integer,
  uuid,
  index,
} from 'drizzle-orm/pg-core';

import { folders } from './folders.js';
import { users } from './users.js';

export const files = pgTable(
  'files',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    folderId: uuid('folder_id').references(() => folders.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    extension: text('extension'),
    mimeType: text('mime_type').notNull().default('application/octet-stream'),
    size: bigint('size', { mode: 'number' }).notNull(),
    telegramMessageId: integer('telegram_message_id'),
    telegramChatId: bigint('telegram_chat_id', { mode: 'number' }),
    isChunked: boolean('is_chunked').notNull().default(false),
    chunkCount: integer('chunk_count').notNull().default(1),
    checksum: text('checksum'),
    encryptionIv: text('encryption_iv'),
    encryptionTag: text('encryption_tag'),
    isEncrypted: boolean('is_encrypted').notNull().default(false),
    thumbnailMessageId: integer('thumbnail_message_id'),
    isPinned: boolean('is_pinned').notNull().default(false),
    isFavorite: boolean('is_favorite').notNull().default(false),
    isTrash: boolean('is_trash').notNull().default(false),
    trashedAt: timestamp('trashed_at', { withTimezone: true }),
    version: integer('version').notNull().default(1),
    ocrText: text('ocr_text'),
    uploadStatus: text('upload_status').notNull().default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('files_user_folder_idx').on(table.userId, table.folderId),
    index('files_user_trash_idx').on(table.userId, table.isTrash),
    index('files_user_favorite_idx').on(table.userId, table.isFavorite),
    index('files_user_extension_idx').on(table.userId, table.extension),
    index('files_name_idx').on(table.name),
    index('files_upload_status_idx').on(table.uploadStatus),
    index('files_telegram_msg_idx').on(table.telegramMessageId, table.telegramChatId),
  ],
);

export type File = typeof files.$inferSelect;
export type NewFile = typeof files.$inferInsert;
