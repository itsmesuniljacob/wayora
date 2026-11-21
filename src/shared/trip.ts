import { z } from "zod";

// Shared between the Plan a trip screen and the API. Limits mirror PLAN.md → Assumptions.
export const MAX_TRIP_DAYS = 14;
export const MAX_TRAVELERS = 20;
export const MAX_INTERESTS = 5;
export const MAX_NOTES_LENGTH = 500;
export const DAILY_GENERATION_LIMIT = 3;

export const BUDGET_TIERS = ["budget", "comfort", "luxury"] as const;
export const PACES = ["relaxed", "balanced", "fast"] as const;
export const TRAVELER_TYPES = ["solo", "couple", "family", "friends"] as const;
export const INTERESTS = [
  "Adventure",
  "Beaches",
  "Food & drink",
  "Culture",
  "Nature",
  "Nightlife",
  "Shopping",
  "History",
  "Relaxation",
  "Road trips",
] as const;

export type BudgetTier = (typeof BUDGET_TIERS)[number];
export type Pace = (typeof PACES)[number];
export type TravelerType = (typeof TRAVELER_TYPES)[number];

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

/** Whole days between two YYYY-MM-DD dates, inclusive of both ends. */
export function tripLength(startDate: string, endDate: string): number {
  const ms = Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`);
  return Math.round(ms / 86_400_000) + 1;
}

/** A local calendar date as YYYY-MM-DD (no UTC shift). */
export function toIsoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const tripInputSchema = z
  .object({
    destination: z
      .string()
      .trim()
      .min(2, "Enter a destination")
      .max(100, "Keep the destination under 100 characters"),
    startDate: isoDate,
    endDate: isoDate,
    travelers: z.number().int().min(1).max(MAX_TRAVELERS),
    travelerType: z.enum(TRAVELER_TYPES),
    interests: z
      .array(z.enum(INTERESTS))
      .max(MAX_INTERESTS, `Pick up to ${MAX_INTERESTS} interests`)
      .refine((list) => new Set(list).size === list.length, "Interests must be unique"),
    budgetTier: z.enum(BUDGET_TIERS),
    pace: z.enum(PACES),
    notes: z
      .string()
      .trim()
      .max(MAX_NOTES_LENGTH, `Keep notes under ${MAX_NOTES_LENGTH} characters`)
      .optional(),
  })
  .superRefine((input, ctx) => {
    const days = tripLength(input.startDate, input.endDate);
    if (days < 1) {
      ctx.addIssue({ code: "custom", path: ["endDate"], message: "End date must be after the start" });
    } else if (days > MAX_TRIP_DAYS) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: `Trips can be at most ${MAX_TRIP_DAYS} days`,
      });
    }
  });

export type TripInput = z.infer<typeof tripInputSchema>;

/**
 * Past-date check. The phone sends its local date; the server allows one day of
 * slack so a user ahead of UTC can still start a trip "today".
 */
export function isPastStart(startDate: string, today: string, slackDays = 0): boolean {
  return tripLength(startDate, today) - 1 > slackDays;
}

// ---- API shapes ----

export const TRIP_STATUSES = ["pending", "generating", "completed", "failed"] as const;
export type TripStatus = (typeof TRIP_STATUSES)[number];

export const PROGRESS_STEPS = [
  "queued",
  "resolving_destination",
  "planning_trip",
  "building_days",
  "finalizing",
] as const;
export type ProgressStep = (typeof PROGRESS_STEPS)[number];

export const ITEM_CATEGORIES = ["sight", "food", "activity", "transport", "other"] as const;
export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export type Usage = {
  limit: number;
  used: number;
  remaining: number;
  /** ISO time when the oldest counted generation leaves the 24h window, or null. */
  resetAt: string | null;
  /** A generation is currently running for this user. */
  inFlight: boolean;
};

export type CostBreakdown = { hotels: number; food: number; transport: number };

/**
 * An Unsplash photo. `url` is the raw image URL; the app adds size params
 * (Unsplash images are hotlinked, as their API terms require). Attribution
 * ("Photo by X on Unsplash") must be shown wherever the photo appears.
 */
export type Photo = {
  url: string;
  blurHash: string | null;
  alt: string | null;
  photographer: string;
  photographerUrl: string;
  photoUrl: string;
};

export type ItineraryItemDto = {
  id: string;
  position: number;
  time: string | null;
  title: string;
  description: string | null;
  category: ItemCategory;
  estCost: number | null;
  source: "ai" | "user";
  lat: number | null;
  lng: number | null;
};

export type TripDayDto = {
  id: string;
  dayIndex: number;
  date: string;
  title: string;
  photo: Photo | null;
  total: number;
  items: ItineraryItemDto[];
};

export type RecommendationDto = {
  id: string;
  kind: "hotel" | "restaurant";
  name: string;
  area: string | null;
  priceText: string | null;
  estCost: number | null;
  description: string | null;
  lat: number | null;
  lng: number | null;
};

export type TripDto = {
  id: string;
  status: TripStatus;
  progressStep: ProgressStep;
  error: string | null;
  input: TripInput;
  destinationName: string | null;
  country: string | null;
  lat: number | null;
  lng: number | null;
  days: number;
  currency: string;
  summary: string | null;
  coverPhoto: Photo | null;
  /** ImageKit URL of a user-uploaded cover; shown instead of `coverPhoto` when set. */
  customCoverUrl: string | null;
  costBreakdown: CostBreakdown | null;
  totals: { activities: number; hotels: number; food: number; transport: number; total: number };
  itinerary: TripDayDto[];
  recommendations: RecommendationDto[];
  createdAt: string;
  completedAt: string | null;
};

/** A row in the Trips list (`GET /api/trips`). */
export type TripSummaryDto = {
  id: string;
  status: TripStatus;
  destination: string;
  destinationName: string | null;
  country: string | null;
  days: number;
  travelers: number;
  budgetTier: BudgetTier;
  currency: string;
  coverPhoto: Photo | null;
  /** ImageKit URL of a user-uploaded cover; shown instead of `coverPhoto` when set. */
  customCoverUrl: string | null;
  /** Estimated trip total (activities + hotels + food + transport). */
  total: number;
  isFavorite: boolean;
  createdAt: string;
};

export type MeDto = {
  id: string;
  email: string;
  name: string | null;
  imageUrl: string | null;
  defaultCurrency: string | null;
  usage: Usage;
};

/** Standard API error body: `{ error: { code, message, ...details } }`. */
export type ApiErrorBody = {
  error: {
    code: string;
    message: string;
    resetAt?: string | null;
    fields?: Record<string, string>;
  };
};
