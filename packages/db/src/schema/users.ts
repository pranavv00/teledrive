import {
  pgTable,
  text,
  timestamp,
  boolean,
  bigint,
  uuid,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    telegramId: bigint('telegram_id', { mode: 'number' }).notNull().unique(),
    firstName: text('first_name').notNull(),
    lastName: text('last_name'),
    username: text('username'),
    phone: text('phone'),
    avatarUrl: text('avatar_url'),
    isPremium: boolean('is_premium').notNull().default(false),
    storageUsed: bigint('storage_used', { mode: 'number' }).notNull().default(0),
    encryptionEnabled: boolean('encryption_enabled').notNull().default(false),
    encryptionSalt: text('encryption_salt'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    lastActiveAt: timestamp('last_active_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('users_telegram_id_idx').on(table.telegramId),
    index('users_username_idx').on(table.username),
  ],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
