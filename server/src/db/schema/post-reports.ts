import { pgTable, uuid, varchar, timestamp, pgEnum, index } from 'drizzle-orm/pg-core';
import { posts } from './posts.js';
import { users } from './users.js';

export const reportStatusEnum = pgEnum('report_status', ['pending', 'dismissed', 'redacted']);

export const postReports = pgTable(
  'post_reports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    postId: uuid('post_id')
      .references(() => posts.id, { onDelete: 'cascade' })
      .notNull(),
    reporterId: uuid('reporter_id').references(() => users.id, { onDelete: 'set null' }),
    reason: varchar('reason', { length: 500 }).notNull(),
    status: reportStatusEnum('status').default('pending').notNull(),
    resolvedById: uuid('resolved_by_id').references(() => users.id, { onDelete: 'set null' }),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_post_reports_status').on(table.status),
    index('idx_post_reports_post_id').on(table.postId),
  ]
);

export type PostReportSelect = typeof postReports.$inferSelect;
export type PostReportInsert = typeof postReports.$inferInsert;
