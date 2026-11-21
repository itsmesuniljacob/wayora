import { and, asc, desc, eq, sql } from "drizzle-orm";

import { db } from "@/server/db";
import {
  type CustomCover,
  generations,
  itineraryItems,
  recommendations,
  tripDays,
  trips,
  usageEvents,
} from "@/server/db/schema";
import { ApiError } from "@/server/http";
import { getUsage, uncountGeneration } from "@/server/repositories/usage";
import { type TripDto, type TripInput, type TripSummaryDto, tripLength } from "@/shared/trip";

const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

/**
 * Creates the trip, its history entry and the quota ledger row in one
 * transaction. A per-user advisory lock serializes concurrent requests so the
 * limit and the one-at-a-time rule can't be raced.
 */
export async function createTrip(userId: string, input: TripInput, currency: string) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`generate:${userId}`}))`);

    const usage = await getUsage(userId, tx);
    if (usage.inFlight) {
      throw new ApiError(409, "generation_in_progress", "You already have a trip being planned. Wait for it to finish.");
    }
    if (usage.remaining <= 0) {
      const when = usage.resetAt ? ` You can plan another at ${formatTime(usage.resetAt)}.` : "";
      throw new ApiError(
        429,
        "rate_limited",
        `You've planned ${usage.limit} trips in the last 24 hours.${when}`,
        { resetAt: usage.resetAt },
      );
    }

    const [trip] = await tx
      .insert(trips)
      .values({
        userId,
        destinationInput: input.destination,
        startDate: input.startDate,
        endDate: input.endDate,
        days: tripLength(input.startDate, input.endDate),
        travelers: input.travelers,
        travelerType: input.travelerType,
        interests: input.interests,
        budgetTier: input.budgetTier,
        pace: input.pace,
        currency,
        notes: input.notes || null,
      })
      .returning({ id: trips.id });
    if (!trip) throw new Error("Trip insert returned no row");

    const [generation] = await tx
      .insert(generations)
      .values({ userId, tripId: trip.id, input })
      .returning({ id: generations.id });
    if (!generation) throw new Error("Generation insert returned no row");

    await tx.insert(usageEvents).values({ userId, generationId: generation.id });

    return { tripId: trip.id, generationId: generation.id };
  });
}

/** Used when the job couldn't be queued: fail both rows and refund the quota. */
export async function failTripAndGeneration(
  tripId: string,
  generationId: string,
  error: { code: string; message: string },
) {
  await db.transaction(async (tx) => {
    await tx.update(trips).set({ status: "failed", error: error.message }).where(eq(trips.id, tripId));
    const [generation] = await tx
      .update(generations)
      .set({
        status: "failed",
        errorCode: error.code,
        errorMessage: error.message,
        finishedAt: new Date(),
        durationMs: sql`(extract(epoch from now() - ${generations.startedAt}) * 1000)::int`,
      })
      .where(and(eq(generations.id, generationId), eq(generations.status, "in_progress")))
      .returning({ id: generations.id });
    // Only refund once, and never for a generation that already completed.
    if (generation) await uncountGeneration(generationId, tx);
  });
}

/** All of the user's trips, any status: favorites first, then newest first. */
export async function listTripsForUser(userId: string): Promise<TripSummaryDto[]> {
  const activities = sql<number>`coalesce((
    select sum(${itineraryItems.estCost}) from ${itineraryItems} where ${itineraryItems.tripId} = ${trips.id}
  ), 0)`.mapWith(Number);

  const rows = await db
    .select({
      id: trips.id,
      status: trips.status,
      destination: trips.destinationInput,
      destinationName: trips.destinationName,
      country: trips.country,
      days: trips.days,
      travelers: trips.travelers,
      budgetTier: trips.budgetTier,
      currency: trips.currency,
      coverPhoto: trips.coverPhoto,
      customCover: trips.customCover,
      costBreakdown: trips.costBreakdown,
      activities,
      isFavorite: trips.isFavorite,
      createdAt: trips.createdAt,
    })
    .from(trips)
    .where(eq(trips.userId, userId))
    .orderBy(desc(trips.isFavorite), desc(trips.createdAt));

  return rows.map(({ costBreakdown, activities, createdAt, customCover, ...trip }) => {
    const { hotels = 0, food = 0, transport = 0 } = costBreakdown ?? {};
    return {
      ...trip,
      customCoverUrl: customCover?.url ?? null,
      total: activities + hotels + food + transport,
      createdAt: createdAt.toISOString(),
    };
  });
}

/**
 * Deletes the owner's trip. Days, items and recommendations cascade; its
 * generation history entry stays with `trip_id` set to null, and the quota
 * ledger is untouched (deleting a trip doesn't give quota back).
 *
 * Returns "not_found" when it doesn't exist or belongs to someone else, and
 * "in_progress" while it's still generating (the job is still writing to it).
 * On "deleted", `customCoverFileId` is the ImageKit file the caller should remove.
 */
