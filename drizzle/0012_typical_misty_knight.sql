CREATE TABLE "relevance_flags" (
	"id" serial PRIMARY KEY NOT NULL,
	"teacher_id" integer NOT NULL,
	"post_id" integer NOT NULL,
	"context" text NOT NULL,
	"stems" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "relevance_flags" ADD CONSTRAINT "relevance_flags_teacher_id_teachers_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."teachers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "relevance_flags_unique_idx" ON "relevance_flags" USING btree ("teacher_id","post_id","stems");