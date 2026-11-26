import { and, asc, desc, eq, inArray, lte, sql, sum } from "drizzle-orm";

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
import { errorMeta } from "@/server/log";
import { isMentioned } from "@/server/places";
import { getUsage, STALE_BEFORE, uncountGeneration } from "@/server/repositories/usage";
import {
  type CostBreakdown,
  type ItemCategory,
  type TripDto,
  type TripInput,
  type TripSummaryDto,
  tripLength,
} from "@/shared/trip";

const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

/**
 * Estimated trip costs. Itinerary meals and transfers are part of the AI's
 * whole-trip food and transport estimates, so they're left out of activities.
 * Food and transport are the larger of the estimate and those items' sum.
 */
function tripTotals(costs: { category: ItemCategory; cost: number | null }[], breakdown: CostBreakdown | null) {
  let activities = 0;
  let foodItems = 0;
  let transportItems = 0;
  for (const { category, cost } of costs) {
    if (category === "food") foodItems += cost ?? 0;
    else if (category === "transport") transportItems += cost ?? 0;
    else activities += cost ?? 0;
  }
  const hotels = breakdown?.hotels ?? 0;
  const food = Math.max(breakdown?.food ?? 0, foodItems);
  const transport = Math.max(breakdown?.transport ?? 0, transportItems);
  return { activities, hotels, food, transport, total: activities + hotels + food + transport };
}

/**
 * Creates the trip, its history entry and the quota ledger row in one
 * transaction. A per-user advisory lock serializes concurrent requests so the
 * limit and the one-at-a-time rule can't be raced.
 */
export async function createTrip(userId: string, input: TripInput, currency: string) {
  await expireStaleGenerations(userId);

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

/**
 * Fails an unfinished trip and its history entry, and refunds the quota. Does
 * nothing to a trip or generation that has already finished.
 */
export async function failTripAndGeneration(
  tripId: string,
  generationId: string,
  error: { code: string; message: string },
) {
  await db.transaction(async (tx) => {
    await tx
      .update(trips)
      .set({ status: "failed", error: error.message })
      .where(and(eq(trips.id, tripId), inArray(trips.status, ["pending", "generating"])));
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

/**
 * Fails the user's generations that are still unfinished past the stale cutoff
 * (e.g. the job never ran), so their trips can be retried or deleted. Runs when
 * trips or usage are accessed, so it works even if the job runner is down.
 */
export async function expireStaleGenerations(userId: string) {
  const stale = await db
    .select({ generationId: generations.id, tripId: generations.tripId })
    .from(generations)
    .where(
      and(
        eq(generations.userId, userId),
        eq(generations.status, "in_progress"),
        lte(generations.startedAt, STALE_BEFORE),
      ),
    );

  for (const { tripId, generationId } of stale) {
    // An unfinished trip can't be deleted, so its generation always has one.
    if (!tripId) continue;
    try {
      await failTripAndGeneration(tripId, generationId, {
        code: "timed_out",
        message: "Planning your trip took too long. Please try again.",
      });
    } catch (error) {
      // Cleanup must not block the request; the next one tries again.
      console.error("Failed to expire a stuck trip", { tripId, ...errorMeta(error) });
    }
  }
}

/** All of the user's trips, any status: favorites first, then newest first. */
export async function listTripsForUser(userId: string): Promise<TripSummaryDto[]> {
  await expireStaleGenerations(userId);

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
      isFavorite: trips.isFavorite,
      createdAt: trips.createdAt,
    })
    .from(trips)
    .where(eq(trips.userId, userId))
    .orderBy(desc(trips.isFavorite), desc(trips.createdAt));

  // A separate grouped query: in a correlated `sql` subquery Drizzle drops table
  // names from columns, so the correlation silently matches nothing.
  const itemCosts = await db
    .select({
      tripId: itineraryItems.tripId,
      category: itineraryItems.category,
      cost: sum(itineraryItems.estCost).mapWith(Number),
    })
    .from(itineraryItems)
    .innerJoin(trips, eq(trips.id, itineraryItems.tripId))
    .where(eq(trips.userId, userId))
    .groupBy(itineraryItems.tripId, itineraryItems.category);

  return rows.map(({ costBreakdown, createdAt, customCover, ...trip }) => ({
    ...trip,
    customCoverUrl: customCover?.url ?? null,
    total: tripTotals(
      itemCosts.filter((row) => row.tripId === trip.id),
      costBreakdown,
    ).total,
    createdAt: createdAt.toISOString(),
  }));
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
  await expireStaleGenerations(userId);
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
  await expireStaleGenerations(userId);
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

  // A restaurant that's already one of the itinerary's meals isn't suggested again.
  const meals = items
    .filter((item) => item.category === "food")
    .map((item) => `${item.title}. ${item.description ?? ""}`);
  const suggestions = recs.filter((rec) => rec.kind !== "restaurant" || !isMentioned(rec.name, meals));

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
    totals: tripTotals(
      items.map((item) => ({ category: item.category, cost: item.estCost })),
      trip.costBreakdown,
    ),
    itinerary,
    recommendations: suggestions.map((rec) => ({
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
