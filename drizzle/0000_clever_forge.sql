CREATE TABLE "agent_handoff_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"from_agent" text NOT NULL,
	"to_agent" text NOT NULL,
	"pillar" text NOT NULL,
	"cert_track" text DEFAULT 'CLF-C02' NOT NULL,
	"summary" text NOT NULL,
	"recommended_tab" text DEFAULT 'question-bank' NOT NULL,
	"resolved" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agent_shared_memory" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"active_cert_track" text DEFAULT 'CLF-C02' NOT NULL,
	"pillar_scores_json" text DEFAULT '{}' NOT NULL,
	"weak_concepts_json" text DEFAULT '[]' NOT NULL,
	"recent_events_json" text DEFAULT '[]' NOT NULL,
	"bubble_preferences_json" text DEFAULT '{}' NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "agent_shared_memory_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "app_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"anon_id" text NOT NULL,
	"name" text NOT NULL,
	"props" text DEFAULT '{}' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chat_history" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"history" text DEFAULT '[]' NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "chat_history_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "interview_sessions" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"session_id" text NOT NULL,
	"scenario_id" text NOT NULL,
	"transcript" text NOT NULL,
	"scorecard" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "leaderboard_entries" (
	"uid" text PRIMARY KEY NOT NULL,
	"display_name" text NOT NULL,
	"photo_url" text DEFAULT '' NOT NULL,
	"streak" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "readiness_projections_16" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"cert_track" text DEFAULT 'CLF-C02' NOT NULL,
	"overall_score" integer DEFAULT 0 NOT NULL,
	"scaled_score" integer DEFAULT 100 NOT NULL,
	"pass_probability" integer DEFAULT 0 NOT NULL,
	"dimensions_json" text DEFAULT '[]' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "roadmap_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"items" text DEFAULT '[]' NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "roadmap_items_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "sqs_event_queue" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"message_id" text NOT NULL,
	"queue_type" text DEFAULT 'standard' NOT NULL,
	"event_type" text NOT NULL,
	"concept_key" text NOT NULL,
	"concept_title" text NOT NULL,
	"payload_json" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"receive_count" integer DEFAULT 0 NOT NULL,
	"visibility_timeout_until" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"processed_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "user_progress" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"total_study_minutes" integer DEFAULT 0 NOT NULL,
	"today_study_minutes" integer DEFAULT 0 NOT NULL,
	"daily_study_goal" integer DEFAULT 30 NOT NULL,
	"study_history" text DEFAULT '{}' NOT NULL,
	"quiz_history" text DEFAULT '{}' NOT NULL,
	"daily_minutes_log" text DEFAULT '{}' NOT NULL,
	"hone_pathway_state" text DEFAULT '{}' NOT NULL,
	"trick_simulator_state" text DEFAULT '{}' NOT NULL,
	"vault_state" text DEFAULT '{}' NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_progress_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"uid" text NOT NULL,
	"email" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"plan" text DEFAULT 'free' NOT NULL,
	"pro_until" timestamp,
	"entitlement_source" text DEFAULT 'none' NOT NULL,
	CONSTRAINT "users_uid_unique" UNIQUE("uid")
);
--> statement-breakpoint
CREATE TABLE "verified_questions" (
	"id" serial PRIMARY KEY NOT NULL,
	"external_key" text NOT NULL,
	"cert_track" text NOT NULL,
	"domain_id" text NOT NULL,
	"pillar" text NOT NULL,
	"difficulty" text DEFAULT 'associate' NOT NULL,
	"scenario" text NOT NULL,
	"options_json" text NOT NULL,
	"correct_index" integer NOT NULL,
	"explanation" text NOT NULL,
	"trap_note" text DEFAULT '' NOT NULL,
	"audio_script" text DEFAULT '' NOT NULL,
	"ai_review_score" integer DEFAULT 92 NOT NULL,
	"ai_review_notes" text DEFAULT '' NOT NULL,
	"reviewed_by_model" text DEFAULT 'gemini-4-hydrogen' NOT NULL,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"correct_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "verified_questions_external_key_unique" UNIQUE("external_key")
);
--> statement-breakpoint
ALTER TABLE "agent_handoff_logs" ADD CONSTRAINT "agent_handoff_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_shared_memory" ADD CONSTRAINT "agent_shared_memory_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_history" ADD CONSTRAINT "chat_history_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interview_sessions" ADD CONSTRAINT "interview_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readiness_projections_16" ADD CONSTRAINT "readiness_projections_16_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roadmap_items" ADD CONSTRAINT "roadmap_items_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sqs_event_queue" ADD CONSTRAINT "sqs_event_queue_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_progress" ADD CONSTRAINT "user_progress_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;