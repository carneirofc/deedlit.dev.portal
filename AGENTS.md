# deedlit.dev.portal

- This repository is public. No real service, hostname, namespace or network detail in code, dev data, tests or docs; use `example.com` / `example.internal`. The annotation contract (`portal.deedlit.dev/*`, `app.deedlit.dev/expose`) keeps its real names.
- This Next.js version differs from what you may remember. Read the relevant guide in `node_modules/next/dist/docs/` before using one of its APIs.
- Generic reusable UI belongs in `deedlit.dev.ui`, not here. To add a service, annotate its Ingress in `deedlit.dev.infra`.
- Read `src/features/services/README.md` before changing discovery, probing or the dashboard.
- `public/sw.js` is a kill switch for the old site's service worker. Keep it, fetchable without a session.

## Checks

- `pnpm lint`, `pnpm typecheck`, `pnpm test` (needs `openssl`), `pnpm build`.
- Style, formatting, the comment ban and the look are enforced by `biome.jsonc`, `scripts/check-comments.mjs`, `src/styles/tokens.test.ts` and `src/repository.test.ts`. A new rule that can be checked goes there, not here.
- A fix to a security rule or the dashboard logic ships with a test that fails without it.
- There are no browser tests. Check UI changes against a production build (`node .next/standalone/server.js` with `AUTH_SECRET`, `AUTH_URL=http://127.0.0.1:3001` and a provider); health there is always "not probed", so use `pnpm dev:local` for the other states.
- Container, anonymous: `/api/health` and `/login` 200, `/api/portal/services` 401, every other path, unknown ones included, 307 to `/login`. With a session: `/` and `/account` 200, `/login` 307 to `/`.

## Authentication (do not weaken)

- Every route is private unless listed in `src/lib/public-paths.ts`; adding one there needs a reason and a test.
- Keep all three session checks: the proxy, `requireSession()` in the `(portal)` layout and in each page, and `auth()` in every route handler and server action. Layouts are not re-run on client navigation, and a server action is a POST endpoint anyone with its id can call.
- Sign-in is also authorization and fails closed: missing or broken config, an unknown provider, or no allow-list rule means refusal. No fallback between providers.
- The app has no login bypass and must not get one, local development included.
- Never cache authorization in the token. `stillAuthorized()` re-derives it from current config on every `auth()` call; `githubGrant` is evidence, not a verdict, and a token without it is refused. Do not store an `authorized` boolean.
- GitHub org/team membership and IdP group changes are not re-checked until the next sign-in. A session ends after 8h idle and at most 24h after its sign-in; `signedInAt` is written only when `account` is present, so use never extends it, and a token without it is refused.
- There is no server-side session, so signing out clears only that browser's cookie. To revoke at once, change the allow-list or org/team config, or set `PORTAL_SESSIONS_VALID_FROM` to now, which ends every session that began before it. An unreadable value refuses everyone.
- Never persist a provider access token in the JWT. Ask GitHub for `read:org` only when an organization is configured.
- Allow-lists match `token.verifiedEmail` (`email_verified === true`; a missing claim is unverified), never `email`.
- Prefer `login:id` in `AUTH_ALLOWED_GITHUB_USERS`; a freed login can be re-registered by someone else.
- `AUTH_SECRET` is at least 32 characters. `AUTH_TRUST_HOST=true` is required behind Traefik.
- `AUTH_URL` is required in a deployment: without it the origin comes from client-controlled headers, and its `https` scheme turns on secure cookies. Keep it in step with the Ingress host.
- Over https every Auth.js cookie is named `__Host-`, not its default `__Secure-`. Keep it so, for a new cookie too: a sibling host can set a `__Secure-` cookie with `Domain=`, and one planted session chunk, callback URL or PKCE verifier locks everyone out.
- Never pass a raw `callbackUrl` to `redirect()`; use `safeCallbackUrl()`.

## Security (do not weaken)

