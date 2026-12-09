import { streamReplyToConversation } from "@/server/assistant";
import { requireUserId } from "@/server/auth";
import { parseJson, withApi } from "@/server/http";
import { assistantRequestSchema } from "@/shared/assistant";

/**
 * Streams a reply to an Assistant conversation as newline-delimited JSON events
 * (`assistantStreamEventSchema`). The app sends the recent messages; nothing is
 * stored. A single short completion (capped tokens, 30s timeout), so it runs in
 * the route rather than as an Inngest job.
 */
export const POST = withApi(async (request) => {
  const userId = await requireUserId(request);
  const { messages } = await parseJson(request, assistantRequestSchema);
  const stream = await streamReplyToConversation(userId, messages, request.signal);
  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
});
