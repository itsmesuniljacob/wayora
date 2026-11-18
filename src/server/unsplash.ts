import { z } from "zod";

import { errorMeta } from "@/server/log";
import type { Photo } from "@/shared/trip";

// Server-only. Destination photos come from Unsplash search. Images are
// hotlinked (never uploaded anywhere); the app optimizes them through the
// ImageKit web proxy, falling back to Unsplash's own CDN.

const API = "https://api.unsplash.com";
const MAX_PER_PAGE = 30;
const UTM = "utm_source=wayora&utm_medium=referral";

const searchSchema = z.object({
  results: z.array(
    z.object({
      urls: z.object({ raw: z.url() }),
      blur_hash: z.string().nullable().optional(),
      alt_description: z.string().nullable().optional(),
      user: z.object({ name: z.string(), links: z.object({ html: z.url() }) }),
      links: z.object({ html: z.url(), download_location: z.url() }),
    }),
  ),
});

const withUtm = (url: string) => `${url}${url.includes("?") ? "&" : "?"}${UTM}`;

function headers(accessKey: string) {
  return { Authorization: `Client-ID ${accessKey}`, "Accept-Version": "v1" };
}

/**
 * Landscape photos of the destination, most relevant first. Uses one API
 * request. Returns [] when Unsplash isn't configured or the request fails, so
 * a missing photo never fails a trip.
 */
export async function searchDestinationPhotos(
  query: string,
  count: number,
): Promise<{ photos: Photo[]; downloadLocations: string[] }> {
  const accessKey = process.env.UNSPLASH_ACCESS_KEY;
  if (!accessKey) return { photos: [], downloadLocations: [] };

  const params = new URLSearchParams({
    query,
    orientation: "landscape",
    content_filter: "high",
    per_page: String(Math.min(MAX_PER_PAGE, Math.max(1, count))),
  });

  try {
    const response = await fetch(`${API}/search/photos?${params}`, {
      headers: headers(accessKey),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      console.error("Unsplash search failed", { status: response.status });
      return { photos: [], downloadLocations: [] };
    }
    const { results } = searchSchema.parse(await response.json());
    return {
      photos: results.map((r) => ({
        url: r.urls.raw,
        blurHash: r.blur_hash ?? null,
        alt: r.alt_description ?? null,
        photographer: r.user.name,
        photographerUrl: withUtm(r.user.links.html),
        photoUrl: withUtm(r.links.html),
      })),
      downloadLocations: results.map((r) => r.links.download_location),
    };
  } catch (error) {
    console.error("Unsplash search failed", errorMeta(error));
    return { photos: [], downloadLocations: [] };
  }
}

/**
 * Unsplash asks apps to hit `download_location` when a photo is chosen for use.
 * Best effort; failures are ignored.
 */
export async function trackPhotoUse(downloadLocation: string): Promise<void> {
  const accessKey = process.env.UNSPLASH_ACCESS_KEY;
  if (!accessKey) return;
  await fetch(downloadLocation, { headers: headers(accessKey), signal: AbortSignal.timeout(5_000) }).catch(
    () => undefined,
  );
}
