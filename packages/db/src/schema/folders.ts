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

import { users } from './users.js';

export const folders = pgTable(
  'folders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    parentId: uuid('parent_id'),
    path: text('path').notNull().default('/'),
    depth: integer('depth').notNull().default(0),
    color: text('color'),
    icon: text('icon'),
    telegramChatId: bigint('telegram_chat_id', { mode: 'number' }),
    isPinned: boolean('is_pinned').notNull().default(false),
    isFavorite: boolean('is_favorite').notNull().default(false),
    isTrash: boolean('is_trash').notNull().default(false),
    trashedAt: timestamp('trashed_at', { withTimezone: true }),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('folders_user_parent_idx').on(table.userId, table.parentId),
    index('folders_user_path_idx').on(table.userId, table.path),
    index('folders_user_trash_idx').on(table.userId, table.isTrash),
    index('folders_parent_id_idx').on(table.parentId),
  ],
);

export type Folder = typeof folders.$inferSelect;
export type NewFolder = typeof folders.$inferInsert;
