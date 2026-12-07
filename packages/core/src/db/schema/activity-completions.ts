import { index, jsonb, pgTable, timestamp, uuid } from "drizzle-orm/pg-core"

import { type ChallengeSubmissions, userActivities } from "./user-activities.js"

export const activityCompletions = pgTable(
  "activity_completions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userActivityId: uuid("user_activity_id")
      .notNull()
      .references(() => userActivities.id, { onDelete: "cascade" }),
    completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
    submissions: jsonb("submissions").$type<ChallengeSubmissions>().notNull(),
  },
  (table) => [index("activity_completions_user_activity_idx").on(table.userActivityId)],
)
