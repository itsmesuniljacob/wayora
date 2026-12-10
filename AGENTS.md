# Wayora — AI trip planner (Expo / React Native, iOS only)

`PLAN.md` is the source of truth for scope, data model, phases and assumptions. Read it before starting a feature, and tick items off as they are completed. Don't build anything listed under "Out of v1".

## Stack

- Expo SDK 58, React Native 0.88, React 19, React Compiler, TypeScript (strict)
- Expo Router (native tabs + stacks); routes and API routes live in `src/app/`
- NativeWind v4 + Tailwind 3 (`global.css`, `tailwind.config.js`)
- **Navigation:** native tabs only (see "Native tabs" below). Never JavaScript tabs.
- **Auth:** Clerk (Apple, Google, email code; no passwords)
- **Database:** Postgres hosted on Neon (serverless driver), accessed through Drizzle ORM. Schema and migrations are managed with Drizzle; no raw SQL outside migrations.
- **Image optimization:** ImageKit (URL transforms: `w`, `h`, `fo-auto`, `f-avif`; `f-avif` because apps may not send the `Accept` header that `f-auto` needs). Unsplash trip photos are hotlinked through the ImageKit web proxy, never uploaded (Unsplash API terms); without the proxy they load from Unsplash's CDN. Always show "Photo by X on Unsplash" when an Unsplash photo is shown. User-chosen trip covers are uploaded to ImageKit by the server (`src/server/imagekit.ts`, private key server-only), resized on upload, and replace the Unsplash cover.
- **Background jobs:** Inngest. Long-running work such as trip generation never runs inside an API route.
- **Error tracking and monitoring:** Sentry (app, API routes, Inngest functions)
- **AI:** OpenAI `gpt-4o` via the OpenAI SDK (server-side only), structured outputs validated with Zod
- **Maps:** Apple Maps via `expo-maps` (no Google Maps Platform APIs)
- **Data fetching:** TanStack Query (persisted cache)
- Package manager: npm

## Platform

- **iOS only**, iOS 18+ minimum, dev build (`npx expo run:ios`). Expo Go won't work. No Android or web work.
- Local dev only for v1: no deploys, no EAS builds.

## Commands

```bash
npx expo install <package>  # ALWAYS use for app deps — resolves SDK-compatible versions
npm install <package>       # server-only packages only (Drizzle, Neon, Inngest, OpenAI SDK, Zod, ImageKit)
npx expo start              # dev server + API routes
npx expo run:ios            # dev build
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency/config issues
```

## Static analysis

Before declaring any task done, run these. Report the actual result; never claim a pass you didn't see.

**Get the developer's confirmation before fixing anything these checks report.** Show the findings (file, line, message) and the fix you propose, then wait for a go-ahead. Don't edit code to clear a lint or type error until the developer approves.

```bash
npx tsc --noEmit   # typecheck (strict): must exit clean
npx expo lint      # ESLint (eslint-config-expo): no errors, no warnings
npx expo-doctor    # run after changing dependencies, app.json or config plugins
```

### Secret scanning (gitleaks)

- `gitleaks` (`brew install gitleaks`) scans for tokens, secrets and API keys. Config: `.gitleaks.toml`; hooks: `.githooks/pre-commit` (staged changes) and `.githooks/pre-push` (full history). `npm install` points git at them via the `prepare` script; otherwise run `git config core.hooksPath .githooks`.
- `npm run secrets` scans the whole history on demand. Run it before opening a PR.
- If a scan flags something, stop: don't commit or push, don't bypass with `--no-verify`, and don't add it to the allowlist to get a pass. Tell the developer. A real leaked key must be rotated, not just removed from the code.
- Only placeholders belong in `.env.example`; real values live in the git-ignored `.env`.

### Rules for the checks above

