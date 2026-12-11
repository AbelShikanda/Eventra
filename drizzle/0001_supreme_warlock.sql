CREATE TABLE `event_menu_items` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`menu_item_id` text NOT NULL,
	`guests` integer DEFAULT 0 NOT NULL,
	`notes` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`menu_item_id`) REFERENCES `menu_items`(`id`) ON UPDATE no action ON DELETE cascade
);
