import {
  CLERK_USER_CREATED_EVENT,
  CLERK_USER_DELETED_EVENT,
  CLERK_USER_UPDATED_EVENT,
  clerkUserDeletedEventSchema,
  clerkUserEventSchema,
} from "@/shared/clerk-user-event";
import { eq, lte } from "drizzle-orm";

import { db } from "@/server/db";
import { users } from "@/server/db/schema";

import { inngest } from "./client";

// Upsert that ignores stale events: an existing row is only overwritten when
// the event's Clerk `updated_at` is at least as new as the stored one.
const upsertUser = async (eventData: unknown) => {
  const user = clerkUserEventSchema.parse(eventData);
  const updatedAt = user.updatedAt ? new Date(user.updatedAt) : new Date();

  await db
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
    });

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

    // Idempotent: deleting a missing row is a no-op.
    await step.run("delete-user", () =>
      db.delete(users).where(eq(users.id, id)),
    );

    return { userId: id };
  },
);

export const functions = [syncUser, deleteUser];
