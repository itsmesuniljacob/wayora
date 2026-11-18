import { z } from "zod";

import { requireUserId } from "@/server/auth";
import { notFound, withApi } from "@/server/http";
import { getTripForUser } from "@/server/repositories/trips";

/** The trip with days, items, recommendations and computed totals (owner only). */
export const GET = withApi<Record<string, string>>(async (request, params) => {
  const userId = await requireUserId(request);
  const id = z.uuid().safeParse(params.id);
  if (!id.success) throw notFound();

  const trip = await getTripForUser(userId, id.data);
  if (!trip) throw notFound();
  return Response.json(trip);
});
