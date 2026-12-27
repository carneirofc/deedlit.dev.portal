# deedlit.dev.portal

[![Portal image](https://github.com/carneirofc/deedlit.dev.portal/actions/workflows/portal.yml/badge.svg?branch=master)](https://github.com/carneirofc/deedlit.dev.portal/actions/workflows/portal.yml)
![Next.js 16](https://img.shields.io/badge/Next.js%2016-000000?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)

The gate to the deedlit.dev cluster: a signed-in dashboard of every service it
publishes, with live in-cluster health. Sign-in is GitHub OAuth, a generic OIDC
issuer, or both, each with an allow-list.

![The services page in the Night edition: "1 down" beside a horned warden in armour and a skyline of lit towers with one broken in pink, above the search and the list of services](docs/screenshots/services-night.webp)

The people and services in these pictures are invented.

| Route                  | What it is                                               |
| ---------------------- | -------------------------------------------------------- |
| `/`                    | Services: the skyline, search, health filter, down first |
| `/account`             | Who you are signed in as, and which rule let you in      |
| `/login`               | Sign-in (public)                                         |
| `/api/portal/services` | The dashboard data as JSON                               |
| `/api/health`          | Liveness and readiness (public)                          |

One image runs two processes. The web server (`server.js`) serves these routes.
The prober (`prober/prober.js`) finds the services and checks their health, so the
process that faces the internet needs neither the cluster token nor a way to
reach what it lists. Without `PORTAL_PROBER_URL` the web server does both.

Services are not listed in code: a labelled Ingress becomes a card. See
[the services feature](src/features/services/README.md).

## Screenshots

|                                                                                                                             |                                                                                                                                                                 |
| --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ![Sign-in page: "Who goes there?" and one sign-in button, over a warden at an icy gate](docs/screenshots/sign-in.webp)      | ![Account page: the signed-in name, the allow-list that let it in and how the session works](docs/screenshots/account.webp)                                     |
| ![The services page in the light Print edition, with halftone art in black and white](docs/screenshots/services-print.webp) | <img src="docs/screenshots/services-phone.webp" width="260" alt="The services page on a phone: the summary, skyline, search and filters stacked in one column"> |

`node scripts/screenshots.mjs` takes them again from the local mode below. It needs
Chromium; set `CHROMIUM` if it is not on the path under that name.

## Development

```bash
pnpm install
pnpm dev:local
```

`pnpm dev:local` needs no configuration. It serves the portal on
<http://localhost:3001> with a local sign-in and made-up services:

- _Local Keeper_ is on the allow-list. _Local Stranger_ is not, and shows the refusal.
- <http://localhost:3019> switches what the portal shows: services down, none at
  all, discovery failing, slow, crashed.

To use real providers instead, copy `.env.example` to `.env.local`, fill it in
and run `pnpm dev`.

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
docker build -t portal .
```

After `pnpm build`, run both processes as a deployment does:

```bash
PORT=3002 HOSTNAME=127.0.0.1 node .next/standalone/prober/prober.js
PORT=3001 HOSTNAME=127.0.0.1 PORTAL_PROBER_URL=http://127.0.0.1:3002 \
  AUTH_URL=http://127.0.0.1:3001 AUTH_SECRET="$(openssl rand -base64 32)" \
  node .next/standalone/server.js
```

Add a provider from `.env.example` to the second one to sign in.

## Keyboard

| Key           | Does                                                           |
| ------------- | -------------------------------------------------------------- |
| `/`           | Focuses the search                                             |
| `Enter`       | In the search, opens the marked best match; on a row, opens it |
| Arrows        | Move between services; up from the first returns to the search |
| `Home`, `End` | First and last service                                         |
| `Esc`         | On a row, back to the search; in the search, clears it         |

## More

- [AGENTS.md](AGENTS.md): auth, security, deployment and design rules
- [docs/image.md](docs/image.md): refreshing the container's pins and the vendored UI package
