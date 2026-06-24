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
import { users } from './users.js';

export const fileVersions = pgTable(
  'file_versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    fileId: uuid('file_id')
      .notNull()
      .references(() => files.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull(),
    telegramMessageId: integer('telegram_message_id'),
    telegramChatId: bigint('telegram_chat_id', { mode: 'number' }),
    size: bigint('size', { mode: 'number' }).notNull(),
    checksum: text('checksum'),
    changeNote: text('change_note'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('file_versions_file_id_idx').on(table.fileId),
    index('file_versions_file_version_idx').on(table.fileId, table.versionNumber),
  ],
);

export type FileVersion = typeof fileVersions.$inferSelect;
export type NewFileVersion = typeof fileVersions.$inferInsert;
