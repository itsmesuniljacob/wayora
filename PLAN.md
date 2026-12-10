# Wayora — AI Trip Planner: v1 Plan

Mark items `[x]` as they are completed. Work top to bottom; each phase builds on the one before.

## Product summary

Users sign in with Apple, Google or an email code. They describe a trip: destination, dates, travelers, traveler type, interests, budget and notes. The AI (OpenAI GPT-4o) then generates a full plan: a day-by-day itinerary with map pins, hotels, places to eat and an estimated cost breakdown. Generation runs as an Inngest background job, and the loading screen polls for progress. Users can then edit the itinerary: remove, reorder or move items, and add their own. Every generation request is kept in a deletable history.

**Platforms:** iOS only (iOS 18+), dev build. No Android, no web.
**Environments:** local dev only for v1. No EAS Hosting, no Inngest Cloud, no prod deploy.
**Money:** everything is free. No payments, tiers, paywall or billing.
**Design source of truth:** `~/Downloads/design/` (app-ui-design, auth-ui-design with the Email button, design-system). Item photos in the designs are replaced with category icons.

## Stack

| Concern | Choice |
|---|---|
| App | Expo SDK 58, Expo Router (native tabs + stacks), React Compiler, TanStack Query (persisted cache) |
| Auth | Clerk: Apple and Google via browser SSO (`useSSO`), email code (OTP). Users synced to Neon by upsert on authenticated requests; Clerk webhook built now, enabled after deploy |
| Database | Neon Postgres (serverless driver) + Drizzle ORM |
| Background jobs | Inngest (dev server locally); progress via polling |
| AI | OpenAI `gpt-4o` via the OpenAI SDK (`src/server/llm.ts`), server-side only |
| Maps | Apple Maps via `expo-maps` (`AppleMaps.View`), no API key. No Google Maps Platform APIs |
| Images | Trip cover + one photo per day from Unsplash search (destination only), hotlinked, served through the ImageKit web proxy with transforms; Unsplash CDN fallback. Users can replace the cover with their own photo, uploaded to ImageKit |
| Monitoring | Sentry (app, API routes, Inngest functions) |
| API | Expo API routes (`src/app/api/**+api.ts`), served locally by `npx expo start` |
| UI | iOS-native feel, Liquid Glass (`expo-glass-effect`, `@expo/ui`) on iOS 26 with blur fallback, SF Symbols, light + dark |

## Scope

**In v1**
- Sign-in with Apple, Google and email code; sign out; delete account
- Clerk → Neon user sync: upsert from the session on authenticated requests (the only path locally). The webhook route is built and tested, but registered in Clerk only after deploy
- Create flow: a single "Plan a trip" screen (`design/generate-trip-ui-design1.png`, `-design2.png`), opened from Home:
  - Destination: free text
  - Dates: required, defaults to today as the start, max 14 days, no past dates
  - Budget tier (Budget / Comfort / Luxury), travelers count, up to 5 interests, travel pace (Relaxed / Balanced / Fast-paced)
  - Not in the current design (decided): traveler type as Solo/Couple/Family/Friends pills under Travelers (kept in sync with the count); optional notes field (≤500 characters); no budget amount for now (`budget_amount` stays null); currency = the user's default currency, else USD
- Async generation with step progress; the job keeps running if the app is closed
- Trip detail:
  - Cover photo with credit and a summary
  - Day tabs with real dates and a per-day Apple Map with numbered pins
  - Item timeline with costs and day totals
  - Hotels, more places to eat (optional suggestions with an average price per person, not included in the trip cost), and the estimated expense breakdown
  - Favorite (heart), share as text, AI disclaimer
- Manual edits: remove, reorder or move to another day, add a custom item
- Trips list: favorites first, status badges, delete, empty state
- Rate limit: 3 generations per rolling 24h and one generation at a time; failed generations don't count. It's tracked in an internal ledger that users can't delete
- Generation history: list and detail, "Use these inputs again", delete one entry or clear all
- Profile: name, email, avatar, usage, default currency, history, sign out, delete account
- Offline: opened trips can be read offline
- Sentry for errors and performance

