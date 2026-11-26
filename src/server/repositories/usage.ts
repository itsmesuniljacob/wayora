import { and, asc, eq, gt, sql } from "drizzle-orm";

import { db, type Db, type Tx } from "@/server/db";
import { generations, usageEvents } from "@/server/db/schema";
import { DAILY_GENERATION_LIMIT, type Usage } from "@/shared/trip";

const WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * An in-progress generation started before this is treated as stuck (e.g. the
 * Inngest dev server wasn't running): it no longer blocks new trips, and
 * `expireStaleGenerations` marks it failed.
 */
export const STALE_BEFORE = sql`now() - interval '30 minutes'`;

/**
 * Rolling 24h quota from the internal ledger. Failed generations are stored with
 * `counted = false`, so they don't use quota. The reset time is when the oldest
 * counted event in the window turns 24h old.
 */
export async function getUsage(userId: string, q: Db | Tx = db): Promise<Usage> {
  const counted = await q
    .select({ createdAt: usageEvents.createdAt })
    .from(usageEvents)
    .where(
      and(
        eq(usageEvents.userId, userId),
        eq(usageEvents.counted, true),
        gt(usageEvents.createdAt, sql`now() - interval '24 hours'`),
      ),
    )
    .orderBy(asc(usageEvents.createdAt));

  const [running] = await q
    .select({ id: generations.id })
    .from(generations)
    .where(
      and(
        eq(generations.userId, userId),
        eq(generations.status, "in_progress"),
        gt(generations.startedAt, STALE_BEFORE),
      ),
    )
    .limit(1);

  const used = counted.length;
  const oldest = counted[0]?.createdAt;
  return {
    limit: DAILY_GENERATION_LIMIT,
    used,
    remaining: Math.max(0, DAILY_GENERATION_LIMIT - used),
    resetAt: oldest ? new Date(oldest.getTime() + WINDOW_MS).toISOString() : null,
    inFlight: !!running,
  };
}

/** Failed generations give their quota back. */
export async function uncountGeneration(generationId: string, q: Db | Tx = db) {
  await q.update(usageEvents).set({ counted: false }).where(eq(usageEvents.generationId, generationId));
}
