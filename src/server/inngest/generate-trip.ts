import { and, eq, sql } from "drizzle-orm";
import { NonRetriableError } from "inngest";

import { AI_UNAVAILABLE, generateStructured, MODEL, type TokenUsage } from "@/server/llm";
import { db } from "@/server/db";
import { generations, itineraryItems, recommendations, tripDays, trips } from "@/server/db/schema";
import { checkPin, isValidCoordinate } from "@/server/geo";
import { failTripAndGeneration } from "@/server/repositories/trips";
import { searchDestinationPhotos, trackPhotoUse } from "@/server/unsplash";
import {
  DESTINATION_SYSTEM,
  daysPrompt,
  destinationPrompt,
  overviewPrompt,
  PLANNER_SYSTEM,
  type PromptTrip,
} from "@/server/trip-prompts";
import { type DaysResult, daysSchema, destinationSchema, overviewSchema } from "@/shared/ai-output";
import type { Photo, ProgressStep } from "@/shared/trip";

import { inngest } from "./client";
import { TRIP_GENERATE_REQUESTED_EVENT, tripGenerateRequestedSchema } from "./events";

const DAYS_PER_BATCH = 4;
const DESTINATION_NOT_FOUND = "destination_not_found";

const FAILURES = {
  destinationNotFound: {
    code: DESTINATION_NOT_FOUND,
    message: "We couldn't find that destination. Check the spelling and try again.",
  },
  aiUnavailable: {
    code: AI_UNAVAILABLE,
    message: "Trip planning is temporarily unavailable. Please try again later.",
  },
  generic: {
    code: "generation_failed",
    message: "Something went wrong while planning your trip. Please try again.",
  },
};

/** Maps the final error to a known code; anything unexpected is generic. */
const failureFor = (message: string) =>
  message === DESTINATION_NOT_FOUND
    ? FAILURES.destinationNotFound
    : message === AI_UNAVAILABLE
      ? FAILURES.aiUnavailable
      : FAILURES.generic;

const setProgress = (tripId: string, progressStep: ProgressStep) =>
  db.update(trips).set({ progressStep }).where(eq(trips.id, tripId));

/** Adds `offset` days to a YYYY-MM-DD date. */
const addDays = (isoDate: string, offset: number) => {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};

const cleanCost = (n: number) => (Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null);
const cleanTime = (t: string | null) => (t && /^([01]\d|2[0-3]):[0-5]\d$/.test(t) ? t : null);

const sumUsage = (all: TokenUsage[]) =>
  all.reduce((acc, u) => ({ input: acc.input + u.input, output: acc.output + u.output }), { input: 0, output: 0 });

