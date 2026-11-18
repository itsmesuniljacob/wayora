import { z } from "zod";

import { ITEM_CATEGORIES } from "./trip";

// Structured-output schemas for the trip-generation steps. The model's responses are
// constrained to these shapes and parsed with Zod again before anything is saved.
// Range checks (coordinates, costs) are applied in code after parsing, because
// structured outputs only enforce a subset of JSON Schema.

const coordinate = z.number().nullable();

export const destinationSchema = z.object({
  valid: z.boolean().describe("False if the text is not a real, travelable place"),
  name: z.string().describe("Canonical city or region name, e.g. 'Tokyo'"),
  country: z.string().describe("Country name in English"),
  lat: z.number(),
  lng: z.number(),
});
export type DestinationResult = z.infer<typeof destinationSchema>;

const recommendationSchema = z.object({
  name: z.string(),
  area: z.string().describe("Neighborhood or district"),
  priceText: z.string().describe("Short price hint, e.g. '$$' or '120/night'"),
  estCost: z.number().describe("Estimated cost in the trip currency for the whole group"),
  description: z.string().describe("One or two sentences"),
  lat: coordinate,
  lng: coordinate,
});

export const overviewSchema = z.object({
  summary: z.string().describe("Two or three sentences summarizing the trip"),
  dayTitles: z.array(z.string()).describe("One short theme title per day, in order"),
  hotels: z.array(recommendationSchema).describe("Three hotel options"),
  restaurants: z.array(recommendationSchema).describe("Four to six restaurant options"),
  costBreakdown: z.object({
    hotels: z.number().describe("Total lodging for the whole trip and group"),
    food: z.number().describe("Total food and drink for the whole trip and group"),
    transport: z.number().describe("Total local transport for the whole trip and group"),
  }),
});
export type OverviewResult = z.infer<typeof overviewSchema>;

export const daysSchema = z.object({
  days: z.array(
    z.object({
      dayNumber: z.number().int().describe("1-based day number from the request"),
      items: z.array(
        z.object({
          time: z.string().nullable().describe("24h start time HH:mm, or null"),
          title: z.string(),
          description: z.string().describe("One or two sentences"),
          category: z.enum(ITEM_CATEGORIES),
          estCost: z.number().describe("Cost for the whole group in the trip currency; 0 if free"),
          lat: coordinate,
          lng: coordinate,
        }),
      ),
    }),
  ),
});
export type DaysResult = z.infer<typeof daysSchema>;
