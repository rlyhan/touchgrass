ALTER TABLE "user_activities" ADD COLUMN "submissions" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
UPDATE "user_activities" ua
SET "submissions" = s."submissions"
FROM (
	SELECT "user_activity_id", jsonb_object_agg(
		"challenge_key",
		jsonb_build_object('answers', "answers", 'completedAt', "completed_at")
	) AS "submissions"
	FROM "challenge_submissions"
	GROUP BY "user_activity_id"
) s
WHERE ua."id" = s."user_activity_id";
