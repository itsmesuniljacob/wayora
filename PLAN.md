# Wayora — AI Trip Planner: v1 Plan

Mark items `[x]` as they are completed. Work top to bottom; each phase builds on the one before.

## Product summary

Users sign in with Google or Apple, describe a trip (destination, days, travelers, budget, interests), and Claude generates a full plan: a day-by-day itinerary, hotels, food picks and a cost breakdown. Generation runs as an Inngest background job, with live progress on a loading screen. An expense tracker / budget tool comes in v2; v1 only ships a placeholder and stores the data it will need.

**Platforms:** iOS + Android (Expo SDK 58, Expo Router). No web target.
**Environments:** local dev only for v1. No EAS Hosting, no Inngest Cloud, no prod deploy.
**Money:** everything is free. No payments, tiers, paywall or billing.

## Stack

| Concern | Choice |
|---|---|
| App | Expo SDK 58, Expo Router (native tabs + stacks), React Compiler |
| Auth | Clerk (Google + Apple only, no email) |
| Database | Neon Postgres (serverless driver) + Drizzle ORM |
| Background jobs | Inngest (dev server locally) + Inngest Realtime for progress |
| AI | Claude `claude-sonnet-5-5` via the Anthropic SDK, server-side only |
| Images | ImageKit (all images), stock photo origin from Unsplash or Pexels |
| Monitoring | Sentry (app, API routes, Inngest functions) |
| API | Expo API routes (`src/app/api/**+api.ts`), served locally by `npx expo start` |
| UI | iOS-native feel, Liquid Glass (`expo-glass-effect`, `@expo/ui`), SF Symbols, light + dark |

## Scope

**In v1**
- Google and Apple sign-in through Clerk
- Trip form: destination, days (1–14), travelers, traveler type (solo/couple/family/friends), interests (chips), budget tier (Budget/Moderate/Luxury), optional budget amount + currency (default from device locale)
- Async generation with live progress; keeps running if the app is closed
- Trip detail: cover image, day-by-day activities (time slot, description, estimated cost), hotels, restaurants/food, cost per day and total
- Trips list with delete
- Rate limit: 3 generations per user per rolling 24h, one generating trip at a time; remaining count shown on Create, reset time shown when the limit is hit
- "Expenses: Coming soon" placeholder on trip detail
- Sentry for errors and performance

**Out of v1:** email login, maps/coordinates, regenerate trip or day, editing trips, sharing, payments/tiers/paywall, push notifications, web app, live currency conversion, the expense tracker itself, travel dates, Clerk webhooks (no public URL locally).

## Data model (draft)

- `users`: `id` (Clerk user ID, PK), `email`, `name`, `image_url`, `created_at`
- `trips`: `id` uuid, `user_id` FK, `destination`, `days`, `travelers`, `traveler_type`, `interests` text[], `budget_tier`, `budget_amount` numeric null, `currency` char(3), `status` (`pending|generating|completed|failed`), `error`, `cover_image` (URL + attribution), `itinerary` jsonb (Zod-validated), `total_estimated_cost`, `created_at`, `completed_at`
- Rate limit: count of the user's `trips` in the last 24h with `status != failed`; reject while any trip is `pending|generating`.

---

## Phase 0 — Decisions to settle first

- [ ] Choose photo source: confirm Unsplash terms allow ImageKit proxying (hotlinking, attribution, download-endpoint ping); otherwise use Pexels. ImageKit stays either way.
- [ ] Confirm Inngest Realtime works from React Native; otherwise proxy subscription tokens through our API, or fall back to polling trip status.
- [ ] Confirm current Clerk Expo package name and native Google/Apple sign-in flow on SDK 58.
- [ ] Set an Anthropic workspace spend limit.

## Phase 1 — Foundations

