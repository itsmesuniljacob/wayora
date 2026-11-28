import { ClerkProvider, useAuth } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import * as Sentry from "@sentry/react-native";
import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { useEffect } from "react";
import { ThemeProvider } from "@/components/theme-provider";
import { apiBaseUrl } from "@/lib/api";
import { queryClient } from "@/lib/query-client";
import "../../global.css";

Sentry.init({
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
  // Capture all traces in development; sample down in production.
  tracesSampleRate: __DEV__ ? 1.0 : 0.2,
  // Replay is uploaded only for sessions with an error, including the moments before it.
  replaysSessionSampleRate: 0,
  replaysOnErrorSampleRate: 1.0,
  integrations: [
    // Traces each screen load and how long it takes to appear. Route parameters
    // (`/plan` carries trip inputs) are only sent with `sendDefaultPii`, so keep that off.
    Sentry.expoRouterIntegration({ enableTimeToInitialDisplay: true }),
    // These masks are the defaults, spelled out so trip details stay hidden.
    // Maps aren't covered by them; `DayMap` masks itself.
    Sentry.mobileReplayIntegration({ maskAllText: true, maskAllImages: true, maskAllVectors: true }),
  ],
  // Console breadcrumbs could carry user input or error messages. Touch breadcrumbs
  // carry accessibility labels (trip titles, destinations) even with text masked.
  // Replays still show where the user tapped.
  beforeBreadcrumb: (breadcrumb) =>
    ["console", "touch", "ui.multiClick"].includes(breadcrumb.category ?? "") ? null : breadcrumb,
  // Add trace headers to our own API only, not to Clerk, Unsplash or ImageKit.
  tracePropagationTargets: [apiBaseUrl()],
  // Only explicit `Sentry.logger.*` calls are sent as logs, not console output.
  // Never log trip notes, other user input or error messages.
  enableLogs: true,
  enableAutoConsoleLogs: false,
});

const envPublishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;

if (!envPublishableKey) {
  throw new Error("Add EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY to .env");
}

const publishableKey: string = envPublishableKey;

/** Attaches the signed-in user's Clerk ID (never name or email) to errors and logs. */
function SentryUser() {
  const { isLoaded, userId } = useAuth();

  useEffect(() => {
    if (isLoaded) Sentry.setUser(userId ? { id: userId } : null);
  }, [isLoaded, userId]);

  return null;
}

function RootLayout() {
  return (
    <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
      <SentryUser />
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <Stack screenOptions={{ headerShown: false }} />
        </ThemeProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

export default Sentry.wrap(RootLayout);
//trace