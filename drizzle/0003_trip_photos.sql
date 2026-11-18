SET QUOTED_IDENTIFIER ON;

ALTER TABLE "trip_days" ADD COLUMN "photo" jsonb;
--> statement-breakpoint
ALTER TABLE "trips" ADD COLUMN "cover_photo" jsonb;