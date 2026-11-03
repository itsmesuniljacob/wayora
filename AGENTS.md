# Wayora — AI trip planner (Expo / React Native, iOS only)

`PLAN.md` is the source of truth for scope, data model, phases and assumptions. Read it before starting a feature, and tick items off as they are completed. Don't build anything listed under "Out of v1".

## Stack

- Expo SDK 58, React Native 0.88, React 19, React Compiler, TypeScript (strict)
- Expo Router (native tabs + stacks); routes and API routes live in `src/app/`
- NativeWind v4 + Tailwind 3 (`global.css`, `tailwind.config.js`)
- **Navigation:** native tabs only (see "Native tabs" below). Never JavaScript tabs.
- **Auth:** Clerk (Apple, Google, email code; no passwords)
- **Database:** Postgres hosted on Neon (serverless driver), accessed through Drizzle ORM. Schema and migrations are managed with Drizzle; no raw SQL outside migrations.
- **Image optimization:** ImageKit (URL-based transforms: `w`, `h`, `q-auto`, `f-auto`). Cover photos come from Pexels and are uploaded to ImageKit.
- **Background jobs:** Inngest. Long-running work such as trip generation never runs inside an API route.
- **Error tracking and monitoring:** Sentry (app, API routes, Inngest functions)
- **AI:** Claude via the Anthropic SDK (server-side only)
- **Maps:** Apple Maps via `expo-maps` (no Google Maps Platform APIs)
- **Data fetching:** TanStack Query (persisted cache)
- Package manager: npm

## Platform

- **iOS only**, iOS 18+ minimum, dev build (`npx expo run:ios`). Expo Go won't work. No Android or web work.
- Local dev only for v1: no deploys, no EAS builds.

## Commands

```bash
npx expo install <package>  # ALWAYS use for app deps — resolves SDK-compatible versions
npm install <package>       # server-only packages only (Drizzle, Neon, Inngest, Anthropic SDK, Zod, ImageKit)
npx expo start              # dev server + API routes
npx expo run:ios            # dev build
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency/config issues
```

Run lint and typecheck before declaring any task done.

**Never run the app yourself.** The dev server is already running in a separate terminal. Don't run `npx expo start`, `npx expo run:ios`, or any other command that launches or restarts the app or dev server. If a change needs a restart or a rebuild, tell the user instead.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. Before writing code that touches an Expo, EAS, or React Native API:

1. Check the `expo` major version in `package.json` (currently 58).
2. Fetch the matching docs: `https://docs.expo.dev/versions/v58.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt and follow its links. Never answer from memory.

The same goes for Clerk, Inngest, Drizzle, Neon, ImageKit and Sentry: read current docs before integrating.

## Project structure

- `src/app/` — routes only (`_layout.tsx` = navigators, `api/**+api.ts` = API routes)
- `src/server/` — server-only code (db, repositories, Inngest, Claude, Pexels). Never import it from client code.
- `src/components/`, `src/hooks/`, `src/lib/` — client code
- `src/shared/` — Zod schemas and types used by both app and server
- Import alias: `@/*` → `src/*`
- `ios/` is generated (CNG). Never hand-edit it. Configure native behavior in `app.json` and config plugins.

## Native tabs (non-negotiable)

- The app's tab bar is **always native**: use Expo Router's native tabs (`expo-router/unstable-native-tabs`, `NativeTabs`). Check the SDK 58 docs for the current API.
- Never use JavaScript tabs: no `Tabs` from `expo-router`, no `@react-navigation/bottom-tabs`, no custom-built tab bars, and no JS-based top tabs or segmented tab views for primary navigation.
- If native tabs can't do something, tell the user instead of falling back to JS tabs.

## UI conventions

- Design source of truth: `/Users/suniljacob/01-projects/16-wayora` (app-ui-design, auth-ui-design, design-system). Match it; take colors and type scale from the design system and put them in the theme tokens.
- Tabs are Trips / Create / Profile, built with native tabs (see above).
- Prefer native iOS controls and patterns: SF Symbols (`expo-symbols`), Liquid Glass (`expo-glass-effect`, `@expo/ui`) on iOS 26 with a blur fallback, native sheets, `expo-image`.
- Style with NativeWind `className`. Don't use `StyleSheet.create` unless a native API requires it.
- Support light and dark mode and Dynamic Type; add accessibility labels.
- Every screen needs loading, empty, error and offline states.

## Rules

- **Secrets:** Anthropic, Clerk secret, Neon, ImageKit and Inngest keys are server-only. Only client-safe values use `EXPO_PUBLIC_*`. Never commit `.env.local`; keep `.env.example` updated.
- **AI calls happen only on the server.** Wrap user-provided destination and notes as untrusted data in prompts. Validate all AI output with Zod.
- **Auth and ownership:** every API route verifies the Clerk session and checks that the resource belongs to the user.
- **Validation:** validate all API input with the shared Zod schemas, and return the standard error shape (401, 403, 404, 409, 422, 429).
- **Privacy:** never send trip notes or prompts to Sentry or logs.
- Don't add a dependency without a reason. Prefer Expo modules over third-party libraries.
- No `any`. Don't silence type or lint errors; fix them.
- Don't add features, refactors or abstractions beyond what the task asks for.
