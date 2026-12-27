ALTER TABLE `media` ADD `variant_bytes` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- The copies stored before this column: counted as before, each as its photo's size (never less than the truth).
UPDATE `media` SET `variant_bytes` = `size` * json_array_length(`variants`);
