CREATE TABLE `notification_episodes` (
	`id` text PRIMARY KEY NOT NULL,
	`recipient_user_id` text NOT NULL,
	`team_id` text NOT NULL,
	`athlete_profile_id` text NOT NULL,
	`type` text NOT NULL,
	`source_key` text NOT NULL,
	`condition_code` text NOT NULL,
	`period_key` text,
	`destination_key` text NOT NULL,
	`observed_on` text NOT NULL,
	`created_at` text NOT NULL,
	`read_at` text,
	`resolved_at` text,
	`resolution_reason` text,
	FOREIGN KEY (`recipient_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`athlete_profile_id`) REFERENCES `athlete_profiles`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "notification_episodes_type_check" CHECK("notification_episodes"."type" = 'membership_economic' and "notification_episodes"."source_key" = 'membership' and "notification_episodes"."destination_key" = 'membership_account'),
	CONSTRAINT "notification_episodes_condition_check" CHECK(("notification_episodes"."condition_code" = 'prior_overdue_debt' and "notification_episodes"."period_key" is null) or ("notification_episodes"."condition_code" in ('current_pending', 'current_overdue') and "notification_episodes"."period_key" is not null and length("notification_episodes"."period_key") = 7 and substr("notification_episodes"."period_key", 5, 1) = '-' and substr("notification_episodes"."period_key", 6, 2) between '01' and '12')),
	CONSTRAINT "notification_episodes_observation_check" CHECK(length("notification_episodes"."observed_on") = 10 and length("notification_episodes"."created_at") = 24),
	CONSTRAINT "notification_episodes_read_check" CHECK("notification_episodes"."read_at" is null or (length("notification_episodes"."read_at") = 24 and "notification_episodes"."read_at" >= "notification_episodes"."created_at")),
	CONSTRAINT "notification_episodes_resolution_check" CHECK(("notification_episodes"."resolved_at" is null and "notification_episodes"."resolution_reason" is null) or ("notification_episodes"."resolved_at" is not null and length("notification_episodes"."resolved_at") = 24 and "notification_episodes"."resolved_at" >= "notification_episodes"."created_at" and "notification_episodes"."resolution_reason" is not null and "notification_episodes"."resolution_reason" in ('condition_changed', 'condition_cleared', 'period_ended')))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `notification_episodes_active_source_unique` ON `notification_episodes` (`recipient_user_id`,`team_id`,`athlete_profile_id`,`source_key`) WHERE "notification_episodes"."resolved_at" is null;--> statement-breakpoint
CREATE INDEX `notification_episodes_scope_created_idx` ON `notification_episodes` (`recipient_user_id`,`team_id`,`athlete_profile_id`,`created_at`);