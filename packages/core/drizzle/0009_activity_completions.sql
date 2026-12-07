CREATE TABLE "activity_completions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_activity_id" uuid NOT NULL,
	"completed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"submissions" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "activity_completions" ADD CONSTRAINT "activity_completions_user_activity_id_user_activities_id_fk" FOREIGN KEY ("user_activity_id") REFERENCES "public"."user_activities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "activity_completions_user_activity_idx" ON "activity_completions" USING btree ("user_activity_id");--> statement-breakpoint
INSERT INTO "activity_completions" ("user_activity_id", "completed_at", "submissions")
SELECT "id", "completed_at", "submissions"
FROM "user_activities"
WHERE "status" = 'completed';
