# deedlit.dev.portal — Copilot Instructions

## What This Package Owns
A private Next.js service portal: the signed-in services dashboard (`/`), the account page (`/account`), sign-in (`/login`) and the JSON view at `/api/portal/services`. There is no public content — every route needs a session except the allow-list in `src/lib/public-paths.ts`.

## Architecture
- App Router in `src/app/`. Signed-in pages live in the `(portal)` route group; its `layout.tsx` is the server-side session check and renders the shell.
- Default to Server Components. Add `"use client"` only when state, effects, browser APIs, or direct event handling require it.
- Features under `src/features/<feature>/` (today only `services`); shared shell components in `src/components/`; cross-feature utilities in `src/lib/`. Use the `@/` alias.

## Security Rules (do not weaken)
- New routes are private by default. Making one public means adding it to `src/lib/public-paths.ts` with a reason and a test.
- Every page calls `requireSession()`; every route handler and server action calls `auth()` and refuses without a session. Never rely on the proxy or a layout alone.
- Never pass a raw `callbackUrl` to `redirect()` — use `safeCallbackUrl()`.
- Inline scripts take the CSP nonce from `x-nonce`; never relax the CSP.

## Shared UI Rules
- The portal has its own look; read Design in `AGENTS.md` first. Colours come from `src/styles/tokens.css`, shapes from `src/styles/shapes.css`, buttons from `buttonClass()`.
- `@carneirofc/ui`'s stylesheet is not loaded, so its styled components will not look right here. Generic controls still belong in `deedlit.dev.ui`.

## Testing And Verification
- This repository is public: only invented services on example hosts, in code, tests and docs.
- `pnpm test` (Vitest) covers the security-critical rules and the dashboard summary logic; a fix to any of them ships with a test.
- `pnpm lint` (Biome), `pnpm exec tsc --noEmit`, `pnpm build`.

## Change Boundaries
- Service listings are cluster data: to add a service, annotate its Ingress in `deedlit.dev.infra`, not here.
