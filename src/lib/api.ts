import { useAuth } from "@clerk/expo";
import Constants from "expo-constants";
import { useCallback } from "react";

import type { ApiErrorBody } from "@/shared/trip";

/**
 * API base URL. `EXPO_PUBLIC_API_URL` wins; otherwise use the dev server's own
 * host (localhost on the simulator, the Mac's LAN IP on a phone), which also
 * serves the API routes.
 */
function apiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL;
  if (configured) return configured.replace(/\/$/, "");
  const host = Constants.expoConfig?.hostUri;
  if (host) return `http://${host}`;
  return "http://localhost:8081";
}

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly body: ApiErrorBody["error"] | null,
    /** Dev-only detail (e.g. the network error) appended to the message to make failures diagnosable. */
    devDetail?: string,
  ) {
    const message = body?.message ?? "Something went wrong. Please check your connection and try again.";
    super(__DEV__ && devDetail ? `${message}\n\n[dev] ${devDetail}` : message);
  }
}

/** Returns a `fetch` for our API that sends the Clerk session token and parses errors. */
export function useApi() {
  const { getToken } = useAuth();

  return useCallback(
    async <T>(path: string, init: { method?: string; body?: unknown; form?: FormData } = {}): Promise<T> => {
      const token = await getToken();
      // `path` is always one of our own routes. Resolving it against the API base and
      // checking the origin means an absolute URL can never receive the session token.
      const base = new URL(apiBaseUrl());
      const url = new URL(path, base);
      const allowedOrigins = new Set([base.origin]);

      let response: Response | null = null;
      let failure = "request blocked: not an API origin";
      if (allowedOrigins.has(url.origin)) {
        try {
          response = await fetch(url.toString(), {
            method: init.method ?? "GET",
            // With `form`, fetch sets the multipart Content-Type (with its boundary) itself.
            headers: {
              Accept: "application/json",
              ...(init.body !== undefined && !init.form ? { "Content-Type": "application/json" } : {}),
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: init.form ?? (init.body !== undefined ? JSON.stringify(init.body) : undefined),
          });
        } catch (error) {
          response = null;
          failure = error instanceof Error ? `${error.name}: ${error.message}` : "fetch failed";
        }
      }
      if (!response) throw new ApiRequestError(0, null, failure);

      const json: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const body = (json as ApiErrorBody | null)?.error ?? null;
        throw new ApiRequestError(response.status, body, `HTTP ${response.status} without an error body`);
      }
      return json as T;
    },
    [getToken],
  );
}
