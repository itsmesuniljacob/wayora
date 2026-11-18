/**
 * Safe metadata for logging a caught error. Never includes `message` or
 * `stack`: database errors embed the SQL and its parameters (trip notes,
 * destinations), and other libraries can echo request data. Logs get the error
 * class, a short code (e.g. a Postgres SQLSTATE) and an HTTP status when present.
 */
export function errorMeta(error: unknown): { name: string; code?: string; status?: number } {
  if (!(error instanceof Error)) return { name: typeof error };

  // Drizzle wraps driver errors (Neon's carries the SQLSTATE in `code`) in `cause`.
  const source: unknown = "code" in error ? error : error.cause;
  const code = pick(source, "code");
  const status = pick(error, "status") ?? pick(source, "status");

  return {
    name: error.constructor.name || error.name,
    ...(typeof code === "string" && /^[\w.-]{1,40}$/.test(code) ? { code } : {}),
    ...(typeof status === "number" ? { status } : {}),
  };
}

function pick(value: unknown, key: "code" | "status"): unknown {
  return typeof value === "object" && value !== null && key in value
    ? (value as Record<typeof key, unknown>)[key]
    : undefined;
}
