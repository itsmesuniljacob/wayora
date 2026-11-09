import { z } from "zod";

export const CLERK_USER_CREATED_EVENT = "clerk/user.created";
export const CLERK_USER_UPDATED_EVENT = "clerk/user.updated";
export const CLERK_USER_DELETED_EVENT = "clerk/user.deleted";

export const clerkUserEventSchema = z.object({
  id: z.string().min(1),
  email: z.string().email(),
  name: z.string().nullable(),
  imageUrl: z.string().nullable(),
  // Clerk's `updated_at` (epoch ms), used to ignore stale events.
  updatedAt: z.number().int().optional(),
});

export type ClerkUserEventData = z.infer<typeof clerkUserEventSchema>;

export const clerkUserDeletedEventSchema = z.object({
  id: z.string().min(1),
});

export type ClerkUserDeletedEventData = z.infer<
  typeof clerkUserDeletedEventSchema
>;
