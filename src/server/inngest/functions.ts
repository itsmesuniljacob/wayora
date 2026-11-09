import {
  CLERK_USER_CREATED_EVENT,
  CLERK_USER_DELETED_EVENT,
  CLERK_USER_UPDATED_EVENT,
  clerkUserDeletedEventSchema,
  clerkUserEventSchema,
} from "@/shared/clerk-user-event";
import { eq, inArray, lte, sql } from "drizzle-orm";

import { db } from "@/server/db";
import { deletedUsers, users } from "@/server/db/schema";

import { inngest } from "./client";

// Transaction-scoped lock keyed by Clerk user ID. Upserts and deletes for the
// same user take it first, so they run one after another and each sees the
// other's committed result.
const lockUser = (id: string) =>
  db.execute(sql`select pg_advisory_xact_lock(hashtext(${id}))`);

// Upsert that ignores stale events: an existing row is only overwritten when
// the event's Clerk `updated_at` is at least as new as the stored one. If the
// user has a deletion tombstone, the row is removed again in the same
// transaction, so a late event can never recreate a deleted user.
const upsertUser = async (eventData: unknown) => {
  const user = clerkUserEventSchema.parse(eventData);
  const updatedAt = new Date(user.updatedAt);

  await db.batch([
    lockUser(user.id),
    db
      .insert(users)
      .values({
        id: user.id,
        email: user.email,
        name: user.name,
        imageUrl: user.imageUrl,
        updatedAt,
      })
      .onConflictDoUpdate({
        target: users.id,
        set: {
          email: user.email,
          name: user.name,
          imageUrl: user.imageUrl,
          updatedAt,
        },
        setWhere: lte(users.updatedAt, updatedAt),
      }),
    db
      .delete(users)
      .where(
        inArray(
          users.id,
          db
            .select({ id: deletedUsers.id })
            .from(deletedUsers)
            .where(eq(deletedUsers.id, user.id)),
        ),
      ),
  ]);

  return { userId: user.id };
};

export const syncUser = inngest.createFunction(
  {
    id: "sync-clerk-user",
    triggers: [
      { event: CLERK_USER_CREATED_EVENT },
      { event: CLERK_USER_UPDATED_EVENT },
    ],
  },
  async ({ event, step }) => step.run("upsert-user", () => upsertUser(event.data)),
);

export const deleteUser = inngest.createFunction(
  { id: "delete-clerk-user", triggers: [{ event: CLERK_USER_DELETED_EVENT }] },
  async ({ event, step }) => {
    const { id } = clerkUserDeletedEventSchema.parse(event.data);

    // Idempotent: the tombstone insert ignores repeats and deleting a missing
    // row is a no-op. Both writes commit together under the per-user lock.
    await step.run("delete-user", () =>
      db.batch([
        lockUser(id),
        db.insert(deletedUsers).values({ id }).onConflictDoNothing(),
        db.delete(users).where(eq(users.id, id)),
      ]),
    );

    return { userId: id };
  },
);

export const functions = [syncUser, deleteUser];
