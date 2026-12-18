CREATE TABLE "workout_log_gpx_acceptances" (
	"id" text PRIMARY KEY NOT NULL,
	"team_id" text NOT NULL,
	"athlete_id" text NOT NULL,
	"actor_user_id" text NOT NULL,
	"operation_id" text NOT NULL,
	"workout_log_id" text NOT NULL,
	"request_digest" text NOT NULL,
	"file_digest" text NOT NULL,
	"result_snapshot" jsonb NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "workout_log_evidence" ADD COLUMN "metric_provenance" jsonb;--> statement-breakpoint
ALTER TABLE "workout_log_gpx_acceptances" ADD CONSTRAINT "workout_log_gpx_acceptances_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_log_gpx_acceptances" ADD CONSTRAINT "workout_log_gpx_acceptances_athlete_id_athlete_profiles_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athlete_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_log_gpx_acceptances" ADD CONSTRAINT "workout_log_gpx_acceptances_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_log_gpx_acceptances" ADD CONSTRAINT "workout_log_gpx_acceptances_workout_log_id_workout_logs_id_fk" FOREIGN KEY ("workout_log_id") REFERENCES "public"."workout_logs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "workout_log_gpx_acceptance_operation_unique" ON "workout_log_gpx_acceptances" USING btree ("team_id","athlete_id","actor_user_id","operation_id");