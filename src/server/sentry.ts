import * as Sentry from "@sentry/node";

import { errorMeta } from "@/server/log";

// Server-only Sentry for API routes. Privacy by construction: every default
// integration is off, so nothing is collected automatically (no request bodies,
// headers, console breadcrumbs or AI prompts). Only what server code passes in
// is sent (Assistant chat text only in local development, see `llm.ts`). The
// DSN is the app's: a DSN only allows sending events.
if (!Sentry.getClient()) {
  Sentry.init({
    dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
    defaultIntegrations: false,
    registerEsmLoaderHooks: false,
    sendDefaultPii: false,
    // Otherwise the machine's hostname is attached to every event.
    serverName: "wayora-api",
    tracesSampleRate: process.env.NODE_ENV === "production" ? 0.2 : 1.0,
    initialScope: { tags: { runtime: "server" } },
  });
}

export { Sentry };

/**
 * Reports an error without its message: database and library errors can embed
 * request data (trip notes, destinations) in it. Sentry gets the error class,
 * code, status and stack frames.
 */
export function captureServerError(error: unknown, context: Record<string, string> = {}) {
  const meta = errorMeta(error);
  const safe = new Error([meta.name, meta.code, meta.status].filter(Boolean).join(" "));
  safe.name = meta.name;

  // Keep only what follows the original message, so none of it can slip in.
  const stack = error instanceof Error ? error.stack : undefined;
  const messageAt = error instanceof Error && stack ? stack.indexOf(error.message) : -1;
  const frames =
    error instanceof Error && stack && messageAt >= 0
      ? stack
          .slice(messageAt + error.message.length)
          .split("\n")
          .filter((line) => /^\s+at /.test(line))
      : [];
  safe.stack = [`${safe.name}: ${safe.message}`, ...frames].join("\n");

  Sentry.captureException(safe, { tags: context });
}
