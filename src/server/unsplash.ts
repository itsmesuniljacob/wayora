import { z } from "zod";

import { errorMeta } from "@/server/log";
import type { Photo } from "@/shared/trip";

// Server-only. Destination photos come from Unsplash search. Images are
// hotlinked (never uploaded anywhere); the app optimizes them through the
// ImageKit web proxy, falling back to Unsplash's own CDN.

const API = "https://api.unsplash.com";
const API_ORIGIN = new URL(API).origin;
/** The only hosts a request carrying the Unsplash access key may go to. */
const ALLOWED_HOSTS = new Set([new URL(API).host]);
const MAX_PER_PAGE = 30;
const UTM = "utm_source=wayora&utm_medium=referral";

/** The access key is only ever sent to Unsplash's API host, never to a URL taken from a response. */
function isUnsplashApiUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.origin === API_ORIGIN;
  } catch {
    return false;
  }
}

const searchSchema = z.object({
  results: z.array(
    z.object({
      urls: z.object({ raw: z.url() }),
      blur_hash: z.string().nullable().optional(),
      alt_description: z.string().nullable().optional(),
      user: z.object({ name: z.string(), links: z.object({ html: z.url() }) }),
      links: z.object({ html: z.url(), download_location: z.url().refine(isUnsplashApiUrl) }),
    }),
  ),
});

const withUtm = (url: string) => `${url}${url.includes("?") ? "&" : "?"}${UTM}`;

function headers(accessKey: string) {
  return { Authorization: `Client-ID ${accessKey}`, "Accept-Version": "v1" };
}

/** `fetch` for Unsplash's API: refuses any other host, so the key can't be sent elsewhere. */
async function unsplashFetch(url: URL, accessKey: string, timeoutMs: number): Promise<Response> {
  if (url.protocol === "https:" && ALLOWED_HOSTS.has(url.host)) {
    return fetch(url, { headers: headers(accessKey), signal: AbortSignal.timeout(timeoutMs) });
  }
  throw new Error("Blocked a request to a non-Unsplash host");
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

  // Fixed host and path; the destination text only ever becomes a query-string value.
  const searchUrl = new URL("/search/photos", API_ORIGIN);
  searchUrl.search = new URLSearchParams({
    query,
    orientation: "landscape",
    content_filter: "high",
    per_page: String(Math.min(MAX_PER_PAGE, Math.max(1, count))),
  }).toString();

  try {
    const response = await unsplashFetch(searchUrl, accessKey, 10_000);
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
  if (!accessKey || !isUnsplashApiUrl(downloadLocation)) return;
  await unsplashFetch(new URL(downloadLocation), accessKey, 5_000).catch(() => undefined);
}
