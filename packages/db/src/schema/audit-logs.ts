import {
  pgTable,
  text,
  timestamp,
  uuid,
  index,
  jsonb,
} from 'drizzle-orm/pg-core';
import { pgEnum } from 'drizzle-orm/pg-core';

import { users } from './users.js';

export const auditAction = pgEnum('audit_action', [
  'login',
  'logout',
  'file_upload',
  'file_download',
  'file_delete',
  'file_restore',
  'file_move',
  'file_rename',
  'file_share',
  'file_unshare',
  'folder_create',
  'folder_delete',
  'folder_rename',
  'folder_move',
  'share_create',
  'share_revoke',
  'share_access',
  'encryption_enable',
  'encryption_disable',
  'session_revoke',
  'device_trust',
  'device_remove',
  'settings_update',
  'password_change',
]);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    action: auditAction('action').notNull(),
    targetType: text('target_type'),
    targetId: uuid('target_id'),
    metadata: jsonb('metadata'),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('audit_logs_user_id_idx').on(table.userId),
    index('audit_logs_action_idx').on(table.action),
    index('audit_logs_created_at_idx').on(table.createdAt),
    index('audit_logs_target_idx').on(table.targetType, table.targetId),
  ],
);

export type AuditLog = typeof auditLogs.$inferSelect;
export type NewAuditLog = typeof auditLogs.$inferInsert;
