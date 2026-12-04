ALTER TABLE "lessons" ADD COLUMN "kind" text DEFAULT 'core' NOT NULL;--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "skipped" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "hours" text;--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "reveal_hold" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "sequences" ADD COLUMN "pace_anchor_lesson_id" integer;--> statement-breakpoint
ALTER TABLE "sequences" ADD COLUMN "pace_anchor_week" text;--> statement-breakpoint
ALTER TABLE "sequences" ADD COLUMN "auto_reveal_since" text;--> statement-breakpoint
ALTER TABLE "teachers" ADD COLUMN "is_editor" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "teachers" ADD COLUMN "digest_opt_out" boolean DEFAULT false NOT NULL;