- [ ] Read current docs for Expo SDK 58, Clerk Expo, Inngest (+ Realtime), Neon serverless, Drizzle, ImageKit, Sentry RN (never rely on memory; versions have changed)
- [ ] Remove leftover template references; confirm the repo builds clean after the earlier template reset
- [ ] Set app name, slug, scheme, iOS bundle ID and Android package in `app.json`
- [ ] Install dependencies with `npx expo install` (Clerk, Sentry, secure store, etc.) and npm for server-only packages (Drizzle, Neon, Inngest, Anthropic SDK, Zod)
- [ ] Create env var setup: `.env.local` (git-ignored) + `.env.example`, with `EXPO_PUBLIC_*` for client-safe values only
- [ ] Configurable API base URL for the app (localhost for simulator, LAN IP for a physical phone)
- [ ] Create a dev build (`npx expo run:ios` / `run:android`); Expo Go can't run native Apple/Google sign-in or Sentry
- [ ] Folder layout: routes in `src/app`, server logic in `src/server`, shared code in `src/components`, `src/hooks`, `src/lib`
- [ ] Shared Zod schemas for trip input and itinerary output (used by client, API and tests)

## Phase 2 — Authentication (Clerk)

- [ ] Create Clerk development instance; enable Google and Apple, disable email
- [ ] Apple Developer + Google Cloud console setup (client IDs, redirect config)
- [ ] `ClerkProvider` in the root layout with the secure-store token cache
- [ ] Sign-in screen with "Continue with Google" and "Continue with Apple"
- [ ] Auth-gated route group (`(app)`) and public `(auth)` group; redirect logic
- [ ] Sign out
- [ ] Profile tab: name, email, avatar, sign out
- [ ] Loading and error states for sign-in

## Phase 3 — Database (Neon + Drizzle)

- [ ] Create Neon project with a dev branch
- [ ] Drizzle config, schema (`users`, `trips`, enums) and first migration
- [ ] `src/server/db` client using the Neon serverless driver
- [ ] User upsert on first authenticated request
- [ ] Rate-limit helper (3 per rolling 24h, one in flight) returning remaining count and reset time
- [ ] Trip repository functions (create, get, list, delete, update status/result)

## Phase 4 — API routes

- [ ] Clerk session-token verification helper for API routes
- [ ] `POST /api/trips` — validate input (Zod), check rate limit, insert trip as `pending`, send `trip/generate.requested`, return `tripId`
- [ ] `GET /api/trips` — list the user's trips
- [ ] `GET /api/trips/[id]` — trip detail (owner only)
- [ ] `DELETE /api/trips/[id]` — delete (owner only)
- [ ] `GET /api/limits` (or include in trips list) — remaining generations and reset time
- [ ] Realtime subscription-token endpoint
- [ ] `/api/inngest` serve handler
- [ ] Consistent error format and status codes (401, 403, 404, 422, 429)

## Phase 5 — Trip generation (Inngest + Claude)

- [ ] Run the Inngest dev server and confirm it discovers `/api/inngest`
- [ ] Inngest client, event types and `generateTrip` function (idempotent by `tripId`, retries on)
- [ ] Step: mark trip `generating`
- [ ] Step: generate the plan skeleton with Claude (structured output via tool use, Zod validated)
- [ ] Steps: generate days in batches (keeps each step short for a later EAS Hosting deploy)
- [ ] Prompt design: inputs → itinerary, hotels, restaurants, per-day and total cost in the chosen currency; treat destination text as untrusted input
- [ ] Step: fetch cover photo (Unsplash/Pexels) and build the ImageKit URL, with a fallback image
- [ ] Step: save itinerary, total cost, cover image; mark `completed`
- [ ] Publish progress to Realtime after each step
- [ ] On final failure: mark `failed`, store error, stop counting against the rate limit
- [ ] Retry-friendly handling of malformed Claude output

## Phase 6 — ImageKit

