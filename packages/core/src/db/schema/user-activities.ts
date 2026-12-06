import { sql } from "drizzle-orm"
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
    status: text("status").$type<"todo">().notNull().default("todo"),
    addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // Completed rows are history, so only one open row per activity is allowed.
    uniqueIndex("user_activities_open_activity_idx")
      .on(table.profileId, table.activityId)
      .where(sql`${table.status} <> 'completed'`),
  ],
)
