CREATE TABLE `guest_answers` (
	`id` text PRIMARY KEY NOT NULL,
	`link_id` text NOT NULL,
	`kind` text NOT NULL,
	`target_id` text NOT NULL,
	`locale` text NOT NULL,
	`asked_by` text NOT NULL,
	`decision` text NOT NULL,
	`note` text,
	`answered_at` text NOT NULL,
	FOREIGN KEY (`asked_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `guest_answers_link` ON `guest_answers` (`link_id`);--> statement-breakpoint
CREATE INDEX `guest_answers_target` ON `guest_answers` (`kind`,`target_id`,`answered_at`);--> statement-breakpoint
ALTER TABLE `preview_links` ADD `asks_answer` integer DEFAULT false NOT NULL;