CREATE TABLE `search_rows` (
	`id` integer PRIMARY KEY NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `search_rows_entity` ON `search_rows` (`entity_type`,`entity_id`);--> statement-breakpoint
-- Hand-written below this line: the rows that are in the search table already.
INSERT INTO `search_rows` (`id`, `entity_type`, `entity_id`)
	SELECT rowid, `entity_type`, `entity_id` FROM `search_index`;