**Out of v1:**
- Platforms and environments: Android, web, deployment, store submission
- Maps and photos: Google Maps Platform APIs (Places, Maps, Geocoding), directions and routes, item photos
- Generation: regenerating a trip or a day, saved AI chat history (the Assistant keeps the conversation for the session only)
- Editing and sharing: editing fields on existing items, editing hotels and restaurants, public share links, offline edits
- Notifications and money: push notifications, payments
- Budget and language: the expense tracker (actual spend), live currency conversion, multi-language UI

## Data model

- `users`: `id` (Clerk user ID, PK), `email`, `name`, `image_url`, `default_currency` char(3) null, `created_at`, `updated_at`
- `trips`:
  - Identity: `id` uuid, `user_id` FK (cascade)
  - Destination: `destination_input`, `destination_name`, `country`, `lat`, `lng` (the last four null until resolved)
  - Dates: `start_date`, `end_date`, `days`
  - Inputs: `travelers` 1–20, `traveler_type` enum, `interests` text[] ≤5, `budget_tier` enum, `pace` enum (`relaxed|balanced|fast`), `budget_amount` numeric null, `currency` char(3), `notes` ≤500 null
  - Generation: `status` (`pending|generating|completed|failed`), `progress_step` enum, `error`
  - Results: `summary`, `cost_breakdown` jsonb (hotels/food/transport)
  - Cover: `cover_photo` jsonb (`url`, `blurHash`, `alt`, `photographer`, `photographerUrl`, `photoUrl`); `custom_cover` jsonb (`fileId`, `url`, `width`, `height`) for a user-uploaded ImageKit cover, shown instead when set
  - Other: `is_favorite`, `created_at`, `completed_at`
- `trip_days`: `id`, `trip_id` FK (cascade), `day_index`, `date`, `title`, `photo` jsonb null; unique on (trip_id, day_index)
- `itinerary_items`: `id` uuid, `trip_id`, `day_id` FK (cascade), `position`, `time` HH:mm null, `title`, `description`, `category` (sight/food/activity/transport/other), `est_cost`, `source` (`ai|user`), `notes`, `lat`/`lng` null
- `recommendations`: `id`, `trip_id` FK (cascade), `kind` (`hotel|restaurant`), `name`, `area`, `price_text`, `est_cost`, `description`, `position`, `lat`/`lng` null
- `generations` (user-visible history): `id` uuid, `user_id` FK (cascade), `trip_id` FK null (set null when the trip is deleted), `input` jsonb, `resolved_destination`, `status` (`in_progress|completed|failed`), `error_code`, `error_message` (user-safe), `model`, `input_tokens`, `output_tokens`, `started_at`, `finished_at`, `duration_ms`
- `usage_events` (internal quota ledger): `id`, `user_id` FK (cascade), `generation_id` (no FK), `created_at`, `counted` bool
- Day totals are the sum of all the day's items. The Activities total sums items other than food and transport. Hotels come from `cost_breakdown`; Food and Transport are the larger of the `cost_breakdown` estimate and the matching items' sum, so meals and transfers are counted once.

---

## Phase 0 — Accounts and decisions

- [ ] Apple Developer account (not needed for Apple sign-in in dev, which uses SSO; needed for a physical-device build and production Apple sign-in)
- [x] Clerk dev instance with Apple and Google enabled
- [ ] Clerk: enable the email verification code; disable password
- [x] Google sign-in: not needed in dev, because SSO uses Clerk's shared credentials (own Google OAuth client is a production task, see the production auth checklist)
- [x] Neon project (`DATABASE_URL` in `.env`, connection verified)
- [x] OpenAI API key (`OPENAI_API_KEY`)
- [ ] OpenAI project spend limit
- [x] Unsplash access key (demo app: 50 requests/hour; apply for production before launch); ImageKit account
- [x] ImageKit: add a Web Proxy origin to the URL endpoint, then set `EXPO_PUBLIC_IMAGEKIT_URL_ENDPOINT`
- [x] Sentry org/project (DSN and auth token in `.env`)

## Phase 1 — Foundations

