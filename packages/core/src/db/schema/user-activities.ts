import { jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core"

import { profiles } from "./profiles.js"

export type ChallengeAnswers = Record<string, string | boolean>

// Keyed by challenge key; completedAt is an ISO timestamp.
export type ChallengeSubmissions = Record<string, { answers: ChallengeAnswers; completedAt: string }>

export const userActivities = pgTable(
  "user_activities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    activityId: text("activity_id").notNull(),
    attemptId: uuid("attempt_id").notNull().defaultRandom(),
    status: text("status").$type<"todo" | "in_progress" | "completed">().notNull().default("todo"),
    addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    submissions: jsonb("submissions").$type<ChallengeSubmissions>().notNull().default({}),
  },
  (table) => [uniqueIndex("user_activities_activity_idx").on(table.profileId, table.activityId)],
)
