import { eq, lte, sql } from "drizzle-orm";

import { db, type Tx } from "@/server/db";
import { deletedUsers, users } from "@/server/db/schema";

/**
 * Transaction-scoped lock keyed by Clerk user ID. Upserts and deletes for the
 * same user take it first, so they run one after another and each sees the
 * other's committed result.
 */
export const lockUser = (tx: Tx, id: string) =>
  tx.execute(sql`select pg_advisory_xact_lock(hashtext(${id}))`);

type UserFields = {
  id: string;
  email: string;
  name: string | null;
  imageUrl: string | null;
  /** Clerk's `updated_at`; older data never overwrites newer data. */
  updatedAt: Date;
};

/**
 * Upsert that ignores stale data: an existing row is only overwritten when the
 * Clerk `updated_at` is at least as new as the stored one. If the user has a
 * deletion tombstone, the row is removed again in the same transaction, so a
 * late event can never recreate a deleted user.
 *
 * @returns false when the user is tombstoned (deleted).
 */
export async function upsertUserRow(user: UserFields): Promise<boolean> {
  return db.transaction(async (tx) => {
    await lockUser(tx, user.id);

    const [tombstone] = await tx
      .select({ id: deletedUsers.id })
      .from(deletedUsers)
      .where(eq(deletedUsers.id, user.id));
    if (tombstone) {
      await tx.delete(users).where(eq(users.id, user.id));
      return false;
    }

    const { id, ...fields } = user;
    await tx
      .insert(users)
      .values(user)
      .onConflictDoUpdate({ target: users.id, set: fields, setWhere: lte(users.updatedAt, user.updatedAt) });
    return true;
  });
}

export async function getUser(id: string) {
  const [row] = await db.select().from(users).where(eq(users.id, id));
  return row ?? null;
}
