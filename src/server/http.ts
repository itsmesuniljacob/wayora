import { z } from "zod";

import { errorMeta } from "@/server/log";
import { captureServerError } from "@/server/sentry";
import type { ApiErrorBody } from "@/shared/trip";

/** Thrown from route handlers; `withApi` turns it into the standard error body. */
export class ApiError extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409 | 422 | 429 | 500 | 503,
    readonly code: string,
    message: string,
    readonly details: Omit<ApiErrorBody["error"], "code" | "message"> = {},
  ) {
    super(message);
  }
}

export const notFound = () => new ApiError(404, "not_found", "We couldn't find that.");

/** Maps Zod issues to `{ "field.path": "first message" }`. */
function fieldErrors(error: z.ZodError): Record<string, string> {
  const fields = new Map<string, string>();
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    if (!fields.has(key)) fields.set(key, issue.message);
  }
  return Object.fromEntries(fields);
}

export async function parseJson<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new ApiError(400, "invalid_json", "The request body must be JSON.");
  }
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new ApiError(422, "validation_failed", "Some fields need attention.", {
      fields: fieldErrors(result.error),
    });
  }
  return result.data;
}

type Handler<Ctx> = (request: Request, ctx: Ctx) => Promise<Response>;

/** Wraps a route handler with the standard error shape. Never logs request bodies. */
export function withApi<Ctx>(handler: Handler<Ctx>): Handler<Ctx> {
  return async (request, ctx) => {
    try {
      return await handler(request, ctx);
    } catch (error) {
      if (error instanceof ApiError) {
        const body: ApiErrorBody = { error: { code: error.code, message: error.message, ...error.details } };
        return Response.json(body, { status: error.status });
      }
      console.error("Unhandled API error", { path: new URL(request.url).pathname, ...errorMeta(error) });
      // Method only: paths contain trip ids, and the stack already names the route.
      captureServerError(error, { source: "api", method: request.method });
      const body: ApiErrorBody = { error: { code: "internal", message: "Something went wrong. Please try again." } };
      return Response.json(body, { status: 500 });
    }
  };
}
