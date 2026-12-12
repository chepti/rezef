ALTER TABLE "submissions" ADD COLUMN "help_note" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "submissions" ADD COLUMN "help_resolved_at" timestamp;