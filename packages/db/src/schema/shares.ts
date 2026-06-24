import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  uuid,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { pgEnum } from 'drizzle-orm/pg-core';

import { files } from './files.js';
import { folders } from './folders.js';
import { users } from './users.js';

export const sharePermission = pgEnum('share_permission', ['viewer', 'editor', 'owner']);

export const shares = pgTable(
  'shares',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    fileId: uuid('file_id').references(() => files.id, { onDelete: 'cascade' }),
    folderId: uuid('folder_id').references(() => folders.id, { onDelete: 'cascade' }),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    sharedWithUserId: uuid('shared_with_user_id').references(() => users.id, {
      onDelete: 'cascade',
    }),
    shareToken: text('share_token').notNull().unique(),
    permission: sharePermission('permission').notNull().default('viewer'),
    isPublic: boolean('is_public').notNull().default(false),
    password: text('password'),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    maxDownloads: integer('max_downloads'),
    downloadCount: integer('download_count').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('shares_token_idx').on(table.shareToken),
    index('shares_owner_idx').on(table.ownerId),
    index('shares_file_idx').on(table.fileId),
    index('shares_folder_idx').on(table.folderId),
    index('shares_shared_with_idx').on(table.sharedWithUserId),
    index('shares_is_active_idx').on(table.isActive),
  ],
);

export type Share = typeof shares.$inferSelect;
export type NewShare = typeof shares.$inferInsert;
