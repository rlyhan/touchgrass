import { jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core"

import { userActivities } from "./user-activities.js"

export type ChallengeAnswers = Record<string, string | boolean>

export const challengeSubmissions = pgTable(
  "challenge_submissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userActivityId: uuid("user_activity_id")
      .notNull()
      .references(() => userActivities.id, { onDelete: "cascade" }),
    challengeKey: text("challenge_key").notNull(),
    answers: jsonb("answers").$type<ChallengeAnswers>().notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("challenge_submissions_challenge_idx").on(table.userActivityId, table.challengeKey)],
)
