CREATE TABLE `workout_log_gpx_acceptances` (
	`id` text PRIMARY KEY NOT NULL,
	`team_id` text NOT NULL,
	`athlete_id` text NOT NULL,
	`actor_user_id` text NOT NULL,
	`operation_id` text NOT NULL,
	`workout_log_id` text NOT NULL,
	`request_digest` text NOT NULL,
	`file_digest` text NOT NULL,
	`result_snapshot` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`athlete_id`) REFERENCES `athlete_profiles`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`actor_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`workout_log_id`) REFERENCES `workout_logs`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `workout_log_gpx_acceptance_operation_unique` ON `workout_log_gpx_acceptances` (`team_id`,`athlete_id`,`actor_user_id`,`operation_id`);--> statement-breakpoint
ALTER TABLE `workout_log_evidence` ADD `metric_provenance` text;