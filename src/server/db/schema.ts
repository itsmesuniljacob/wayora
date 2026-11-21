import { sql } from "drizzle-orm";
import {
  boolean,
  char,
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import type { CostBreakdown, Photo, TripInput } from "../../shared/trip";
import {
  BUDGET_TIERS,
  ITEM_CATEGORIES,
  PACES,
  PROGRESS_STEPS,
  TRAVELER_TYPES,
  TRIP_STATUSES,
} from "../../shared/trip";

export const users = pgTable("users", {
  id: text("id").primaryKey(), // Clerk user ID
  email: text("email").notNull(),
  name: text("name"),
  imageUrl: text("image_url"),
  defaultCurrency: char("default_currency", { length: 3 }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type User = typeof users.$inferSelect;

// Tombstones for deleted Clerk users. Clerk IDs are never reused, so a row here
// permanently blocks late or out-of-order upsert events from recreating the user.
export const deletedUsers = pgTable("deleted_users", {
  id: text("id").primaryKey(), // Clerk user ID
  deletedAt: timestamp("deleted_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// ---- Trips ----

export const travelerTypeEnum = pgEnum("traveler_type", TRAVELER_TYPES);
export const budgetTierEnum = pgEnum("budget_tier", BUDGET_TIERS);
export const paceEnum = pgEnum("pace", PACES);
export const tripStatusEnum = pgEnum("trip_status", TRIP_STATUSES);
export const progressStepEnum = pgEnum("progress_step", PROGRESS_STEPS);
export const itemCategoryEnum = pgEnum("item_category", ITEM_CATEGORIES);
export const itemSourceEnum = pgEnum("item_source", ["ai", "user"]);
export const recommendationKindEnum = pgEnum("recommendation_kind", ["hotel", "restaurant"]);
export const generationStatusEnum = pgEnum("generation_status", [
  "in_progress",
  "completed",
  "failed",
]);

const money = (name: string) => numeric(name, { precision: 12, scale: 2, mode: "number" });

/** A user-uploaded cover stored in ImageKit (resized on upload). */
export type CustomCover = { fileId: string; url: string; width: number | null; height: number | null };

export const trips = pgTable(
  "trips",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),

    destinationInput: text("destination_input").notNull(),
    destinationName: text("destination_name"),
    country: text("country"),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),

    startDate: date("start_date", { mode: "string" }).notNull(),
    endDate: date("end_date", { mode: "string" }).notNull(),
    days: smallint("days").notNull(),

    travelers: smallint("travelers").notNull(),
    travelerType: travelerTypeEnum("traveler_type").notNull(),
    interests: text("interests").array().notNull().default(sql`'{}'::text[]`),
    budgetTier: budgetTierEnum("budget_tier").notNull(),
    pace: paceEnum("pace").notNull(),
    budgetAmount: money("budget_amount"),
    currency: char("currency", { length: 3 }).notNull(),
    notes: text("notes"),

    status: tripStatusEnum("status").notNull().default("pending"),
    progressStep: progressStepEnum("progress_step").notNull().default("queued"),
    error: text("error"),

    summary: text("summary"),
    costBreakdown: jsonb("cost_breakdown").$type<CostBreakdown>(),

    coverPhoto: jsonb("cover_photo").$type<Photo>(),
    /** A photo the user uploaded to ImageKit; replaces `coverPhoto` when set. */
    customCover: jsonb("custom_cover").$type<CustomCover>(),

    isFavorite: boolean("is_favorite").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [
    index("trips_user_id_idx").on(t.userId),
    check("trips_travelers_range", sql`${t.travelers} between 1 and 20`),
    check("trips_days_range", sql`${t.days} between 1 and 14`),
    check("trips_interests_max", sql`coalesce(array_length(${t.interests}, 1), 0) <= 5`),
    check("trips_notes_length", sql`${t.notes} is null or char_length(${t.notes}) <= 500`),
  ],
);

export type Trip = typeof trips.$inferSelect;

export const tripDays = pgTable(
  "trip_days",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    dayIndex: smallint("day_index").notNull(),
    date: date("date", { mode: "string" }).notNull(),
    title: text("title").notNull(),
    photo: jsonb("photo").$type<Photo>(),
  },
  (t) => [unique("trip_days_trip_day_unique").on(t.tripId, t.dayIndex)],
);

export const itineraryItems = pgTable(
  "itinerary_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    dayId: uuid("day_id")
      .notNull()
      .references(() => tripDays.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    time: char("time", { length: 5 }), // HH:mm
    title: text("title").notNull(),
    description: text("description"),
    category: itemCategoryEnum("category").notNull(),
    estCost: money("est_cost"),
    source: itemSourceEnum("source").notNull().default("ai"),
    notes: text("notes"),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
  },
  (t) => [index("itinerary_items_day_id_idx").on(t.dayId), index("itinerary_items_trip_id_idx").on(t.tripId)],
);

export const recommendations = pgTable(
  "recommendations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    kind: recommendationKindEnum("kind").notNull(),
    name: text("name").notNull(),
    area: text("area"),
    priceText: text("price_text"),
    estCost: money("est_cost"),
    description: text("description"),
    position: integer("position").notNull(),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
  },
  (t) => [index("recommendations_trip_id_idx").on(t.tripId)],
);

// User-visible generation history.
export const generations = pgTable(
  "generations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tripId: uuid("trip_id").references(() => trips.id, { onDelete: "set null" }),
    input: jsonb("input").$type<TripInput>().notNull(),
    resolvedDestination: text("resolved_destination"),
    status: generationStatusEnum("status").notNull().default("in_progress"),
    errorCode: text("error_code"),
    errorMessage: text("error_message"), // user-safe
    model: text("model"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    durationMs: integer("duration_ms"),
  },
  (t) => [index("generations_user_started_idx").on(t.userId, t.startedAt)],
);

// Internal quota ledger. Users can't delete these; deleting history or trips
// doesn't give quota back. `generation_id` deliberately has no FK.
export const usageEvents = pgTable(
  "usage_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    generationId: uuid("generation_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    counted: boolean("counted").notNull().default(true),
  },
  (t) => [index("usage_events_user_created_idx").on(t.userId, t.createdAt)],
);