- [ ] Read current docs before each integration: Expo SDK 58 (`expo-maps`, router, API routes), Clerk Expo, Clerk webhooks, Inngest, Neon serverless, Drizzle, ImageKit, Unsplash, Sentry RN
- [x] Remove leftover template references; confirm the bare `src/app` builds clean
- [x] `app.json`: scheme (`wayora`) and iOS bundle ID (`com.navoratechnologies.wayora`)
- [x] `app.json`: deployment target 18.0 (`expo-build-properties`), `expo-maps` plugin (no location permission)
- [ ] `app.json`: name, slug
- [x] App deps installed so far: Clerk, secure store, Sentry, NativeWind, expo-image, expo-symbols, expo-glass-effect
- [ ] Remaining app deps with `npx expo install`:
  - [x] expo-maps, expo-image-picker, expo-file-system, TanStack Query
  - [x] Date picker: not needed (custom calendar, `src/components/plan/date-range-calendar.tsx`)
  - [ ] TanStack Query persister (Phase 8)
- [x] Server packages installed: Drizzle, Neon, Inngest; Svix not needed (`verifyWebhook` from `@clerk/backend`)
- [x] Installed with npm: ImageKit (`@imagekit/nodejs`), OpenAI SDK, Zod
- [x] `.env` (git-ignored) + `.env.example`; `EXPO_PUBLIC_*` only for client-safe values. Currently set: Clerk publishable key, Sentry DSN and auth token; add the rest as each integration lands
- [x] Configurable API base URL (localhost for the simulator, LAN IP for a phone)
- [x] Dev build via `npx expo run:ios`
- [x] Folder layout: routes in `src/app`, server in `src/server`, shared code in `src/components`, `src/hooks`, `src/lib`, shared schemas in `src/shared`
- [ ] Shared Zod schemas:
  - [x] Trip input, AI output (destination, skeleton, days)
  - [ ] Item edits
  - [ ] API error shape (a TypeScript type only so far, `ApiErrorBody`)
- [ ] Curated destinations list (~30) with name, country, lat/lng and tags

## Phase 2 — Database (Neon + Drizzle)

- [x] Drizzle config (`drizzle.config.ts`) and the `users` table
- [x] Schema for the remaining tables above with enums, cascades and indexes (`trips.user_id`, `usage_events (user_id, created_at)`, `generations (user_id, started_at)`)
- [x] First migration (`users`) applied to the Neon dev branch
- [x] `src/server/db` client (Neon serverless driver, `neon-http`)
- [x] Transactions: `neon-http` does not support them; switch to the `neon-serverless` Pool driver before the trip-creation transaction
- [ ] Repositories:
  - [x] Users upsert (the delete runs in the `delete-clerk-user` Inngest function)
  - [x] Trips (create, list, get, delete, custom cover; includes reading days, items and recommendations)
  - [x] Usage
  - [ ] Days/items (add, remove, move with position recompute)
  - [ ] Generations (list, detail, delete, clear all)
- [x] Rate-limit helper: `counted` usage events in the last 24h plus an in-flight check → `{ remaining, resetAt, inFlight }`

## Phase 3 — Authentication and user sync (Clerk)

