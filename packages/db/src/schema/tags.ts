import {
  pgTable,
  text,
  uuid,
  index,
  primaryKey,
  timestamp,
} from 'drizzle-orm/pg-core';

import { files } from './files.js';
import { folders } from './folders.js';
import { users } from './users.js';

export const tags = pgTable(
  'tags',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    color: text('color').notNull().default('#6366f1'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('tags_user_id_idx').on(table.userId),
    index('tags_user_name_idx').on(table.userId, table.name),
  ],
);

export const fileTags = pgTable(
  'file_tags',
  {
    fileId: uuid('file_id')
      .notNull()
      .references(() => files.id, { onDelete: 'cascade' }),
    tagId: uuid('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.fileId, table.tagId] }),
    index('file_tags_file_idx').on(table.fileId),
    index('file_tags_tag_idx').on(table.tagId),
  ],
);

export const folderTags = pgTable(
  'folder_tags',
  {
    folderId: uuid('folder_id')
      .notNull()
      .references(() => folders.id, { onDelete: 'cascade' }),
    tagId: uuid('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.folderId, table.tagId] }),
    index('folder_tags_folder_idx').on(table.folderId),
    index('folder_tags_tag_idx').on(table.tagId),
  ],
);

export type Tag = typeof tags.$inferSelect;
export type NewTag = typeof tags.$inferInsert;
