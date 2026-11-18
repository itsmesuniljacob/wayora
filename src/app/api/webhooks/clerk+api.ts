import { verifyWebhook } from "@clerk/backend/webhooks";

import { inngest } from "@/server/inngest/client";
import { errorMeta } from "@/server/log";
import {
  CLERK_USER_CREATED_EVENT,
  CLERK_USER_DELETED_EVENT,
  CLERK_USER_UPDATED_EVENT,
  type ClerkUserDeletedEventData,
  type ClerkUserEventData,
} from "@/shared/clerk-user-event";

// Returns an error response when enqueueing fails, so Clerk (Svix) retries the
// webhook. Logs only safe error metadata, never the message or event payload.
const sendEvent = async (
  name: string,
  data: ClerkUserEventData | ClerkUserDeletedEventData,
) => {
  try {
    await inngest.send({ name, data });
    return null;
  } catch (error) {
    console.error("Failed to enqueue Clerk event", { event: name, ...errorMeta(error) });
    return Response.json({ error: "Failed to enqueue event" }, { status: 500 });
  }
};

export async function POST(request: Request) {
  let evt;
  try {
    evt = await verifyWebhook(request);
  } catch {
    return Response.json({ error: "Invalid signature" }, { status: 400 });
  }

  if (evt.type === "user.deleted") {
    if (!evt.data.id) {
      return Response.json({ error: "Missing user id" }, { status: 422 });
    }
    const data: ClerkUserDeletedEventData = { id: evt.data.id };
    const failure = await sendEvent(CLERK_USER_DELETED_EVENT, data);
    return failure ?? Response.json({ received: true });
  }

  if (evt.type !== "user.created" && evt.type !== "user.updated") {
    return Response.json({ ignored: evt.type });
  }

  const {
    id,
    email_addresses,
    primary_email_address_id,
    first_name,
    last_name,
    image_url,
    updated_at,
  } = evt.data;
  const email = (
    email_addresses.find((e) => e.id === primary_email_address_id) ??
    email_addresses[0]
  )?.email_address;

  if (!email) {
    return Response.json({ error: "User has no email" }, { status: 422 });
  }

  const data: ClerkUserEventData = {
    id,
    email,
    name: [first_name, last_name].filter(Boolean).join(" ") || null,
    imageUrl: image_url || null,
    updatedAt: updated_at,
  };

  const failure = await sendEvent(
    evt.type === "user.created"
      ? CLERK_USER_CREATED_EVENT
      : CLERK_USER_UPDATED_EVENT,
    data,
  );

  return failure ?? Response.json({ received: true });
}
