CREATE TYPE "public"."budget_tier" AS ENUM('budget', 'comfort', 'luxury');--> statement-breakpoint
CREATE TYPE "public"."generation_status" AS ENUM('in_progress', 'completed', 'failed');--> statement-breakpoint
CREATE TYPE "public"."item_category" AS ENUM('sight', 'food', 'activity', 'transport', 'other');--> statement-breakpoint
CREATE TYPE "public"."item_source" AS ENUM('ai', 'user');--> statement-breakpoint
CREATE TYPE "public"."pace" AS ENUM('relaxed', 'balanced', 'fast');--> statement-breakpoint
CREATE TYPE "public"."progress_step" AS ENUM('queued', 'resolving_destination', 'planning_trip', 'building_days', 'finalizing');--> statement-breakpoint
CREATE TYPE "public"."recommendation_kind" AS ENUM('hotel', 'restaurant');--> statement-breakpoint
CREATE TYPE "public"."traveler_type" AS ENUM('solo', 'couple', 'family', 'friends');--> statement-breakpoint
CREATE TYPE "public"."trip_status" AS ENUM('pending', 'generating', 'completed', 'failed');--> statement-breakpoint
CREATE TABLE "generations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"trip_id" uuid,
	"input" jsonb NOT NULL,
	"resolved_destination" text,
	"status" "generation_status" DEFAULT 'in_progress' NOT NULL,
	"error_code" text,
	"error_message" text,
	"model" text,
	"input_tokens" integer,
	"output_tokens" integer,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"duration_ms" integer
);
--> statement-breakpoint
CREATE TABLE "itinerary_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"day_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"time" char(5),
	"title" text NOT NULL,
	"description" text,
	"category" "item_category" NOT NULL,
	"est_cost" numeric(12, 2),
	"source" "item_source" DEFAULT 'ai' NOT NULL,
	"notes" text,
	"lat" double precision,
	"lng" double precision
);
--> statement-breakpoint
CREATE TABLE "recommendations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"kind" "recommendation_kind" NOT NULL,
	"name" text NOT NULL,
	"area" text,
	"price_text" text,
	"est_cost" numeric(12, 2),
	"description" text,
	"position" integer NOT NULL,
	"lat" double precision,
	"lng" double precision
);
--> statement-breakpoint
CREATE TABLE "trip_days" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"day_index" smallint NOT NULL,
	"date" date NOT NULL,
	"title" text NOT NULL,
	CONSTRAINT "trip_days_trip_day_unique" UNIQUE("trip_id","day_index")
);
--> statement-breakpoint
CREATE TABLE "trips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"destination_input" text NOT NULL,
	"destination_name" text,
	"country" text,
	"lat" double precision,
	"lng" double precision,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"days" smallint NOT NULL,
	"travelers" smallint NOT NULL,
	"traveler_type" "traveler_type" NOT NULL,
	"interests" text[] DEFAULT '{}'::text[] NOT NULL,
	"budget_tier" "budget_tier" NOT NULL,
	"pace" "pace" NOT NULL,
	"budget_amount" numeric(12, 2),
	"currency" char(3) NOT NULL,
	"notes" text,
	"status" "trip_status" DEFAULT 'pending' NOT NULL,
	"progress_step" "progress_step" DEFAULT 'queued' NOT NULL,
	"error" text,
	"summary" text,
	"cost_breakdown" jsonb,
	"cover_imagekit_path" text,
	"cover_photographer" text,
	"cover_photographer_url" text,
	"is_favorite" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "trips_travelers_range" CHECK ("trips"."travelers" between 1 and 20),
	CONSTRAINT "trips_days_range" CHECK ("trips"."days" between 1 and 14),
	CONSTRAINT "trips_interests_max" CHECK (coalesce(array_length("trips"."interests", 1), 0) <= 5),
	CONSTRAINT "trips_notes_length" CHECK ("trips"."notes" is null or char_length("trips"."notes") <= 500)
);
--> statement-breakpoint
CREATE TABLE "usage_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"generation_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"counted" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
ALTER TABLE "generations" ADD CONSTRAINT "generations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generations" ADD CONSTRAINT "generations_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "itinerary_items" ADD CONSTRAINT "itinerary_items_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "itinerary_items" ADD CONSTRAINT "itinerary_items_day_id_trip_days_id_fk" FOREIGN KEY ("day_id") REFERENCES "public"."trip_days"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recommendations" ADD CONSTRAINT "recommendations_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_days" ADD CONSTRAINT "trip_days_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trips" ADD CONSTRAINT "trips_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_events" ADD CONSTRAINT "usage_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "generations_user_started_idx" ON "generations" USING btree ("user_id","started_at");--> statement-breakpoint
CREATE INDEX "itinerary_items_day_id_idx" ON "itinerary_items" USING btree ("day_id");--> statement-breakpoint
CREATE INDEX "itinerary_items_trip_id_idx" ON "itinerary_items" USING btree ("trip_id");--> statement-breakpoint
CREATE INDEX "recommendations_trip_id_idx" ON "recommendations" USING btree ("trip_id");--> statement-breakpoint
CREATE INDEX "trips_user_id_idx" ON "trips" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "usage_events_user_created_idx" ON "usage_events" USING btree ("user_id","created_at");