export async function deleteTripForUser(
  userId: string,
  tripId: string,
): Promise<
  { result: "deleted"; customCoverFileId: string | null } | { result: "not_found" } | { result: "in_progress" }
> {
  const owned = and(eq(trips.id, tripId), eq(trips.userId, userId));
  const [trip] = await db.select({ status: trips.status }).from(trips).where(owned);
  if (!trip) return { result: "not_found" };
  if (trip.status === "pending" || trip.status === "generating") return { result: "in_progress" };

  const [deleted] = await db.delete(trips).where(owned).returning({ customCover: trips.customCover });
  if (!deleted) return { result: "not_found" };
  return { result: "deleted", customCoverFileId: deleted.customCover?.fileId ?? null };
}

/** The owner's trip's current custom cover, or `undefined` when the trip isn't theirs or doesn't exist. */
export async function getCustomCoverForUser(userId: string, tripId: string): Promise<CustomCover | null | undefined> {
  const [trip] = await db
    .select({ customCover: trips.customCover })
    .from(trips)
    .where(and(eq(trips.id, tripId), eq(trips.userId, userId)));
  return trip ? trip.customCover : undefined;
}

/** Sets the owner's custom cover. Returns false when the trip is gone or isn't theirs. */
export async function setCustomCoverForUser(userId: string, tripId: string, cover: CustomCover): Promise<boolean> {
  const updated = await db
    .update(trips)
    .set({ customCover: cover })
    .where(and(eq(trips.id, tripId), eq(trips.userId, userId)))
    .returning({ id: trips.id });
  return updated.length > 0;
}

/** The full trip for its owner, or null (also when it belongs to someone else). */
export async function getTripForUser(userId: string, tripId: string): Promise<TripDto | null> {
  const [trip] = await db
    .select()
    .from(trips)
    .where(and(eq(trips.id, tripId), eq(trips.userId, userId)));
  if (!trip) return null;

  const [days, items, recs] = await Promise.all([
    db.select().from(tripDays).where(eq(tripDays.tripId, tripId)).orderBy(asc(tripDays.dayIndex)),
    db.select().from(itineraryItems).where(eq(itineraryItems.tripId, tripId)).orderBy(asc(itineraryItems.position)),
    db.select().from(recommendations).where(eq(recommendations.tripId, tripId)).orderBy(asc(recommendations.position)),
  ]);

  const itinerary = days.map((day) => {
    const dayItems = items
      .filter((item) => item.dayId === day.id)
      .map((item) => ({
        id: item.id,
        position: item.position,
        time: item.time,
        title: item.title,
        description: item.description,
        category: item.category,
        estCost: item.estCost,
        source: item.source,
        lat: item.lat,
        lng: item.lng,
      }));
    return {
      id: day.id,
      dayIndex: day.dayIndex,
      date: day.date,
      title: day.title,
      photo: day.photo,
      total: dayItems.reduce((sum, item) => sum + (item.estCost ?? 0), 0),
      items: dayItems,
    };
  });

  const activities = itinerary.reduce((sum, day) => sum + day.total, 0);
  const { hotels = 0, food = 0, transport = 0 } = trip.costBreakdown ?? {};

  return {
    id: trip.id,
    status: trip.status,
    progressStep: trip.progressStep,
    error: trip.error,
    input: {
      destination: trip.destinationInput,
      startDate: trip.startDate,
      endDate: trip.endDate,
      travelers: trip.travelers,
      travelerType: trip.travelerType,
      interests: trip.interests as TripInput["interests"],
      budgetTier: trip.budgetTier,
      pace: trip.pace,
      notes: trip.notes ?? undefined,
    },
    destinationName: trip.destinationName,
    country: trip.country,
    lat: trip.lat,
    lng: trip.lng,
    days: trip.days,
    currency: trip.currency,
    summary: trip.summary,
    coverPhoto: trip.coverPhoto,
    customCoverUrl: trip.customCover?.url ?? null,
    costBreakdown: trip.costBreakdown,
    totals: { activities, hotels, food, transport, total: activities + hotels + food + transport },
    itinerary,
    recommendations: recs.map((rec) => ({
      id: rec.id,
      kind: rec.kind,
      name: rec.name,
      area: rec.area,
      priceText: rec.priceText,
      estCost: rec.estCost,
      description: rec.description,
      lat: rec.lat,
      lng: rec.lng,
    })),
    createdAt: trip.createdAt.toISOString(),
    completedAt: trip.completedAt?.toISOString() ?? null,
  };
}
