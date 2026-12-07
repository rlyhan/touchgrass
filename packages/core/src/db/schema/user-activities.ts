import { pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core"

import { profiles } from "./profiles.js"

export const userActivities = pgTable(
  "user_activities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    activityId: text("activity_id").notNull(),
    status: text("status").$type<"todo" | "in_progress" | "completed">().notNull().default("todo"),
    addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => [uniqueIndex("user_activities_activity_idx").on(table.profileId, table.activityId)],
)
