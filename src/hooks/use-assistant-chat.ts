import { useEffect, useRef, useState } from "react";

import { ApiRequestError, useApiStream } from "@/lib/api";
import {
  ASSISTANT_CONTEXT_MESSAGES,
  assistantStreamEventSchema,
  type AssistantMessage,
} from "@/shared/assistant";

export type ChatMessage = AssistantMessage & { id: string };

export type ChatError = { message: string; offline: boolean; canRetry: boolean };

let nextId = 0;
const newId = () => `m${++nextId}`;

const GENERIC_ERROR = "Something went wrong. Please try again.";

/** An `error` event from the stream, after the reply had started. */
class StreamError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

function toChatError(error: unknown): ChatError {
  if (error instanceof StreamError) {
    return { message: error.message, offline: false, canRetry: error.code !== "ai_declined" };
  }
  if (error instanceof ApiRequestError) {
    if (error.status === 0) {
      return { message: "You're offline. Check your connection and try again.", offline: true, canRetry: true };
    }
    // Over the daily limit or declined: retrying the same message won't help.
    const final = error.status === 429 || error.status === 422;
    return { message: error.message, offline: false, canRetry: !final };
  }
  return { message: GENERIC_ERROR, offline: false, canRetry: true };
}

/**
 * The Assistant conversation for this session. Nothing is stored: the app sends
 * the most recent messages as context, and the reply streams in chunk by chunk.
 */
export function useAssistantChat() {
  const stream = useApiStream();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  // The reply being streamed; null when idle.
  const [streaming, setStreaming] = useState<{ text: string } | null>(null);
  const [error, setError] = useState<ChatError | null>(null);
  const inFlight = useRef<AbortController | null>(null);

  // Stop the request if the screen goes away mid-reply.
  useEffect(() => () => inFlight.current?.abort(), []);

  const request = async (history: ChatMessage[]) => {
    const abort = new AbortController();
    inFlight.current = abort;
    setError(null);
    setStreaming({ text: "" });

    let reply = "";
    let finished = false;
    try {
      await stream(
        "/api/assistant",
        { messages: history.slice(-ASSISTANT_CONTEXT_MESSAGES).map(({ role, content }) => ({ role, content })) },
        {
          signal: abort.signal,
          onLine: (line) => {
            const event = assistantStreamEventSchema.parse(line);
            if (event.type === "delta") {
              reply += event.text;
              setStreaming({ text: reply });
            } else if (event.type === "done") {
              finished = true;
            } else {
              throw new StreamError(event.code, event.message);
            }
          },
        },
      );
      if (abort.signal.aborted) return;
      if (!finished) throw new StreamError("incomplete", GENERIC_ERROR);
      setMessages((current) => [...current, { id: newId(), role: "assistant", content: reply.trim() }]);
    } catch (err) {
      // Cleared or left the screen: nothing to show.
      if (abort.signal.aborted) return;
      // The partial reply is dropped; "Try again" asks for a fresh one.
      setError(toChatError(err));
    } finally {
      if (inFlight.current === abort) {
        inFlight.current = null;
        setStreaming(null);
      }
    }
  };

  const send = (text: string) => {
    const content = text.trim();
    if (!content || inFlight.current) return;
    const history: ChatMessage[] = [...messages, { id: newId(), role: "user", content }];
    setMessages(history);
    void request(history);
  };

  /** Re-sends the conversation after a failed reply (the last message is the user's). */
  const retry = () => {
    if (inFlight.current || messages.at(-1)?.role !== "user") return;
    void request(messages);
  };

  const clear = () => {
    inFlight.current?.abort();
    inFlight.current = null;
    setStreaming(null);
    setMessages([]);
    setError(null);
  };

  return {
    messages,
    /** Text of the reply streaming in, or null when no reply is in progress. */
    streamingText: streaming?.text ?? null,
    isReplying: streaming !== null,
    error,
    send,
    retry,
    clear,
  };
}
