# deedlit.dev.portal

Private service portal for the deedlit.dev cluster: a signed-in dashboard of
every service the cluster publishes, with live in-cluster health, plus an
account page that shows who you are signed in as and why you were let in.
Sign-in is GitHub OAuth and/or a generic OIDC issuer, both allow-listed.

Deployed by `deedlit.dev.infra`, which owns the host and how it is exposed.
**Every route requires a session** except `/login`, `/api/auth/*`,
`/api/health` and `/robots.txt` (`src/lib/public-paths.ts`).
A request that arrives through Cloudflare gets a 404 on every path unless
`PORTAL_ALLOW_PUBLIC_EDGE=true` (`src/lib/edge.ts`), and every request without a session counts against a per-client budget of
120 a minute, IPv6 clients per /64.

| Route                       | What it is                                                     |
| --------------------------- | -------------------------------------------------------------- |
| `/`                         | Services: the skyline, search, health filter, down first       |
| `/account`                  | Identity, provider, account id, which rule granted access      |
| `/login`                    | Sign-in (public)                                               |
| `/api/portal/services`      | The dashboard data as JSON (session required, 30 req/min)      |
| `/api/health`               | Liveness/readiness (public, dependency-free)                   |
| `/portal`                   | 308 → `/` (old bookmarks)                                      |

The services list is not code: an Ingress labelled
`app.deedlit.dev/expose=true` with `portal.deedlit.dev/*` annotations becomes
a card. See `src/features/services/README.md`.

The look is one idea, the view from a gatehouse, described under Design in
`AGENTS.md`. The shared component library `@carneirofc/ui` (source:
`carneirofc/deedlit.dev.ui`) is **vendored** as a packed tarball in `vendor/`
and referenced with a `file:` dependency, so installs and image builds need no
GitHub Packages token.

## Development

Uses pnpm, at the version pinned by `packageManager` in `package.json`.

```bash
pnpm install    # no registry token needed
pnpm dev:local  # http://localhost:3001 with a local sign-in and made-up services
pnpm dev        # the same port, with the providers in .env.local
```

### Without GitHub or the cluster

`pnpm dev:local` needs no configuration and ignores the sign-in settings in
`.env.local`. Next to the portal it starts a small OpenID Connect issuer on
<http://localhost:3019>, and both listen on loopback only.

- **Sign in** as _Local Keeper_, who is on the allow-list. _Local Stranger_ is
  not, and shows the refusal.
- **Switch what the portal shows** (services down, none at all, discovery
  failing, slow, crashed) at <http://localhost:3019>, or through the _Demo
  States_ service in the list.
- `Ctrl+C` stops both. The secrets live only as long as the process, so a
  restart signs you out.

Cookies ignore the port, so signing in here replaces the session of another
copy of the portal open on `localhost`.

### With real providers

Copy `.env.example` to `.env.local` and fill in the auth provider(s) you want
to test against. Outside a cluster there is no ServiceAccount token, so the
page falls back to the invented list in
`src/features/services/data/local-services.ts` (every one "not probed").

### Keyboard

| Key           | Does                                                              |
| ------------- | ----------------------------------------------------------------- |
| `/`           | Focuses the search                                                |
| `Enter`       | In the search, opens the marked best match; on a row, opens it    |
| Arrows        | Move between services; up from the first returns to the search    |
| `Home`, `End` | First and last service                                            |
| `Esc`         | On a row, back to the search; in the search, clears it            |

```bash
pnpm test            # vitest: auth, redirects, public paths, discovery, CSP, …
pnpm lint            # biome, then the comment check
pnpm exec tsc --noEmit
```

### Updating `@carneirofc/ui`

Build the tarball from a release tag the same way `publish-ui.yml` does, then
swap it in:

```bash
cd ../deedlit.dev.ui
git worktree add --detach /tmp/ui vX.Y.Z && cd /tmp/ui
npm ci --ignore-scripts
npm version X.Y.Z --workspace @carneirofc/ui --no-git-tag-version --allow-same-version
npm run build:ui
npm pack --workspace @carneirofc/ui --pack-destination <portal>/vendor
cd <portal>
git rm vendor/carneirofc-ui-<old>.tgz
# point package.json at file:vendor/carneirofc-ui-X.Y.Z.tgz
pnpm install  # refreshes the integrity hash in pnpm-lock.yaml
```

Release tags newer than v1.2.0 use pnpm (`pnpm --filter @carneirofc/ui
build` and `pnpm pack`). The steps are otherwise the same.

## Build & container

```bash
pnpm build
docker build -t portal .
```

See `AGENTS.md` for the auth, security and deployment rules.