- [x] `ClerkProvider` in the root layout with the secure-store token cache
- [x] `(auth)` group and gated `(app)` group with redirects (renamed from `(home)` when the tabs landed)
- [x] Sign-in screen (`src/app/(auth)/sign-in.tsx`): Apple and Google buttons on a single screen, both through Clerk SSO (`useSSO`)
- [ ] Sign-in screen: Email button; make the Terms/Privacy text real links
- [ ] Email flow: enter email → enter 6-digit code (resend, wrong-code and expired states)
- [x] Loading and error states for Apple and Google (button spinner, cancel ignored, alert on failure)
- [ ] Loading and error states for the email method
- [x] Server: session-token verification helper for API routes, which upserts the user from Clerk (insert if missing; refresh email, name and avatar when they're older than ~1h)
- [x] `POST /api/webhooks/clerk` (verifies, then hands off to Inngest `sync-clerk-user` / `delete-clerk-user`):
  - [x] Verify the signature
  - [x] `user.created`/`user.updated` → upsert (ignore stale events by Clerk `updated_at`)
  - [x] `user.deleted` → delete the user
- [ ] The webhook is unit-tested only for now; registering it in Clerk is listed under Later (after deploy)
- [x] Sign out (button on the placeholder Profile tab)

## Phase 4 — API routes

- [x] `POST /api/trips`:
  - [x] Validate the input
  - [x] Check the rate limit (429 with `resetAt`) and the in-flight check (409)
  - [x] In one transaction, insert the trip, a `generations` row and a `usage_events` row
  - [x] Send `trip/generate.requested`
  - [x] Return `tripId`
- [x] `GET /api/trips` (favorites first), `GET /api/trips/[id]` (with days, items, recommendations, computed totals)
- [x] `DELETE /api/trips/[id]` (409 while generating)
- [x] `POST /api/trips/[id]/cover` (see Phase 6)
- [ ] `PATCH /api/trips/[id]` (favorite)
- [ ] Item routes:
  - [ ] `POST /api/trips/[id]/items` (add a custom item)
  - [ ] `PATCH /api/trips/[id]/items/[itemId]` (move: `dayId` + `position`)
  - [ ] `DELETE /api/trips/[id]/items/[itemId]`
- [ ] History routes:
  - [ ] `GET /api/generations` (paginated), `GET /api/generations/[id]`
  - [ ] `DELETE /api/generations/[id]` (409 while in progress), `DELETE /api/generations` (clear all, skips in-progress entries)
- [ ] Profile routes:
  - [x] `GET /api/me` (profile + usage)
  - [ ] `PATCH /api/me` (default currency)
  - [ ] `DELETE /api/me` (delete DB rows, then Clerk `deleteUser`)
- [x] `/api/inngest` serve handler
- [ ] Owner checks on everything; consistent errors (401, 403, 404, 409, 422, 429)

## Phase 5 — Trip generation (Inngest + OpenAI)

- [x] Inngest client, event types, `generateTrip` function (idempotent by `tripId`, retries on)
- [x] Step 1: mark the trip `generating`
- [ ] Step 2: resolve the destination (skipped for curated picks):
  - [x] The model returns `{ valid, name, country, lat, lng }`
  - [x] An invalid result fails the trip with "We couldn't find that destination", without retrying
- [x] Step 3: skeleton + hotels + restaurants + cost breakdown, with lat/lng
- [x] Step 4: days in batches (items with time, category, cost, lat/lng)
- [x] Coordinate check: null out any pin more than 50 km from the destination
- [x] Step 5: destination photos (Phase 6); never fails the trip
- [x] Step 6: one transaction saves days, items and recommendations; mark the trip `completed` and the generation `completed` (tokens, duration)
- [x] Update `progress_step` after each step
- [x] Prompt design:
  - [x] Structured output (strict JSON schema via `zodResponseFormat`), Zod-validated
  - [x] Destination and notes wrapped as untrusted data
  - [x] All costs in the chosen currency
- [x] Malformed output or a day-count mismatch throws, so Inngest retries
- [ ] On final failure:
  - [x] Trip and generation become `failed` with a user-safe message
  - [x] Set `usage_events.counted = false`
  - [ ] Report to Sentry with `tripId`

## Phase 6 — Trip photos (Unsplash + ImageKit)

- [x] `src/server/unsplash.ts`: one search per trip for "<destination> <country>" (landscape, high content filter); first result is the cover, the rest go to days; trigger `download_location` for the cover
- [x] Store the photo (raw URL, blurhash, credit) on the trip and each day; never upload (Unsplash requires hotlinking)
- [x] Fall back to a gradient on any failure
- [x] `src/lib/images.ts` URL builder: ImageKit web proxy (`w`, `h`, `fo-auto`, `f-avif`), falling back to Unsplash CDN params when unset or on load error
- [x] Blurhash placeholder while loading (`expo-image`)
- [x] Show "Photo by X on Unsplash" (linked) on the hero (hidden when a custom cover is shown)
- [x] Custom cover: camera button on the trip hero opens the photo library (`expo-image-picker`); `POST /api/trips/[id]/cover` (owner only, JPEG/PNG/HEIC/WebP ≤ 10 MB) uploads to ImageKit with a pre-transformation (`w-2000,h-2000,c-at_max,q-80`), stores `custom_cover`, and deletes the previous file

## Phase 7 — App UI

- [ ] Theme and look:
  - [x] Theme tokens from the design system (colors, type scale), light + dark, SF Symbols
  - [ ] Liquid Glass with blur fallback (only the sign-in buttons use glass so far, with no fallback)
- [x] Native tabs: Home / Assistant / Trips / Profile (`src/app/(app)/(tabs)/`; Profile is a placeholder)
- [ ] **Home tab** (`design/home-screen-ui-design.png`):
  - [x] UI with mock data: header + notification bell, greeting, "Plan your next trip" banner, latest trip card, popular destinations carousel
  - [x] "Get started" opens the Plan a trip screen
  - [ ] Real data: greeting name (done via Clerk), latest trip, destinations; replace the placeholder photos cropped from the mock (`assets/home/`)
  - [ ] Loading, empty, error and offline states; dark mode check
- [ ] **Assistant tab** (`design/assistant-ui-screen-design.png`): travel-only AI chat, no saved history
  - [x] UI: header + clear button, welcome bubble, composer pinned above the tab bar (no sample conversation)
  - [x] `POST /api/assistant` (Clerk auth, shared Zod schema, gpt-4o with `store: false`, reply validated with Zod, 30s timeout, 50 messages per user per rolling 24h kept in memory per server process)
  - [x] Send, error and offline notice with retry, clear with confirmation; the app sends the last 20 messages as context
  - [x] Streamed replies: the route streams newline-delimited JSON events (`delta`/`done`/`error`), read with `expo/fetch`; the reply grows chunk by chunk with a blinking cursor, and clearing the chat stops the OpenAI request
  - [ ] Dark mode check
- [ ] **Trips tab:**
  - [x] Cover cards (destination, days, travelers, tier, total); completed trips open the detail, pending/generating/failed open the status screen
  - [x] Generating and failed badges, favorites first (list polls while a trip is generating)
  - [x] Pull to refresh
  - [ ] Swipe to delete with confirmation (`DELETE /api/trips/[id]` exists)
  - [x] Loading, empty and error states
- [x] **Plan a trip screen** (`/plan`, stack screen over the tabs):
  - [x] UI: AI assistant intro, "Where to?" field, date range calendar (today preselected, no past dates), budget pills, travelers stepper, interest chips, travel pace pills, pinned "Generate My Trip" button (enabled once destination and both dates are set)
  - [x] Validation with the shared Zod schema (max 14 days, max 5 interests) and inline errors
  - [x] "Generate My Trip" calls the API and opens the generating screen
  - [x] "N of 3 trips left today" indicator; limit-reached and in-flight messages with the reset time
  - [x] Pre-fill from "Use these inputs again" (`/plan?prefill=<json>`; used by "Try again" now, History later)
- [x] **Generating screen** (`/trips/[id]/generating`):
  - [x] Poll every 2s while focused; show the step checklist and the resolved destination
  - [x] "You can leave" text
  - [x] Failure state with "Try again" (new trip from the same inputs)
  - [x] Replace with `/trips/[id]` when the trip completes; opening a still-generating trip resumes this screen
- [ ] **Trip detail:**
  - [x] Hero with credit, change-cover (camera) and delete (trash, native confirmation; `DELETE /api/trips/[id]`, also from the failed-trip screen). Share was dropped with the ••• menu
  - [ ] Favorite
  - [x] Summary, stats (days, travelers, per-person budget) and total cost
  - [x] Days as collapsible rows with a "Day N" + date badge, stop count and stops preview (instead of tabs)
  - [ ] Per-day Apple Map:
    - [x] Numbered item pins (hotel and restaurant pins still to do)
    - [x] Tapping a pin expands the day and highlights its item
    - [ ] Tapping the map opens it full screen
    - [x] Fit to the pins
  - [x] Item timeline with day total
  - [x] Where to stay, More places to eat (price per person, marked as not included in the trip cost; restaurants already in the itinerary are not repeated)
  - [x] Estimated expenses
  - [x] AI disclaimer
  - [ ] "Expenses: coming soon" note
- [ ] **Editing:**
  - [ ] Swipe to remove
  - [ ] Long-press drag to reorder or move to another day (fallback: a "Move to day…" sheet)
  - [ ] "+ Add" sheet (title, time, cost, notes)
  - [ ] Optimistic updates with rollback; totals and pins update
- [ ] **Profile:**
  - [ ] Avatar, name, email
  - [ ] Usage and reset time
  - [ ] Default currency
  - [ ] History link
  - [x] Sign out
  - [ ] Delete account (double confirmation)
- [ ] **History:**
  - [ ] List (destination, date, status, duration), infinite scroll
  - [ ] Detail (inputs, resolved destination, error, trip link or "Trip deleted", "Use these inputs again")
  - [ ] Swipe to delete, "Clear all history" with confirmation
- [ ] Accessibility: labels, Dynamic Type, contrast, map pins announced as a list alternative
- [ ] Loading skeletons, error and offline states everywhere

## Phase 8 — Offline

- [ ] Persist the TanStack Query cache (trips list + opened trip details)
- [ ] Network status hook; offline banner
- [ ] Disable create, edit, delete and history deletes while offline, with clear messages
- [ ] Refetch on reconnect and on app foreground

## Phase 9 — Observability (Sentry)

- [x] Sentry in the app (Expo plugin, `Sentry.init`, root layout wrapped)
- [ ] Sentry source maps upload verified
- [ ] Sentry in API routes and Inngest functions
  - [x] API routes: `@sentry/node` (`src/server/sentry.ts`), all default integrations off; unhandled errors are reported without their messages
  - [x] AI monitoring for the Assistant: a hand-written `gen_ai.chat` span (model, tokens, time to first chunk, outcome); prompt and reply text only in local development
  - [ ] Inngest functions, and AI spans for trip generation
- [ ] Tag events with user ID, `tripId` and `generationId`; never send notes or prompts
- [ ] Alerts: generation failure rate, webhook verification failures, unusual generation volume

## Phase 10 — Tests and quality

- [ ] Unit tests:
  - [ ] Zod input and AI output schemas, and output parsing
  - [ ] Coordinate distance check
  - [ ] Rate limit: the limit, in-flight check, failed generations not counted, reset time, quota unchanged after deleting history or trips
  - [ ] Clerk webhook: bad signature → 400; create, update and delete are idempotent; stale events ignored
  - [ ] Item move and position recompute; totals after edits
  - [ ] History: trip link set to null on trip delete; in-progress entry can't be deleted
  - [ ] API route auth, ownership and validation
- [x] `npx expo lint` passes
- [x] `npx tsc --noEmit` passes
- [x] `npx expo-doctor` passes
- [x] Secret scanning with gitleaks (pre-commit and pre-push hooks, `npm run secrets`)

## Phase 11 — End-to-end verification (local)

- [ ] Run `npx expo start` and the Inngest dev server; `generateTrip` appears in the Inngest UI
- [ ] iOS simulator, on iOS 18 and iOS 26:
  - [ ] Sign in with Apple, Google and Email; a `users` row appears after the first request
  - [ ] Create a trip → progress → detail → it appears in the list
  - [ ] The map shows the day's pins; switching days updates them; pin tap and full screen work
  - [ ] Edit: remove, move between days, add; totals and pins update; reopen the trip and the edits persisted
  - [ ] Favorite (pins to the top of the list); share text
  - [ ] Go offline → the opened trip is still readable; edits are blocked with a message
- [ ] Generation and limits:
  - [ ] Kill the app mid-generation → reopen → the trip completes
  - [ ] Gibberish destination → clean failure, not counted
  - [ ] Second trip while one is generating → blocked; 4th in 24h → 429 with the reset time
  - [ ] Forced model failure → `failed`, not counted, visible in Sentry
- [ ] History and account:
  - [ ] History shows completed and failed runs; "Use these inputs again" pre-fills the form
  - [ ] Delete one entry and clear all → trips and quota unchanged
  - [ ] Delete account → Clerk user and all rows gone → back to sign-in
- [ ] Inspect each run's steps in the Inngest dev server
- [ ] ImageKit covers render at the right sizes; an Unsplash failure shows the gradient
- [ ] Physical iPhone using the LAN API URL

## Production auth checklist (Apple and Google SSO)

Apple and Google sign-in use `useSSO()` (`oauth_apple`, `oauth_google`) in `src/hooks/use-social-auth.ts`, not the native SDKs. No `expo-apple-authentication`, `@clerk/expo-google-signin`, or `EXPO_PUBLIC_CLERK_GOOGLE_*` vars. The URL scheme `wayora` in `app.json` is required for the OAuth redirect. The Clerk dev instance uses Clerk's shared OAuth credentials; a production instance has none, so before release:

- [ ] Create the Clerk production instance (needs a domain you own) and switch `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` to the `pk_live_` key
- [ ] **Google:** in Google Cloud Console create a **Web application** OAuth client. Add the redirect URI that Clerk shows in Dashboard → SSO connections → Google. Paste the client ID and secret into that Clerk screen. No iOS client or URL scheme is needed
- [ ] **Apple:** in Apple Developer create an App ID (Sign in with Apple on), a Services ID, and a Sign in with Apple key (`.p8`). Add the Clerk return URL and domain to the Services ID. In Clerk → SSO connections → Apple, enter the Team ID, Services ID, Key ID and `.p8` contents
- [ ] Rotate the Apple key before it expires (Clerk does not warn) and note the date here when created
- [ ] Verify Apple and Google sign-in on a physical device against the production instance, and that the `wayora://` redirect returns to the app
- [ ] Register the Clerk webhook (see above)

Switching back to native sign-in later (native Apple sheet / Google account picker) means registering the iOS app under Clerk Dashboard → Native applications (Team ID + bundle ID), adding `usesAppleSignIn`, and for Google an iOS OAuth client and URL scheme.

## Later (not v1)

- Deploy the API to EAS Hosting; Inngest Cloud; prod Neon branch and Clerk instance; register the Clerk webhook (`/api/webhooks/clerk`) at the deployed URL
- Android (needs a Google Maps key for `expo-maps`, or a no-map fallback)
- Expense tracker (planned vs actual), regenerating a trip or day, AI chat about a trip, editing hotels and restaurants, share links, push notifications, on-device geocoding for better pins, payments/tiers

## Assumptions

1. **Setup**
   - npm with `npx expo install`.
   - No tunnel. Locally, users sync only through the upsert on authenticated requests; users deleted in the Clerk dashboard stay in Neon until the webhook is live after deploy.
   - An OpenAI spend limit is set.
2. **Limits**
   - Max 14 days, 20 travelers, 5 interests, 500 characters of notes.
   - The 24h window is rolling; the reset time is when the oldest counted event turns 24h old.
3. **Destination and map**
   - The destination is resolved in the Inngest job, so typos surface on the generating screen.
   - Coordinates come from the model, with a 50 km sanity check; user-added items have no pin.
   - The map is per-day and opens full screen on tap; there's no location permission and the user's location isn't shown.
   - iOS 18 is the minimum.
   - Google sign-in stays; "no Google" covers Maps Platform APIs only.
4. **Cover photo**
   - One Unsplash search per trip, photos hotlinked (never uploaded), with a gradient fallback. Only user-chosen covers are uploaded to ImageKit.
5. **Retries and editing**
   - "Try again" creates a new trip and counts only if it succeeds.
   - Hotels and restaurants are read-only.
   - Activities total = sum of items except food and transport; Hotels = AI estimate; Food and Transport = the larger of the AI estimate and the matching items' sum.
6. **Deletion and history**
   - Account deletion is a hard delete.
   - History has no expiry, in-progress entries can't be deleted, and no prompts or raw AI output are stored.
   - "Chat history" means generation history; there's no AI chat in v1.
7. **Generation behavior**
   - Polling stops when the user leaves the generating screen; the list refetches on focus.
   - Malformed AI output is retried before the trip is marked failed.

## Risks to watch

- **Clerk Expo on SDK 58:** Apple and Google SSO (`useSSO`, browser sheet), email OTP flows, plus the current webhook verification helper. Verify against the docs.
- **`expo-maps` on SDK 58:** check annotation and marker API details and full-screen behavior.
- **AI accuracy of places, prices and coordinates:** mitigated by the disclaimer and the 50 km check; on-device geocoding is the upgrade path.
- **Ambiguous free-text destinations:** the resolved "City, Country" is shown to the user.
- **Drag-and-drop across days on iOS:** the "Move to day…" sheet is the fallback.
- **Local networking:**
  - The Inngest dev server must reach `/api/inngest`.
  - Phones need the LAN IP.
- **Long model calls:** batching the days keeps each step short, which matters for a later EAS Hosting deploy.
- **Offline cache staleness:** the server is the source of truth, and data refetches on reconnect.
- **Unsplash relevance:** small destinations may get an off-target cover.
- **AI cost with no revenue:** controlled by the rate limit, the spend limit and a Sentry volume alert.
