import { NonRetriableError } from "inngest";
import OpenAI from "openai";
import { APIError, ContentFilterFinishReasonError } from "openai/core/error";
import { zodResponseFormat } from "openai/helpers/zod";
import type { z } from "zod";

import { Sentry } from "@/server/sentry";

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

/** How a streamed reply ended. Anything but "ok" and "cancelled" marks the span failed. */
export type ChatOutcome =
  | "ok"
  | "cancelled"
  | "timeout"
  | "api_error"
  | "length"
  | "content_filter"
  | "incomplete"
  | "too_long"
  | "invalid_reply";

/**
 * Assistant text goes to Sentry only in local development, to debug answers (the
 * exception to the privacy rule in AGENTS.md). Anything but an explicit
 * "development" keeps it off.
 */
const RECORD_CHAT_TEXT = process.env.NODE_ENV === "development";

type ChatTurn = { role: "system" | "user" | "assistant"; content: string };

/** Sentry's message format. */
const toSentryMessages = (turns: ChatTurn[]) =>
  JSON.stringify(turns.map(({ role, content }) => ({ role, parts: [{ type: "text", content }] })));

/**
 * A Sentry `gen_ai.chat` span for one streamed request, written by hand so we
 * control what is recorded: model, token counts, timing and how it ended, plus
 * the prompt, messages and reply only when `RECORD_CHAT_TEXT` is on.
 */
function startChatSpan(options: {
  agent: string;
  maxTokens: number;
  system: string;
  messages: ChatTurn[];
}) {
  const startedAt = Date.now();
  const span = Sentry.startInactiveSpan({
    op: "gen_ai.chat",
    name: `chat ${MODEL}`,
    forceTransaction: true,
    attributes: {
      "gen_ai.operation.name": "chat",
      "gen_ai.provider.name": "openai",
      "gen_ai.agent.name": options.agent,
      "gen_ai.request.model": MODEL,
      "gen_ai.request.max_tokens": options.maxTokens,
      "gen_ai.response.streaming": true,
      ...(RECORD_CHAT_TEXT
        ? {
            "gen_ai.system_instructions": options.system,
            "gen_ai.input.messages": toSentryMessages(options.messages),
          }
        : {}),
    },
  });
  let reply = "";
  let sawText = false;
  let ended = false;

  return {
    record(chunk: OpenAI.Chat.Completions.ChatCompletionChunk) {
      const choice = chunk.choices[0];
      if (RECORD_CHAT_TEXT) reply += choice?.delta.content ?? "";
      if (!sawText && choice?.delta.content) {
        sawText = true;
        span.setAttribute("gen_ai.response.time_to_first_chunk", (Date.now() - startedAt) / 1000);
      }
      span.setAttribute("gen_ai.response.model", chunk.model);
      span.setAttribute("gen_ai.response.id", chunk.id);
      if (choice?.finish_reason) {
        span.setAttribute("gen_ai.response.finish_reasons", JSON.stringify([choice.finish_reason]));
      }
      // Sent in the last chunk (`include_usage`); missing if the stream is cut short.
      if (chunk.usage) {
        span.setAttributes({
          "gen_ai.usage.input_tokens": chunk.usage.prompt_tokens,
          "gen_ai.usage.output_tokens": chunk.usage.completion_tokens,
          "gen_ai.usage.cache_read.input_tokens": chunk.usage.prompt_tokens_details?.cached_tokens ?? 0,
        });
      }
    },
    /** Only the first call counts. */
    end(outcome: ChatOutcome) {
      if (ended) return;
      ended = true;
      span.setAttribute("app.chat.outcome", outcome);
      // Whatever arrived, so a cut-off or cancelled reply can be read too.
      if (reply) {
        span.setAttribute("gen_ai.output.messages", toSentryMessages([{ role: "assistant", content: reply }]));
      }
      if (outcome !== "ok" && outcome !== "cancelled") {
        span.setAttribute("error.type", outcome);
        span.setStatus({ code: 2, message: "internal_error" });
      }
      span.end();
    },
  };
}

/**
 * A streamed plain-text chat completion for a short, interactive request (the
 * Assistant). Resolves once OpenAI accepts the request, so account and request
 * errors throw here, before anything is streamed. Iterate `stream` for chunks.
 *
 * `timeoutMs` is one deadline for the whole reply: the SDK's own timeout ends
 * when the stream is returned, so a stalled stream would otherwise hang. When it
 * expires the request is aborted and `stream` ends without a finish reason (or
 * throws), so check the finish reason before trusting a reply. The caller must
 * call `finish(outcome)` when it's done (success, failure or cancellation) to
 * clear the timer and end the Sentry span, and may call `abort()` to stop early.
 * `signal` (the incoming request's) also aborts the OpenAI request; one that's
 * already aborted stops it before it starts. Errors are thrown as-is for the
 * caller to map; there are no retries because the user is waiting.
 * `store: false` keeps the conversation out of OpenAI's stored completions.
 */
export async function streamChatText(options: {
  /** Names the feature in Sentry, e.g. "Travel Assistant". */
  agent: string;
  system: string;
  messages: { role: "user" | "assistant"; content: string }[];
  maxTokens: number;
  timeoutMs: number;
  signal?: AbortSignal;
}) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    abort();
  }, options.timeoutMs);
  const span = startChatSpan(options);
  const finish = (outcome: ChatOutcome) => {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", abort);
    // An abort by the deadline surfaces as a generic error; name it for what it was.
    span.end(timedOut && outcome !== "ok" ? "timeout" : outcome);
  };
  if (options.signal?.aborted) abort();
  else options.signal?.addEventListener("abort", abort, { once: true });

  try {
    const response = await getClient().chat.completions.create(
      {
        model: MODEL,
        store: false,
        stream: true,
        stream_options: { include_usage: true },
        max_completion_tokens: options.maxTokens,
        messages: [{ role: "system", content: options.system }, ...options.messages],
      },
      { signal: controller.signal },
    );
    const stream = (async function* () {
      for await (const chunk of response) {
        span.record(chunk);
        yield chunk;
      }
    })();
    return { stream, abort, finish };
  } catch (error) {
    finish(options.signal?.aborted ? "cancelled" : "api_error");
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
