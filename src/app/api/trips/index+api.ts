import { requireUserId } from "@/server/auth";
import { ApiError, parseJson, withApi } from "@/server/http";
import { inngest } from "@/server/inngest/client";
import { errorMeta } from "@/server/log";
import { TRIP_GENERATE_REQUESTED_EVENT, type TripGenerateRequestedData } from "@/server/inngest/events";
import { createTrip, failTripAndGeneration, listTripsForUser } from "@/server/repositories/trips";
import { getUser } from "@/server/repositories/users";
import { isPastStart, tripInputSchema } from "@/shared/trip";

/** The signed-in user's trips (any status), favorites first. */
export const GET = withApi(async (request) => {
  const userId = await requireUserId(request);
  return Response.json({ trips: await listTripsForUser(userId) });
});

/** Starts a trip generation. Returns 202 with the new trip's id. */
export const POST = withApi(async (request) => {
  const userId = await requireUserId(request);
  const input = await parseJson(request, tripInputSchema);

  // One day of slack: the phone's "today" can be ahead of the server's UTC date.
  const serverToday = new Date().toISOString().slice(0, 10);
  if (isPastStart(input.startDate, serverToday, 1)) {
    throw new ApiError(422, "validation_failed", "Some fields need attention.", {
      fields: { startDate: "Trips can't start in the past" },
    });
  }

  const user = await getUser(userId);
  const currency = user?.defaultCurrency ?? "USD";
  const { tripId, generationId } = await createTrip(userId, input, currency);

  const data: TripGenerateRequestedData = { tripId, generationId, userId };
  try {
    await inngest.send({ name: TRIP_GENERATE_REQUESTED_EVENT, data });
  } catch (error) {
    console.error("Failed to enqueue trip generation", { tripId, ...errorMeta(error) });
    await failTripAndGeneration(tripId, generationId, {
      code: "enqueue_failed",
      message: "We couldn't start planning your trip. Please try again.",
    });
    throw new ApiError(503, "enqueue_failed", "We couldn't start planning your trip. Please try again.");
  }

  return Response.json({ tripId }, { status: 202 });
});