export const generateTrip = inngest.createFunction(
  {
    id: "generate-trip",
    triggers: [{ event: TRIP_GENERATE_REQUESTED_EVENT }],
    idempotency: "event.data.tripId",
    retries: 3,
    concurrency: { key: "event.data.userId", limit: 1 },
    onFailure: async ({ event, error }) => {
      const parsed = tripGenerateRequestedSchema.safeParse(event.data.event.data);
      if (!parsed.success) return;
      const { tripId, generationId } = parsed.data;
      const { code, message } = failureFor(error.message);
      await failTripAndGeneration(tripId, generationId, { code, message });
      // Sentry for server code lands in Phase 9; log ids only, never inputs or prompts.
      console.error("Trip generation failed", { tripId, generationId, code });
    },
  },
  async ({ event, step }) => {
    const { tripId, generationId } = tripGenerateRequestedSchema.parse(event.data);

    // Step 1: mark the trip as generating and load its inputs.
    const trip = await step.run("mark-generating", async () => {
      const [row] = await db
        .update(trips)
        .set({ status: "generating", progressStep: "resolving_destination" })
        .where(and(eq(trips.id, tripId), sql`${trips.status} in ('pending', 'generating')`))
        .returning();
      if (!row) throw new NonRetriableError("Trip is missing or already finished");
      return {
        destinationInput: row.destinationInput,
        startDate: row.startDate,
        days: row.days,
        travelers: row.travelers,
        travelerType: row.travelerType,
        interests: row.interests,
        budgetTier: row.budgetTier,
        pace: row.pace,
        currency: row.currency,
        notes: row.notes,
      };
    });

    // Step 2: resolve the free-text destination.
    const destination = await step.run("resolve-destination", async () => {
      const { data, usage } = await generateStructured({
        schema: destinationSchema,
        name: "destination",
        system: DESTINATION_SYSTEM,
        prompt: destinationPrompt(trip.destinationInput),
        maxTokens: 1000,
      });
      if (!data.valid || !isValidCoordinate(data.lat, data.lng) || !data.name.trim()) {
        throw new NonRetriableError(DESTINATION_NOT_FOUND);
      }
      const name = data.name.trim();
      const country = data.country.trim();
      const label = country ? `${name}, ${country}` : name;
      await db
        .update(trips)
        .set({ destinationName: name, country, lat: data.lat, lng: data.lng, progressStep: "planning_trip" })
        .where(eq(trips.id, tripId));
      await db.update(generations).set({ resolvedDestination: label }).where(eq(generations.id, generationId));
      return { name, country, label, lat: data.lat, lng: data.lng, usage };
    });

    const promptTrip: PromptTrip = { ...trip, destination: destination.label };

    // Step 3: skeleton, hotels, restaurants and cost breakdown.
    const overview = await step.run("plan-overview", async () => {
      const result = await generateStructured({
        schema: overviewSchema,
        name: "trip_overview",
        system: PLANNER_SYSTEM,
        prompt: overviewPrompt(promptTrip),
      });
      if (result.data.dayTitles.length !== trip.days) {
        throw new Error("Overview day count mismatch");
      }
      await setProgress(tripId, "building_days");
      return result;
    });

    // Step 4: day details, in batches so each step stays short.
    const batches: { days: DaysResult["days"]; usage: TokenUsage }[] = [];
    for (let first = 1; first <= trip.days; first += DAYS_PER_BATCH) {
      const dayNumbers = Array.from(
        { length: Math.min(DAYS_PER_BATCH, trip.days - first + 1) },
        (_, i) => first + i,
      );
      const batch = await step.run(`plan-days-${first}`, async () => {
        const { data, usage } = await generateStructured({
          schema: daysSchema,
          name: "trip_days",
          system: PLANNER_SYSTEM,
          prompt: daysPrompt(
            promptTrip,
            overview.data.dayTitles,
            dayNumbers,
            overview.data.restaurants.map((r) => r.name),
          ),
        });
        const returned = data.days.map((d) => d.dayNumber).sort((a, b) => a - b);
        if (returned.join() !== dayNumbers.join() || data.days.some((d) => d.items.length === 0)) {
          throw new Error("Day batch mismatch");
        }
        return { days: data.days, usage };
      });
      batches.push(batch);
    }

    // Step 5: destination photos (cover + one per day). Never fails the trip:
    // without photos the app shows a gradient.
    const photos = await step.run("find-photos", async () => {
      const query = [destination.name, destination.country].filter(Boolean).join(" ");
      const { photos: found, downloadLocations } = await searchDestinationPhotos(query, trip.days + 1);
      if (!found.length) return { cover: null, days: [] as (Photo | null)[] };
      const firstDownload = downloadLocations[0];
      if (firstDownload) await trackPhotoUse(firstDownload);
      // Day i gets photo i+1; with fewer results, reuse them in order.
      const days = Array.from({ length: trip.days }, (_, i) =>
        found.length > 1 ? (found[1 + (i % (found.length - 1))] ?? null) : (found[0] ?? null),
      );
      return { cover: found[0] ?? null, days };
    });

    // Step 6: save everything in one transaction and complete the trip.
    await step.run("save-trip", async () => {
      await setProgress(tripId, "finalizing");
      const center = { lat: destination.lat, lng: destination.lng };
      const usage = sumUsage([destination.usage, overview.usage, ...batches.map((b) => b.usage)]);
      const days = batches.flatMap((b) => b.days).sort((a, b) => a.dayNumber - b.dayNumber);
      const { hotels, restaurants, costBreakdown, summary, dayTitles } = overview.data;

      await db.transaction(async (tx) => {
        // Lock the trip so it can't be expired while saving.
        const [current] = await tx.select({ status: trips.status }).from(trips).where(eq(trips.id, tripId)).for("update");
        if (current?.status === "completed") return; // an earlier attempt already saved it
        if (current?.status !== "generating") throw new NonRetriableError("Trip is missing or already finished");

        // A retried save starts clean.
        await tx.delete(tripDays).where(eq(tripDays.tripId, tripId));
        await tx.delete(recommendations).where(eq(recommendations.tripId, tripId));

        const dayRows = await tx
          .insert(tripDays)
          .values(
            dayTitles.map((title, i) => ({
              tripId,
              dayIndex: i,
              date: addDays(trip.startDate, i),
              title: title.trim(),
              photo: photos.days.at(i) ?? null,
            })),
          )
          .returning({ id: tripDays.id, dayIndex: tripDays.dayIndex });
        const dayIdByIndex = new Map(dayRows.map((d) => [d.dayIndex, d.id]));

        const itemRows = days.flatMap((day) => {
          const dayId = dayIdByIndex.get(day.dayNumber - 1);
          if (!dayId) throw new Error("Inserted day row is missing");
          return day.items.map((item, position) => ({
            tripId,
            dayId,
            position,
            time: cleanTime(item.time),
            title: item.title.trim(),
            description: item.description.trim() || null,
            category: item.category,
            estCost: cleanCost(item.estCost),
            source: "ai" as const,
            ...checkPin(item, center),
          }));
        });
        if (itemRows.length) await tx.insert(itineraryItems).values(itemRows);

        const recRows = [
          ...hotels.map((r, position) => ({ kind: "hotel" as const, r, position })),
          ...restaurants.map((r, position) => ({ kind: "restaurant" as const, r, position })),
        ].map(({ kind, r, position }) => ({
          tripId,
          kind,
          position,
          name: r.name.trim(),
          area: r.area.trim() || null,
          priceText: r.priceText.trim() || null,
          estCost: cleanCost(r.estCost),
          description: r.description.trim() || null,
          ...checkPin(r, center),
        }));
        if (recRows.length) await tx.insert(recommendations).values(recRows);

        await tx
          .update(trips)
          .set({
            status: "completed",
            summary: summary.trim(),
            coverPhoto: photos.cover,
            costBreakdown: {
              hotels: cleanCost(costBreakdown.hotels) ?? 0,
              food: cleanCost(costBreakdown.food) ?? 0,
              transport: cleanCost(costBreakdown.transport) ?? 0,
            },
            completedAt: new Date(),
            error: null,
          })
          .where(eq(trips.id, tripId));

        await tx
          .update(generations)
          .set({
            status: "completed",
            model: MODEL,
            inputTokens: usage.input,
            outputTokens: usage.output,
            finishedAt: new Date(),
            durationMs: sql`(extract(epoch from now() - ${generations.startedAt}) * 1000)::int`,
          })
          .where(eq(generations.id, generationId));
      });
    });

    return { tripId };
  },
);
