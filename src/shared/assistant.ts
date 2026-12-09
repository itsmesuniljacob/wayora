import { z } from "zod";

/** Longest message a user can send. */
export const ASSISTANT_MESSAGE_MAX = 1000;
/** Longest reply we accept from the model (it's asked to stay well under this). */
export const ASSISTANT_REPLY_MAX = 4000;
/** How many recent messages the app sends as context; history isn't stored on the server. */
export const ASSISTANT_CONTEXT_MESSAGES = 20;
/** Messages a user can send in a rolling 24 hours. */
export const ASSISTANT_DAILY_LIMIT = 50;

export const assistantMessageSchema = z.discriminatedUnion("role", [
  z.object({
    role: z.literal("user"),
    content: z.string().trim().min(1, "Type a message").max(ASSISTANT_MESSAGE_MAX, "That message is too long"),
  }),
  z.object({
    role: z.literal("assistant"),
    content: z.string().trim().min(1).max(ASSISTANT_REPLY_MAX),
  }),
]);

export type AssistantMessage = z.infer<typeof assistantMessageSchema>;

export const assistantRequestSchema = z.object({
  messages: z
    .array(assistantMessageSchema)
    .min(1)
    .max(ASSISTANT_CONTEXT_MESSAGES)
    .refine((messages) => messages.at(-1)?.role === "user", "The last message must be from the user"),
});

export type AssistantRequest = z.infer<typeof assistantRequestSchema>;

/** Validates the model's reply before it's returned to the app. */
export const assistantReplySchema = z.string().trim().min(1).max(ASSISTANT_REPLY_MAX);

/**
 * `POST /api/assistant` streams newline-delimited JSON, one event per line:
 * text deltas, then `done` or `error`. Errors before the stream starts (auth,
 * validation, limits) use the standard JSON error response instead.
 */
export const assistantStreamEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("delta"), text: z.string() }),
  z.object({ type: z.literal("done") }),
  z.object({ type: z.literal("error"), code: z.string(), message: z.string() }),
]);

export type AssistantStreamEvent = z.infer<typeof assistantStreamEventSchema>;
