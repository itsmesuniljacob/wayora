import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";

import * as schema from "./schema";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("Add DATABASE_URL to .env");
}

export const db = drizzle({ client: neon(databaseUrl), schema });
