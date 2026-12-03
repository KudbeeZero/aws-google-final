CREATE TABLE "mission_attempts" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"mission_id" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"input" text,
	"checks_json" text,
	"passed" boolean,
	"xp_awarded" integer DEFAULT 0 NOT NULL,
	"explanation" text,
	"explained_by" text,
	"error" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"started_at" timestamp,
	"finished_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "mission_progress" (
	"user_id" integer NOT NULL,
	"mission_id" text NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"first_cleared_at" timestamp,
	CONSTRAINT "mission_progress_user_id_mission_id_pk" PRIMARY KEY("user_id","mission_id")
);
--> statement-breakpoint
ALTER TABLE "mission_attempts" ADD CONSTRAINT "mission_attempts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mission_progress" ADD CONSTRAINT "mission_progress_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;