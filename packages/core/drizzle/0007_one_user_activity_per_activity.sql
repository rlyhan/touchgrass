UPDATE "user_activities" ua
SET "completed_at" = latest."completed_at"
FROM (
	SELECT "profile_id", "activity_id", max("completed_at") AS "completed_at"
	FROM "user_activities"
	WHERE "status" = 'completed'
	GROUP BY "profile_id", "activity_id"
) latest
WHERE ua."profile_id" = latest."profile_id"
	AND ua."activity_id" = latest."activity_id"
	AND ua."status" <> 'completed';--> statement-breakpoint
DELETE FROM "user_activities" ua
USING (
	SELECT "id", row_number() OVER (
		PARTITION BY "profile_id", "activity_id"
		ORDER BY ("status" <> 'completed') DESC, "completed_at" DESC NULLS LAST, "added_at" DESC
	) AS "rank"
	FROM "user_activities"
) ranked
WHERE ua."id" = ranked."id" AND ranked."rank" > 1;--> statement-breakpoint
DROP INDEX "user_activities_open_activity_idx";--> statement-breakpoint
CREATE UNIQUE INDEX "user_activities_activity_idx" ON "user_activities" USING btree ("profile_id","activity_id");
