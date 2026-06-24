import {
  pgTable,
  text,
  timestamp,
  integer,
  uuid,
  index,
  jsonb,
} from 'drizzle-orm/pg-core';
import { pgEnum } from 'drizzle-orm/pg-core';

import { users } from './users.js';

export const syncAction = pgEnum('sync_action', ['create', 'update', 'delete', 'move', 'rename']);

export const syncStatus = pgEnum('sync_status', [
  'pending',
  'processing',
  'completed',
  'failed',
  'conflict',
]);

export const syncQueue = pgTable(
  'sync_queue',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    deviceId: text('device_id').notNull(),
    action: syncAction('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: uuid('target_id'),
    payload: jsonb('payload'),
    status: syncStatus('status').notNull().default('pending'),
    retryCount: integer('retry_count').notNull().default(0),
    errorMessage: text('error_message'),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('sync_queue_user_device_idx').on(table.userId, table.deviceId),
    index('sync_queue_status_idx').on(table.status),
    index('sync_queue_created_at_idx').on(table.createdAt),
  ],
);

export type SyncQueueItem = typeof syncQueue.$inferSelect;
export type NewSyncQueueItem = typeof syncQueue.$inferInsert;