- Inline scripts take the CSP nonce from `x-nonce`; never allow `unsafe-inline` for scripts. The CSP must be on the request as well as the response, or Next's own scripts are blocked.
- Never add an "insecure TLS" switch to the OIDC, apiserver or probe paths. OIDC issuers must be `https` outside loopback.
- One image, two processes. `src/prober.ts` holds the cluster token and probes; the web process faces the internet. With `PORTAL_PROBER_URL` set the web process only reads the prober, and must never fall back to collecting by itself.
- Only `server/collect.ts` imports discovery and probing, and `server/snapshot.ts` loads it lazily, after ruling the prober out.
- The prober takes nothing from a request, holds no secret and must start without any `AUTH_*` setting. Its modules import each other by relative `.ts` path, so `tsconfig.prober.json` refuses to compile web code into it.
- What the prober answers is untrusted input: `server/parse-snapshot.ts` keeps only known fields, and only `https` addresses.
- Probe targets come from annotations: keep both the validation in `server/discover.ts` and the final URL check in `server/health.ts`.
- The cluster token gets two verbs: `list` on Ingresses and `get` on named Services. Never `list` Services (that is a cluster inventory). Keep the ClusterRole in `deedlit.dev.infra` matched.
- Read services through `server/snapshot.ts`; `server/snapshot-cache.ts` bounds the fan-out in both processes. Call `invalidatePortalSnapshot()` only for a genuine re-probe. Keep its deadlines. Discovery failure is explicit, never an empty list, and only the reason enum reaches the client.
- `/api/health` stays dependency-free.
- Nothing is indexable: keep `robots.txt`, `noindex` and `X-Robots-Tag`.
- Rate limits key on `sessionKey(session)`, or on `clientAddress()` without a session. Trust `CF-Connecting-IP` only when `PORTAL_ALLOW_PUBLIC_EDGE=true`. At the map cap evict the oldest window; never refuse new keys.
- Unless `PORTAL_ALLOW_PUBLIC_EDGE=true`, a request that came through Cloudflare gets a bare 404 before any other work.
- Keep `proxyClientMaxBodySize` in `next.config.ts` at 64kb: the proxy buffers every body, anonymous ones included, and the default of 10 MB lets one client exhaust the memory. It is experimental, so check it still exists on a Next upgrade.
- `next` 16.5.2 is the floor, read from `pnpm-lock.yaml`: older releases have published auth, middleware bypass and denial of service bugs. CI also fails when the locked release is behind the newest patch of its minor, because advisories reach `pnpm audit` late or never.

## Deployment

- CI publishes nothing. The image is built locally and pushed by hand to the deployment's registry, and its digest is pinned in `apps/portal/values-prd.yaml` in `deedlit.dev.infra`, which also decides exposure.
- A merged dependency bump, security fixes included, changes nothing in production until the image is rebuilt, pushed and its new digest pinned there.
- `docs/image.md` says how to refresh each pin in the `Dockerfile`, and how new releases are noticed.
- Keep `pnpm-lock.yaml` multi-platform. A missing platform fails late, in the Tailwind build, with `Cannot find module '../lightningcss.<platform>.node'`.

## Local development

- When the app starts to read a new `AUTH_*` or `PORTAL_*` variable, set it in `scripts/dev-local.mjs` too, blank if unused; otherwise `.env.local` leaks in.
- `dev/demo-snapshot.ts` replaces `server/snapshot.ts` only in the dev-server phase and only with `PORTAL_DEMO_SERVICES=true`. Keep both conditions. Its states match the list in `scripts/dev-local.mjs`.

## Design

- The portal shares its look with the blog, `carneirofc.github.io`: slanted comic panels in three editions, Print, Night and Comic. A change has to work in all three.
- One idea, the watch: a warden keeps the gate and the page is the view from it. Each service is a tower: lit when it answers, a shape in the fog when not probed, broken with a pink flare when down.
- The art is gritty dark fantasy: commanding armoured figures, storm, hard light and shadow. Avoid pale, evenly lit or cute pictures; they turn cartoonish in the Comic edition.
- `scripts/make-plates.py` cuts each scene in `src/art/` from its source picture, once per edition. Plates are cropped by the page, never scaled, so the halftone stays sharp.
- Cyan is a service that answers, lavender is where you are (focus, current page), pink is trouble and nothing else.
- Never import the `@carneirofc/ui` stylesheet: it paints its own page, and its fonts break the CSP.
- The login page is public: its art is fixed and must never reflect real services.
