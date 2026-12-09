import { useAuth } from "@clerk/expo";
import * as Sentry from "@sentry/react-native";
import Constants from "expo-constants";
import { fetch as streamingFetch } from "expo/fetch";
import { useCallback } from "react";

import type { ApiErrorBody } from "@/shared/trip";

/**
 * API base URL. `EXPO_PUBLIC_API_URL` wins; otherwise use the dev server's own
 * host (localhost on the simulator, the Mac's LAN IP on a phone), which also
 * serves the API routes.
 */
export function apiBaseUrl(): string {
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

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** IDs are replaced so logs and traces group by route. */
const routeOf = (pathname: string) => pathname.replace(UUID, ":id");

/**
 * One Sentry log for each failed request and each successful write. Successful
 * reads are skipped because screens poll them. Never logs bodies or error messages.
 */
function logRequest(request: { method: string; pathname: string; startedAt: number }, status: number, errorCode?: string) {
  const ok = status >= 200 && status < 300;
  if (ok && request.method === "GET") return;

  const tripId = UUID.exec(request.pathname)?.[0];
  const attributes = {
    method: request.method,
    route: routeOf(request.pathname),
    status,
    duration_ms: Date.now() - request.startedAt,
    ...(tripId ? { trip_id: tripId } : {}),
    ...(errorCode ? { error_code: errorCode } : {}),
  };

  if (ok) Sentry.logger.info("API request succeeded", attributes);
  // Status 0 means no response, usually because the phone is offline.
  else if (status === 0 || status < 500) Sentry.logger.warn("API request failed", attributes);
  else Sentry.logger.error("API request failed", attributes);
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

      const request = { method: init.method ?? "GET", pathname: url.pathname, startedAt: Date.now() };
      let response: Response | null = null;
      let failure = "request blocked: not an API origin";
      let failureCode = "blocked_origin";
      if (allowedOrigins.has(url.origin)) {
        const send = () =>
          fetch(url.toString(), {
            method: request.method,
            // With `form`, fetch sets the multipart Content-Type (with its boundary) itself.
            headers: {
              Accept: "application/json",
              ...(init.body !== undefined && !init.form ? { "Content-Type": "application/json" } : {}),
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: init.form ?? (init.body !== undefined ? JSON.stringify(init.body) : undefined),
          });
        try {
          // Sentry only records a request inside an active span. Screen loads cover
          // reads; writes start from a tap, often after that span has ended.
          response = await (request.method === "GET"
            ? send()
            : Sentry.startSpan({ name: `${request.method} ${routeOf(url.pathname)}`, op: "function" }, async (span) => {
                const result = await send();
                // A span only fails by itself when its callback throws, not on an error status. 2 = error.
                if (!result.ok) {
                  span.setStatus({ code: 2, message: result.status >= 500 ? "internal_error" : "invalid_argument" });
                }
                return result;
              }));
        } catch (error) {
          response = null;
          failure = error instanceof Error ? `${error.name}: ${error.message}` : "fetch failed";
          failureCode = "network_error";
        }
      }
      if (!response) {
        logRequest(request, 0, failureCode);
        throw new ApiRequestError(0, null, failure);
      }

      const json: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const body = (json as ApiErrorBody | null)?.error ?? null;
        logRequest(request, response.status, body?.code);
        throw new ApiRequestError(response.status, body, `HTTP ${response.status} without an error body`);
      }
      logRequest(request, response.status);
      return json as T;
    },
    [getToken],
  );
}

/**
 * Returns a POST for our API routes that stream newline-delimited JSON. Sends
 * the Clerk session token like `useApi` and calls `onLine` with each parsed
 * line as it arrives. Error responses (sent before any streaming) throw
 * ApiRequestError. Uses `expo/fetch`, which can read a response body as a stream.
 */
export function useApiStream() {
  const { getToken } = useAuth();

  return useCallback(
    async (path: string, body: unknown, options: { signal: AbortSignal; onLine: (line: unknown) => void }) => {
      const token = await getToken();
      const base = new URL(apiBaseUrl());
      const url = new URL(path, base);
      const request = { method: "POST", pathname: url.pathname, startedAt: Date.now() };
      if (url.origin !== base.origin) {
        logRequest(request, 0, "blocked_origin");
        throw new ApiRequestError(0, null, "request blocked: not an API origin");
      }

      let response;
      try {
        response = await streamingFetch(url.toString(), {
          method: "POST",
          headers: {
            Accept: "application/x-ndjson",
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(body),
          signal: options.signal,
        });
      } catch (error) {
        if (options.signal.aborted) throw error;
        logRequest(request, 0, "network_error");
        throw new ApiRequestError(0, null, error instanceof Error ? `${error.name}: ${error.message}` : "fetch failed");
      }

      if (!response.ok) {
        const json: unknown = await response.json().catch(() => null);
        const errorBody = (json as ApiErrorBody | null)?.error ?? null;
        logRequest(request, response.status, errorBody?.code);
        throw new ApiRequestError(response.status, errorBody, `HTTP ${response.status} without an error body`);
      }
      if (!response.body) {
        logRequest(request, response.status, "no_body");
        throw new ApiRequestError(0, null, "response has no body");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffered = "";
      const emit = (line: string) => {
        if (line.trim()) options.onLine(JSON.parse(line));
      };
      let finished = false;
      try {
        for (;;) {
          let chunk;
          try {
            chunk = await reader.read();
          } catch (error) {
            if (options.signal.aborted) throw error;
            // The connection dropped mid-reply.
            logRequest(request, 0, "stream_interrupted");
            throw new ApiRequestError(0, null, error instanceof Error ? `${error.name}: ${error.message}` : "stream failed");
          }
          if (chunk.done) break;
          buffered += decoder.decode(chunk.value, { stream: true });
          const lines = buffered.split("\n");
          buffered = lines.pop() ?? "";
          // Errors thrown by `onLine` propagate to the caller as they are.
          lines.forEach(emit);
        }
        emit(buffered + decoder.decode());
        finished = true;
      } finally {
        // Stopping early closes the connection, which also stops the reply on the server.
        if (!finished) reader.cancel().catch(() => undefined);
      }
      logRequest(request, response.status);
    },
    [getToken],
  );
}
