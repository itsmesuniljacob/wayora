import { z } from "zod";

import { requireUserId } from "@/server/auth";
import { ApiError, notFound, withApi } from "@/server/http";
import { deleteTripCover } from "@/server/imagekit";
import { deleteTripForUser, getTripForUser } from "@/server/repositories/trips";

/** The trip with days, items, recommendations and computed totals (owner only). */
export const GET = withApi<Record<string, string>>(async (request, params) => {
  const userId = await requireUserId(request);
  const id = z.uuid().safeParse(params.id);
  if (!id.success) throw notFound();

  const trip = await getTripForUser(userId, id.data);
  if (!trip) throw notFound();
  return Response.json(trip);
});

/** Deletes the trip (owner only). 409 while it's still being generated. */
export const DELETE = withApi<Record<string, string>>(async (request, params) => {
  const userId = await requireUserId(request);
  const id = z.uuid().safeParse(params.id);
  if (!id.success) throw notFound();

  const deleted = await deleteTripForUser(userId, id.data);
  if (deleted.result === "not_found") throw notFound();
  if (deleted.result === "in_progress") {
    throw new ApiError(409, "generation_in_progress", "This trip is still being planned. Try again once it’s ready.");
  }
  if (deleted.customCoverFileId) await deleteTripCover(deleted.customCoverFileId);
  return new Response(null, { status: 204 });
});
