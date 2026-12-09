import { NonRetriableError } from "inngest";
import OpenAI from "openai";
import { APIError, ContentFilterFinishReasonError } from "openai/core/error";
import { zodResponseFormat } from "openai/helpers/zod";
import type { z } from "zod";

// Server-only. Reads OPENAI_API_KEY from the environment. Created on first use
// so a missing key fails the generation step, not every Inngest function.
// SDK retries are off: Inngest already retries failed steps with backoff.
let client: OpenAI | undefined;
const getClient = () => (client ??= new OpenAI({ maxRetries: 0 }));

export const MODEL = "gpt-4o";

/** NonRetriableError message for account/config problems a retry can't fix. */
export const AI_UNAVAILABLE = "ai_unavailable";

/**
 * Errors that won't fix themselves on retry: out of credits, bad or missing
 * key, no access to the model, invalid request. Throws a NonRetriableError so
 * the trip fails right away. Rate limits (429 without insufficient_quota),
 * 5xx and network errors are rethrown as-is and retried by Inngest.
 */
function classifyError(error: unknown): never {
  if (error instanceof ContentFilterFinishReasonError) {
    throw new NonRetriableError("The model declined to plan this trip");
  }
  if (error instanceof APIError) {
    const outOfCredits =
      error.status === 429 && (error.type === "insufficient_quota" || error.code === "insufficient_quota");
    const permanent = error.status === 400 || error.status === 401 || error.status === 403 || error.status === 404;
    if (outOfCredits || permanent) {
      // Logs only the status and code, never the prompt.
      console.error("OpenAI request failed permanently", { status: error.status, code: error.code ?? error.type });
      throw new NonRetriableError(AI_UNAVAILABLE);
    }
  }
  if (error instanceof Error && error.message.startsWith("Missing credentials")) {
    throw new NonRetriableError(AI_UNAVAILABLE);
  }
  throw error;
}

export type TokenUsage = { input: number; output: number };

/**
 * A streamed plain-text chat completion for a short, interactive request (the
 * Assistant). Resolves once OpenAI accepts the request, so account and request
 * errors throw here, before anything is streamed. Iterate `stream` for chunks.
 *
 * `timeoutMs` is one deadline for the whole reply: the SDK's own timeout ends
 * when the stream is returned, so a stalled stream would otherwise hang. When it
 * expires the request is aborted and iterating `stream` throws. The caller must
 * call `release()` when it's done (success, failure or cancellation) to clear
 * the timer, and may call `abort()` to stop early. `signal` (the incoming
 * request's) also aborts the OpenAI request; one that's already aborted stops it
 * before it starts. Errors are thrown as-is for the caller to map; there are no
 * retries because the user is waiting.
 * `store: false` keeps the conversation out of OpenAI's stored completions.
 */
export async function streamChatText(options: {
  system: string;
  messages: { role: "user" | "assistant"; content: string }[];
  maxTokens: number;
  timeoutMs: number;
  signal?: AbortSignal;
}) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, options.timeoutMs);
  const release = () => {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", abort);
  };
  if (options.signal?.aborted) abort();
  else options.signal?.addEventListener("abort", abort, { once: true });

  try {
    const stream = await getClient().chat.completions.create(
      {
        model: MODEL,
        store: false,
        stream: true,
        max_completion_tokens: options.maxTokens,
        messages: [{ role: "system", content: options.system }, ...options.messages],
      },
      { signal: controller.signal },
    );
    return { stream, abort, release };
  } catch (error) {
    release();
    throw error;
  }
}

/**
 * One structured-output call (JSON schema, strict). The response is parsed with
 * Zod. Malformed or truncated output throws a normal error so the Inngest step
 * retries; a refusal is final.
 */
export async function generateStructured<T extends z.ZodType>(options: {
  schema: T;
  /** Schema name sent to the API, e.g. "trip_overview". */
  name: string;
  system: string;
  prompt: string;
  maxTokens?: number;
}): Promise<{ data: z.infer<T>; usage: TokenUsage }> {
  let completion;
  try {
    // Inside the try: a missing API key throws while the client is created.
    completion = await getClient().chat.completions.parse({
      model: MODEL,
      max_completion_tokens: options.maxTokens ?? 16000,
      response_format: zodResponseFormat(options.schema, options.name),
      messages: [
        { role: "system", content: options.system },
        { role: "user", content: options.prompt },
      ],
    });
  } catch (error) {
    classifyError(error);
  }

  const choice = completion.choices[0];
  if (choice?.message.refusal) {
    throw new NonRetriableError("The model declined to plan this trip");
  }
  if (choice?.finish_reason === "length") {
    throw new Error("Model output was truncated");
  }
  if (choice?.message.parsed == null) {
    throw new Error("Model output did not match the schema");
  }

  return {
    data: options.schema.parse(choice.message.parsed),
    usage: {
      input: completion.usage?.prompt_tokens ?? 0,
      output: completion.usage?.completion_tokens ?? 0,
    },
  };
}
