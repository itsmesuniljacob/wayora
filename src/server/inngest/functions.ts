import {
  CLERK_USER_CREATED_EVENT,
  CLERK_USER_DELETED_EVENT,
  CLERK_USER_UPDATED_EVENT,
  clerkUserDeletedEventSchema,
  clerkUserEventSchema,
} from "@/shared/clerk-user-event";
import { eq } from "drizzle-orm";

import { db } from "@/server/db";
import { deletedUsers, users } from "@/server/db/schema";
import { lockUser, upsertUserRow } from "@/server/repositories/users";

import { inngest } from "./client";
import { generateTrip } from "./generate-trip";

const upsertUser = async (eventData: unknown) => {
  const user = clerkUserEventSchema.parse(eventData);
  await upsertUserRow({ ...user, updatedAt: new Date(user.updatedAt) });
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
      db.transaction(async (tx) => {
        await lockUser(tx, id);
        await tx.insert(deletedUsers).values({ id }).onConflictDoNothing();
        await tx.delete(users).where(eq(users.id, id));
      }),
    );

    return { userId: id };
  },
);

export const functions = [syncUser, deleteUser, generateTrip];
