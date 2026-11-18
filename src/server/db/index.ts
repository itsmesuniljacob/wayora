import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";

import * as schema from "./schema";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("Add DATABASE_URL to .env");
}

// WebSocket Pool driver (not neon-http) so interactive transactions work.
// Locally the API runs in one long-lived Node process, so a module-level pool
// is fine. Revisit (per-request pool) when deploying to a serverless host.
export const db = drizzle({ client: new Pool({ connectionString: databaseUrl }), schema });

export type Db = typeof db;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
