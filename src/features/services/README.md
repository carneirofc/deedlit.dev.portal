# Services

Powers `/`. Discovery and probing run on the server and arrive as props; the
board is one client tree.

## Rules of the page

- **Down comes first**, above every category. Up to six are solid panels, more
  become rows. When nothing that was probed answers, the headline points at the
  shared cause.
- **Failing discovery outranks down**, since every status on the page is then old.
- **State is never colour alone**: it is also words in the row and a different
  drawing in the skyline.
- **The skyline is a second view, not a second control.** It is `aria-hidden`, so
  anything it shows must also be in the list. Towers keep their place whatever
  their state.
- **Focus is the selection.** Arrows move real focus between row links.

## Discovery

`server/discover.ts` lists Ingresses labelled `app.deedlit.dev/expose=true`,
cluster-wide, with the pod's ServiceAccount token and the cluster CA. Everything
on a card comes from `portal.deedlit.dev/*` annotations:

```yaml
metadata:
  labels:
    app.deedlit.dev/expose: "true"
  annotations:
    portal.deedlit.dev/name: Identity
    portal.deedlit.dev/category: auth
    portal.deedlit.dev/icon: idp
    portal.deedlit.dev/health-path: /healthz
    portal.deedlit.dev/path: /realms/home/account
    portal.deedlit.dev/links: >-
      [{"label": "Admin console", "url": "https://id-admin.example.com/admin/"}]
```

- `PORTAL_ANNOTATIONS` in `types.ts` is the full contract. A new icon goes in
  `SERVICE_ICONS` there and in `components/ServiceGlyph.tsx`; unknown values fall
  back to `generic`.
- `path` is for a service whose bare host is not the useful address. `links` adds
  up to 8 more, each a path on the same host or an `https` URL on an allowed one.
  A bad `path` falls back to the host; a bad link is dropped and logged.
- Without a cluster, the invented list in `data/local-services.ts` is used.

The token needs `list` on Ingresses and `get` on Services, nothing else. A
Service is read by name, only when an exposed backend names its port;
`portal.deedlit.dev/health-port` avoids even that. A permission error means the
ClusterRole lost one of the two: restore it, do not widen it.

**Anyone who can create a labelled Ingress on an allowed host can publish a
card.** `PORTAL_ALLOWED_HOST_SUFFIXES` limits the hosts, two Ingresses on one
host give one card and a log line, and each card shows its namespace. If anyone
but the operator can create Ingresses, restrict discovery to a namespace
allow-list that fails closed, with a Role per namespace in place of the
ClusterRole.

## Health

`server/health.ts` probes `http://<service>.<namespace>.svc.cluster.local:<port><path>`,
the backing Service, so the result does not depend on the tunnel, DNS or
certificate in front of it. Below HTTP 500 is up: a registry replying 401 is
serving.

The target comes from annotations, so it is an SSRF risk. Names must be DNS
labels, the port is range-checked, the path is simple and absolute, and the final
URL is checked again with an exact host match; a suffix match would admit names
whose owner decides where they resolve. Redirects are not followed.

Probes are plain HTTP: they carry no credential and read only the status line, so
someone on the path can only lie about whether a service is up. If that matters,
add a mesh or a NetworkPolicy, not TLS in the prober.

## The prober

`src/prober.ts` runs the two sections above as a process of its own, from the
same image: `node prober/prober.js`. It is for a portal that faces the internet.
The prober then has the ServiceAccount token and the way to every service; the
web process has neither.

| It serves       | Answer                                                     |
| --------------- | ---------------------------------------------------------- |
| `GET /snapshot` | The board data as JSON, 200 even when discovery is failing |
| `GET /healthz`  | Liveness and readiness, without touching the cluster       |

Any other path is 404, a query string included, and any other method is 405.
Nothing in a request changes what is probed. It has no sign-in, so only the web
process may reach it: that is the job of a NetworkPolicy.

| Setting                        | Read by    | Default                                       |
| ------------------------------ | ---------- | --------------------------------------------- |
| `PORTAL_PROBER_URL`            | the web    | unset: the web process collects by itself     |
| `PORTAL_ALLOWED_HOST_SUFFIXES` | the prober | as without a prober; the web stops reading it |
| `PORT`, `HOSTNAME`             | both       | `3001`, `0.0.0.0`                             |

The web process reads `<PORTAL_PROBER_URL>/snapshot` within 10 s and 1 MiB, follows
no redirect and checks every field. If that fails, or the setting is not an
address, the board shows its degraded state with the reason `prober-unavailable`.
It never collects by itself instead.

## Snapshot

`server/snapshot-cache.ts` shares one result for 15 seconds and coalesces
requests, so a signed-in user holding F5 does not become traffic against every
service. The refresh button invalidates it, within its rate limit.

With a prober, each process keeps such a cache. A status can then be up to 30
seconds old, and the refresh button drops only the web copy, so it can show a
check up to 15 seconds old.

The probe address is dropped once a service has been probed: `BoardApp` has no
`probeUrl`, so neither the page nor the API can hand an in-cluster address to the
browser.

| Bound                  | Value                                           |
| ---------------------- | ----------------------------------------------- |
| Probe                  | 3 s, all concurrent                             |
| Apiserver call         | 6 s in total, not idle time                     |
| Whole collection       | 16 s                                            |
| Apiserver response     | 2 MiB                                           |
| Named-port lookups     | 32 per refresh                                  |
| Prober answer          | 10 s and 1 MiB                                  |
| `/api/portal/services` | 30 requests a minute per session, then 429      |
| Refresh                | 10 a minute per session, then served from cache |

When discovery fails, the last good list is served with `degraded` set and the
failure is cached for 5 s. With no earlier list the API returns 503. The reason
is `unauthenticated`, `rbac`, `unreachable`, `invalid-response` or
`prober-unavailable`; nothing else about the failure leaves the server.
