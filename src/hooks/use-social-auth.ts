import { useSSO } from "@clerk/expo";
import * as Sentry from "@sentry/react-native";
import { useCallback, useState } from "react";
import { Alert } from "react-native";

type Provider = "apple" | "google";

type AuthError = { code?: string; message?: string };

const CANCELLED_CODES = [
  "SIGN_IN_CANCELLED",
  "ERR_REQUEST_CANCELED",
  "-5",
];

function isAuthError(err: unknown): err is AuthError {
  return typeof err === "object" && err !== null;
}

export function useSocialAuth() {
  const { startSSOFlow } = useSSO();
  const [pending, setPending] = useState<Provider | null>(null);

  const signIn = useCallback(
    async (provider: Provider) => {
      if (pending) return;
      setPending(provider);
      try {
        const { createdSessionId, setActive } = await startSSOFlow({
          strategy: provider === "apple" ? "oauth_apple" : "oauth_google",
        });
        if (createdSessionId && setActive) {
          await setActive({ session: createdSessionId });
          Sentry.logger.info("Sign-in completed", { provider });
        } else {
          // The user closed the browser, or Clerk needs another step.
          Sentry.logger.info("Sign-in ended without a session", { provider });
        }
      } catch (err) {
        if (isAuthError(err) && err.code && CANCELLED_CODES.includes(err.code)) {
          return;
        }
        Sentry.logger.error("Sign-in failed", {
          provider,
          error_code: (isAuthError(err) && err.code) || "unknown",
        });
        if (__DEV__) {
          console.warn(`${provider} sign-in failed`, err);
        }
        Alert.alert(
          "Couldn't sign in",
          "Something went wrong. Please try again.",
        );
      } finally {
        setPending(null);
      }
    },
    [pending, startSSOFlow],
  );

  return { signIn, pending };
}
