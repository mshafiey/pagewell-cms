CREATE TABLE `post_plugin_fields` (
	`post_id` text NOT NULL,
	`plugin_id` text NOT NULL,
	`data` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`post_id`, `plugin_id`),
	FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE cascade
);
