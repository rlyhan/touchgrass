import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core"

import { userActivities } from "./user-activities.js"

export type CompletionAnswer = { challengeKey: string; inputKey: string; label: string; value: string | boolean }

export type CompletionSnapshot = CompletionAnswer[]

export const activityCompletions = pgTable(
  "activity_completions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userActivityId: uuid("user_activity_id")
      .notNull()
      .references(() => userActivities.id, { onDelete: "cascade" }),
    completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
    submissions: jsonb("submissions").$type<CompletionSnapshot>().notNull(),
    title: text("title"),
  },
  (table) => [index("activity_completions_user_activity_idx").on(table.userActivityId)],
)
