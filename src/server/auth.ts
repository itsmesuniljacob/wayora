import { createClerkClient, verifyToken } from "@clerk/backend";

import { ApiError } from "@/server/http";
import { getUser, upsertUserRow } from "@/server/repositories/users";

const secretKey = process.env.CLERK_SECRET_KEY;

if (!secretKey) {
  throw new Error("Add CLERK_SECRET_KEY to .env");
}

const clerk = createClerkClient({ secretKey });

// Users whose Neon row was refreshed from Clerk recently (per server process).
const SYNC_TTL_MS = 60 * 60 * 1000;
const lastSynced = new Map<string, number>();

const unauthorized = () => new ApiError(401, "unauthorized", "Please sign in again.");

/**
 * Verifies the Clerk session token (`Authorization: Bearer <token>`) and makes
 * sure the user exists in Neon: inserted when missing, refreshed from Clerk at
 * most once an hour. This is the only user-sync path until the webhook is live.
 */
export async function requireUserId(request: Request): Promise<string> {
  const header = request.headers.get("authorization");
  const token = header?.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) throw unauthorized();

  let userId: string;
  try {
    const payload = await verifyToken(token, { secretKey });
    userId = payload.sub;
  } catch {
    throw unauthorized();
  }

  const syncedAt = lastSynced.get(userId);
  if (syncedAt && Date.now() - syncedAt < SYNC_TTL_MS && (await getUser(userId))) {
    return userId;
  }

  const user = await clerk.users.getUser(userId).catch(() => null);
  if (!user) throw unauthorized();

  const email = user.primaryEmailAddress?.emailAddress ?? user.emailAddresses[0]?.emailAddress;
  if (!email) throw new ApiError(403, "no_email", "Your account needs an email address.");

  const active = await upsertUserRow({
    id: userId,
    email,
    name: [user.firstName, user.lastName].filter(Boolean).join(" ") || null,
    imageUrl: user.imageUrl || null,
    updatedAt: new Date(user.updatedAt),
  });
  if (!active) throw unauthorized();

  lastSynced.set(userId, Date.now());
  return userId;
}