- Once approved, fix the cause. Don't silence checks with `@ts-ignore`, `@ts-expect-error`, `eslint-disable` or `any`, and don't loosen `tsconfig.json` or `eslint.config.js` to get a pass.
- Fresh checks are required after your last edit; a pass from before later changes doesn't count.
- If a failure was already there before your change, say so instead of hiding it, and fix it only if it blocks the task.

**Never run the app yourself.** The dev server is already running in a separate terminal. Don't run `npx expo start`, `npx expo run:ios`, or any other command that launches or restarts the app or dev server. If a change needs a restart or a rebuild, tell the user instead.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. Before writing code that touches an Expo, EAS, or React Native API:

1. Check the `expo` major version in `package.json` (currently 58).
2. Fetch the matching docs: `https://docs.expo.dev/versions/v58.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt and follow its links. Never answer from memory.

The same goes for Clerk, Inngest, Drizzle, Neon, ImageKit and Sentry: read current docs before integrating.

## Project structure

- `src/app/` — routes only (`_layout.tsx` = navigators, `api/**+api.ts` = API routes)
- `src/server/` — server-only code (db, repositories, Inngest, LLM, Unsplash). Never import it from client code.
- `src/components/`, `src/hooks/`, `src/lib/` — client code
- `src/shared/` — Zod schemas and types used by both app and server
- Import alias: `@/*` → `src/*`
- `ios/` is generated (CNG). Never hand-edit it. Configure native behavior in `app.json` and config plugins.

## Native tabs (non-negotiable)

- The app's tab bar is **always native**: use Expo Router's native tabs (`NativeTabs` from `expo-router/native-tabs`; `unstable-native-tabs` is the SDK 54–57 path). Check the SDK 58 docs for the current API.
- Tab screens live in `src/app/(app)/(tabs)/`. Full-screen flows that should cover the tab bar (e.g. `src/app/(app)/plan/`) are Stack screens in `src/app/(app)/`, which also holds the auth guard.
- Never use JavaScript tabs: no `Tabs` from `expo-router`, no `@react-navigation/bottom-tabs`, no custom-built tab bars, and no JS-based top tabs or segmented tab views for primary navigation.
- If native tabs can't do something, tell the user instead of falling back to JS tabs.

## UI conventions

- Design source of truth: `/Users/suniljacob/01-projects/16-wayora` (app-ui-design, auth-ui-design, design-system). Match it; take colors and type scale from the design system and put them in the theme tokens.
- Tabs are Home / Assistant / Trips / Profile, built with native tabs (see above). Trips are created from the "Plan a trip" screen (`/plan`), opened from Home's "Get started".
- Prefer native iOS controls and patterns: SF Symbols (`expo-symbols`), Liquid Glass (`expo-glass-effect`, `@expo/ui`) on iOS 26 with a blur fallback, native sheets, `expo-image`.
- Style with NativeWind `className`. Don't use `StyleSheet.create` unless a native API requires it.
- Support light and dark mode and Dynamic Type; add accessibility labels.
- Every screen needs loading, empty, error and offline states.

## Rules

- **Secrets:** Anthropic, Clerk secret, Neon, ImageKit and Inngest keys are server-only. Only client-safe values use `EXPO_PUBLIC_*`. Never commit `.env.local`; keep `.env.example` updated.
- **AI calls happen only on the server.** Wrap user-provided destination and notes as untrusted data in prompts. Validate all AI output with Zod.
- **Auth and ownership:** every API route verifies the Clerk session and checks that the resource belongs to the user.
- **Validation:** validate all API input with the shared Zod schemas, and return the standard error shape (401, 403, 404, 409, 422, 429).
- **Privacy:** never send trip notes or prompts to Sentry or logs. One exception: in local development only (`NODE_ENV === "development"`), the Assistant's system prompt, messages and replies are attached to its Sentry AI span, to debug answers. Never in production, never for trip generation, never in logs or error reports.
- Don't add a dependency without a reason. Prefer Expo modules over third-party libraries.
- No `any`. Don't silence type or lint errors; fix them.
- Don't add features, refactors or abstractions beyond what the task asks for.
