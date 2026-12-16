CREATE TABLE "user_activities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"activity_id" text NOT NULL,
	"status" text DEFAULT 'todo' NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_activities" ADD CONSTRAINT "user_activities_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "user_activities_open_activity_idx" ON "user_activities" USING btree ("profile_id","activity_id") WHERE "user_activities"."status" <> 'completed';--> statement-breakpoint
INSERT INTO "user_activities" ("profile_id", "activity_id", "added_at")
SELECT p."id", t."activity_id", now() + (min(t."position") * interval '1 millisecond')
FROM "profiles" p, unnest(p."todo_list") WITH ORDINALITY AS t("activity_id", "position")
GROUP BY p."id", t."activity_id";