- [ ] Create ImageKit account; configure a web-proxy (remote) origin
- [ ] `src/server/imagekit.ts` URL builder (`w`, `h`, `q-auto`, `f-auto`)
- [ ] Preset sizes: list thumbnail, detail hero
- [ ] Placeholder (blurhash/LQIP) while images load
- [ ] Make sure no raw stock-photo URL reaches the client
- [ ] Photographer attribution on the trip detail screen

## Phase 7 — App UI

- [ ] Root layout and navigation structure
- [ ] Native tabs: Trips / Create / Profile
- [ ] Theme: system colors, light + dark mode, Liquid Glass components, SF Symbols
- [ ] **Trips tab:** list with cover thumbnails, status badges (generating/failed), empty state with a "Generate a trip" CTA, pull to refresh
- [ ] Delete a trip (swipe or long-press) with confirmation
- [ ] **Create tab:** multi-step form — destination, days, travelers + traveler type, interests, budget tier + optional amount/currency
- [ ] Remaining-generations indicator and rate-limit message with reset time
- [ ] Form validation and error messages
- [ ] **Generating screen** (`/trips/[id]/generating`): live Realtime progress, error state with retry
- [ ] On completion, replace with `/trips/[id]`
- [ ] **Trip detail:** hero image, summary + total cost, day-by-day itinerary with daily cost, hotels, restaurants/food
- [ ] "Expenses: Coming soon" placeholder section
- [ ] Disclaimer that prices and places are AI estimates
- [ ] Open a still-generating trip from the list → resumes on the generating screen
- [ ] Accessibility: labels, dynamic type, contrast
- [ ] Loading skeletons, offline and error states

## Phase 8 — Observability (Sentry)

- [ ] Sentry project and `development` environment
- [ ] Sentry in the app (with the Expo plugin and source maps)
- [ ] Sentry in API routes and Inngest functions
- [ ] Tag events with `tripId` and user ID
- [ ] Alert on generation failures and unusual generation volume

## Phase 9 — Tests and quality

- [ ] Unit tests: itinerary/input Zod schemas and Claude output parsing
- [ ] Unit tests: rate-limit logic (limit, in-flight, failed trips not counted, reset time)
- [ ] Unit tests: API route auth and validation
- [ ] `npx expo lint` passes
- [ ] `npx tsc --noEmit` passes
- [ ] `npx expo-doctor` passes

## Phase 10 — End-to-end verification (local)

- [ ] Run `npx expo start` and the Inngest dev server side by side; `generateTrip` appears in the Inngest UI
- [ ] iOS simulator and Android emulator: sign in with Google and Apple → create a trip → watch live progress → land on the detail screen → see it in the list → delete it
- [ ] Kill the app mid-generation → reopen → the trip finishes and shows as completed
- [ ] Start a second trip while one is generating → clear error, no Inngest event sent
- [ ] Go past 3 in 24h → clear error with reset time, no Inngest event sent
- [ ] Force a Claude failure → trip shows `failed`, stops counting against the limit, error appears in Sentry
- [ ] Inspect each run's steps in the Inngest dev server
- [ ] ImageKit URLs render transformed images at the right sizes
- [ ] Test on a physical phone using the LAN API URL

## Later (not v1)

- Deploy API to EAS Hosting; add Inngest Cloud keys; prod Neon branch and Clerk instance; Clerk user-deletion webhook
- Expense tracker and budget tool (planned vs actual, using stored `budget_amount`, `currency` and per-day costs)
- Payments / tiers, regenerate trip or day, edit and share trips, maps, travel dates, push notifications

## Risks to watch

- Unsplash terms vs the ImageKit proxy (Pexels is the fallback source)
- Inngest Realtime support in React Native (fallback: polling)
- Clerk native Google/Apple sign-in setup on SDK 58
- Long Claude calls hitting limits after a later EAS Hosting deploy (hence batched steps)
- Local-only networking: Inngest dev server must reach `/api/inngest`; phones need the LAN IP
- AI accuracy of prices, hotels and restaurants (disclaimer shown)
- AI cost with no revenue (rate limit + Anthropic spend limit + Sentry alert)
