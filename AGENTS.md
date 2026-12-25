# deedlit.dev.portal

- This repository is public. No real service, hostname, namespace or network detail in code, dev data, tests or docs; use `example.com` / `example.internal`. The annotation contract (`portal.deedlit.dev/*`, `app.deedlit.dev/expose`) keeps its real names.
- No code comments. Use names, structure and known patterns; the comment check enforces it.
- This Next.js version differs from what you may remember. Read the relevant guide in `node_modules/next/dist/docs/` before using one of its APIs, and heed deprecation notices.
- Generic reusable UI belongs in `deedlit.dev.ui`, not here. To add a service, annotate its Ingress in `deedlit.dev.infra`.
- Read `src/features/services/README.md` before changing discovery, probing or the dashboard.
- `public/sw.js` is a kill switch for the old site's service worker. Keep it, fetchable without a session.

## Checks
- `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test` (needs `openssl`), `pnpm build`.
- A fix to a security rule or the dashboard logic ships with a test that fails without it.
- There are no browser tests. Check UI changes against a production build (`node .next/standalone/server.js` with `AUTH_SECRET`, `AUTH_URL=http://127.0.0.1:3001` and a provider); health there is always "not probed", so use `pnpm dev:local` for the other states.
- Container, anonymous: `/api/health` and `/login` 200, `/api/portal/services` 401, every other path, unknown ones included, 307 to `/login`. With a session: `/` and `/account` 200, `/login` 307 to `/`.

## Authentication (do not weaken)
- Every route is private unless listed in `src/lib/public-paths.ts`; adding one there needs a reason and a test.
- Keep all three session checks: the proxy, `requireSession()` in the `(portal)` layout and in each page, and `auth()` in every route handler and server action. Layouts are not re-run on client navigation, and a server action is a POST endpoint anyone with its id can call.
- Sign-in is also authorization and fails closed: missing or broken config, an unknown provider, or no allow-list rule means refusal. No fallback between providers.
- The app has no login bypass and must not get one, local development included.
- Never cache authorization in the token. `stillAuthorized()` re-derives it from current config on every `auth()` call; `githubGrant` is evidence, not a verdict, and a token without it is refused. Do not store an `authorized` boolean.
- GitHub org/team membership and IdP group changes are not re-checked until the next sign-in, and 8h is an idle timeout. To revoke such a member at once, change the allow-list or org/team config, or rotate `AUTH_SECRET`.
- Never persist a provider access token in the JWT.
- Allow-lists match `token.verifiedEmail` (`email_verified === true`; a missing claim is unverified), never `email`.
- Prefer `login:id` in `AUTH_ALLOWED_GITHUB_USERS`; a freed login can be re-registered by someone else.
- `AUTH_SECRET` is at least 32 characters. `AUTH_TRUST_HOST=true` is required behind Traefik.
- `AUTH_URL` is required in a deployment: without it the origin comes from client-controlled headers, and its `https` scheme turns on secure cookies. Keep it in step with the Ingress host.
- Never pass a raw `callbackUrl` to `redirect()`; use `safeCallbackUrl()`.

## Security (do not weaken)
- Inline scripts take the CSP nonce from `x-nonce`; never allow `unsafe-inline` for scripts. The CSP must be on the request as well as the response, or Next's own scripts are blocked.
- Never add an "insecure TLS" switch to the OIDC, apiserver or probe paths. OIDC issuers must be `https` outside loopback.
- Probe targets come from annotations: keep both the validation in `server/discover.ts` and the final URL check in `server/health.ts`.
- The cluster token gets two verbs: `list` on Ingresses and `get` on named Services. Never `list` Services (that is a cluster inventory). Keep the ClusterRole in `deedlit.dev.infra` matched.
- Anyone able to create a labelled Ingress on a `PORTAL_ALLOWED_HOST_SUFFIXES` host can publish a card.
- Read services through `server/snapshot.ts`, which bounds fan-out; call `invalidatePortalSnapshot()` only for a genuine re-probe. Keep its deadlines. Discovery failure is explicit, never an empty list, and only the reason enum reaches the client.
- `/api/health` stays dependency-free.
- Nothing is indexable: keep `robots.txt`, `noindex` and `X-Robots-Tag`.
- Rate limits key on `sessionKey(session)`, or on `clientAddress()` without a session. Trust `CF-Connecting-IP` only when `PORTAL_ALLOW_PUBLIC_EDGE=true`. At the map cap evict the oldest window; never refuse new keys.
- Unless `PORTAL_ALLOW_PUBLIC_EDGE=true`, a request that came through Cloudflare gets a bare 404 before any other work.
- Keep `next` on a patched release (16.3.0 or later); older ones have auth and middleware bypass CVEs that defeat the session boundary.

## Deployment
- CI publishes nothing. The image is built locally and pushed by hand to the deployment's registry, and its digest is pinned in `apps/portal/values-prd.yaml` in `deedlit.dev.infra`, which also decides exposure.
- Every image stage is Ubuntu 26.04 pinned by digest, no Debian base. The `Dockerfile` header says how to refresh each pin. Keep `USER 1001:1001` numeric for `runAsNonRoot`.
- Bump `packageManager` together with `PNPM_VERSION` and `PNPM_SHA512` in the `Dockerfile`.
- Keep `pnpm-lock.yaml` multi-platform. A missing platform fails late, in the Tailwind build, with `Cannot find module '../lightningcss.<platform>.node'`.
- Every exception in `.trivyignore.yaml` carries an `expired_at`.

## Local development
- When the app starts to read a new `AUTH_*` or `PORTAL_*` variable, set it in `scripts/dev-local.mjs` too, blank if unused; otherwise `.env.local` leaks in.
- `dev/demo-snapshot.ts` replaces `server/snapshot.ts` only in the dev-server phase and only with `PORTAL_DEMO_SERVICES=true`. Keep both conditions. Its states match the list in `scripts/dev-local.mjs`.

## Design
- One idea, the watch: the portal is a gatehouse and the page is the view from it. Each service is a tower: lit when it answers, a shape in the fog when not probed, broken with a pink flare when down. Login is the gate from outside; account, not-found and error pages are views of the same land.
- Each accent has one job: cyan is a service that answers, lavender is where you are (focus, current page), pink is trouble. Never use pink for decoration.
- No rounded cards, glass, glows or decorative gradients. Use `slant` and `slab` for cut shapes, `on-pink` and `on-lavender` to repaint a subtree, `buttonClass()` for buttons.
- Colours live only in `src/styles/tokens.css`. Add each new text or control pair to `tokens.test.ts`; browser checkers cannot see fills on pseudo-elements.
- Never import the `@carneirofc/ui` stylesheet: it paints its own page, and its fonts break the CSP.
- Type: Grenze for names and headings, M PLUS 1 for text, M PLUS 1 Code for hosts and timings.
- Motion is CSS, short, tied to an event, and under `prefers-reduced-motion: no-preference`.
- The login page is public: its glimpse through the gate is a fixed drawing and must never reflect real services.
