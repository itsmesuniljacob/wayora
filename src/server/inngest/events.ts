import { z } from "zod";

export const TRIP_GENERATE_REQUESTED_EVENT = "trip/generate.requested";

export const tripGenerateRequestedSchema = z.object({
  tripId: z.uuid(),
  generationId: z.uuid(),
  userId: z.string().min(1),
});

export type TripGenerateRequestedData = z.infer<typeof tripGenerateRequestedSchema>;
