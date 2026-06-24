import {
  pgTable,
  timestamp,
  uuid,
  index,
  unique,
} from 'drizzle-orm/pg-core';

import { files } from './files.js';
import { users } from './users.js';

export const recentFiles = pgTable(
  'recent_files',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    fileId: uuid('file_id')
      .notNull()
      .references(() => files.id, { onDelete: 'cascade' }),
    accessedAt: timestamp('accessed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('recent_files_user_file_unique').on(table.userId, table.fileId),
    index('recent_files_user_accessed_idx').on(table.userId, table.accessedAt),
  ],
);

export type RecentFile = typeof recentFiles.$inferSelect;
export type NewRecentFile = typeof recentFiles.$inferInsert;
