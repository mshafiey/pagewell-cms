CREATE TABLE `search_rows` (
	`id` integer PRIMARY KEY NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `search_rows_entity` ON `search_rows` (`entity_type`,`entity_id`);