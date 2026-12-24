# Services Feature

Powers `/`, the signed-in page listing the cluster's services and their health.
Discovery and probing are server-side and arrive as props. The board is one
client component tree, for the search, the filter, the keyboard, the clipboard
and the link between a row and its tower.

## Structure

| Path                             | Role                                                         |
| -------------------------------- | ------------------------------------------------------------ |
| `server/discover.ts`             | Lists services from the Kubernetes API                       |
| `server/health.ts`               | Probes each service in-cluster                               |
| `server/snapshot.ts`             | Shared 15s snapshot; bounds the probe fan-out                |
| `lib/summary.ts`                 | Counts, median latency, category grouping, filtering         |
| `lib/board.ts`                   | Section order, the headline sentence, what Enter opens       |
| `lib/keyboard.ts`                | Arrow-key movement as geometry, the `/` shortcut             |
| `lib/copy-feedback.ts`           | Clipboard result and its message                             |
| `hooks/use-board-keys.ts`        | Binds the keyboard rules to focus                            |
| `hooks/use-copy-feedback.ts`     | One copy result at a time, cleared by a timer                |
| `components/ServicesBoard.tsx`   | Holds the state; composes everything below                   |
| `components/BoardScene.tsx`      | The view and its caption: headline, freshness, refresh       |
| `components/Skyline.tsx`         | One tower per service                                        |
| `components/BoardToolbar.tsx`    | Search and health filter                                     |
| `components/ServiceSection.tsx`  | A titled group of rows, or the pink tiles for down services  |
| `components/ServiceRow.tsx`      | One service: name, health, host, namespace, copy buttons     |
| `components/ServiceLinks.tsx`    | A row's extra addresses (`portal.deedlit.dev/links`)         |
| `components/BoardSkeleton.tsx`   | The same scene while discovery and probing run               |
| `data/local-services.ts`         | Invented services for development without a cluster          |
| `types.ts`                       | Shared types and the annotation contract                     |

## Rules of the page

- **Down comes first.** `splitBoard()` lifts down services out of their category
  into a section above everything else. Up to six are solid tiles; more become
  rows, because the headline and the skyline already say it. When nothing that
  was probed answers, the headline points at the shared cause.
- **Failing discovery outranks down**, since every status on the page is then old.
- **State is never colour alone**: it is also words in the row ("14 ms",
  "HTTP 502", "not probed") and a different drawing in the skyline.
- **The skyline is a second view, not a second control.** It is `aria-hidden`
  and out of the tab order; anything it shows must also be in the list. Towers
  stay in category order whatever their state, so each keeps its place.
- **Focus is the selection.** `/` goes to the search, arrows move real focus
  between row links, Enter opens. In the search box Enter opens the best match
  on the name, and does nothing while the box is empty.

## Where the list comes from

Nothing is hard-coded. `discoverServices()` lists Ingress objects labelled
`app.deedlit.dev/expose=true` through the Kubernetes API, authenticating with
the pod's projected ServiceAccount token and pinning the cluster CA. Display
metadata comes from `portal.deedlit.dev/*` annotations on each Ingress, so
adding a service is a values change in `deedlit.dev.infra`, never a change
here. The contract is defined in `types.ts` (`PORTAL_ANNOTATIONS`) and
documented in that repo's `apps/README.md`.

Outside the cluster there is no token, so `data/local-services.ts` is used
instead and the feature stays developable on a laptop. Everything in it is
invented, on `example.com` and `example.internal`: this repository is public, so
never list a real service, host or namespace here, in a test or in these docs.

## What the portal is allowed to read

Two verbs, both read-only, and nothing else:

| Call                                                      | Verb                | Why                            |
| --------------------------------------------------------- | ------------------- | ------------------------------ |
| `GET /apis/networking.k8s.io/v1/ingresses?labelSelector=…` | `list` on ingresses | the exposed service list       |
| `GET /api/v1/namespaces/{ns}/services/{name}`              | `get` on services   | resolve a *named* backend port |

The Service reads are by name, only for backends an exposed Ingress already
points at, and only when the backend port is a name rather than a number. That
is a deliberate choice over the one-line `GET /api/v1/services`: listing needs
`list` on Services cluster-wide, which hands anyone who reaches this token an
inventory of every workload, port and Service annotation in the cluster. `get`
on a name the operator already published discloses nothing new. Annotate
`portal.deedlit.dev/health-port` and even that read disappears.

The matching RBAC in `deedlit.dev.infra` should stay exactly this narrow — no
`watch`, no Pods, Secrets, ConfigMaps or Endpoints, no write verbs:

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata:
  name: portal-discovery
rules:
  - apiGroups: ["networking.k8s.io"]
    resources: ["ingresses"]
    verbs: ["list"]
  - apiGroups: [""]
    resources: ["services"]
    verbs: ["get"]
```

The pod's projected ServiceAccount token is the only credential involved; it is
read from disk per call, so rotation is picked up without a restart, and it is
never forwarded anywhere — the health probes go out unauthenticated.

## How health is checked

`checkServices()` probes `http://<service>.<namespace>.svc.cluster.local:<port><path>`
— the Ingress's **backing Service**, not the public hostname.

This matters. The previous implementation ran `fetch(url, {mode: "cors"})` from
the browser, which could never work: none of these services send CORS headers,
so every check failed and every card rendered "unreachable" no matter what was
actually running. Probing server-to-server removes CORS from the picture
entirely, and probing in-cluster means the result reflects the service rather
than the Cloudflare tunnel, DNS and certificate in front of it.

Anything answering below HTTP 500 counts as up — a registry replying `401` is
serving, which is the question being asked. Probes run concurrently with a 3s
timeout, so one dead service costs one timeout rather than N. Only the status
line is used; the response body is cancelled, never buffered.

Discovery and probing sit behind `server/snapshot.ts`, a 15-second per-process
snapshot with in-flight coalescing. Rendering the dashboard costs one apiserver
list plus one probe per service, so without it a signed-in user holding F5
would turn one session into continuous traffic against every service in the
cluster. Authentication is no defence there — the portal's entire audience is
authenticated. The refresh button calls `invalidatePortalSnapshot()` first, so
an explicit refresh is still a real one — unless it is over its limit, in which
case the page re-renders from cache and says so.

## When discovery fails

Coalescing means every reader waits on the same collection, so it has to end.
Each apiserver call has a hard 6s deadline (the socket-idle timeout alone is
not one — a peer trickling bytes would never trip it) and settles on every
response-stream failure (`error`, `aborted`, a `close` before `end`). The whole
collection is raced against a 16s ceiling on top of that.

A failure is never shown as "no services". `discoverServices()` returns
`{ ok: false, reason }` with `reason` one of `unauthenticated` (401), `rbac`
(403), `unreachable` (thrown, timed out, any other status) or
`invalid-response` (unparseable body). The snapshot then serves the last good
list with `degraded` set — the page shows a banner with the reason and how old
the list is — and caches the failure for 5s so a broken apiserver is not
hammered. With no earlier list, `/api/portal/services` returns **503**; with
one, it returns 200 plus `degraded`. Only the enum leaves the server.

An RBAC regression therefore reads as "permission denied", not as a missing
label. Fix the ClusterRole back to the two verbs listed above — never widen it.

## Adding a service

Do it in `deedlit.dev.infra`, in the owning chart's `values.yaml`:

```yaml
ingress:
  portal:
    expose: true
  annotations:
    portal.deedlit.dev/name: Image Registry
    portal.deedlit.dev/category: ops
    portal.deedlit.dev/icon: registry
    portal.deedlit.dev/health-path: /v2/
```

### Card links: `path` and `links`

A card's title links to `https://<host>` unless the Ingress says otherwise.
Two optional annotations cover services whose bare host is not the useful
address, or that have more than one address worth showing:

- `portal.deedlit.dev/path`: a path appended to the host for the main link.
  An identity provider often needs it: if its public Ingress routes only the
  realm paths, the bare host is a 404 by design.
- `portal.deedlit.dev/links`: a JSON array of `{ "label", "url" }`, rendered
  under the card with open and copy buttons (`components/ServiceLinks.tsx`). A
  `url` is either a path on the card's host or an `https://` URL on an allowed
  host.

```yaml
    portal.deedlit.dev/path: /realms/home/account
    portal.deedlit.dev/links: >-
      [{"label": "OIDC issuer", "url": "/realms/home"},
       {"label": "Admin console", "url": "https://id-admin.example.com/admin/"}]
```

Both are validated in `server/discover.ts`. A bad `path` falls back to the bare
host. A bad link entry (no label, a non-`https` scheme, credentials, an
explicit port, or a host outside `PORTAL_ALLOWED_HOST_SUFFIXES`) is dropped and
logged, and malformed JSON drops them all. Labels are capped at 48 characters
with control characters stripped, and a card shows at most 8 links.

To add a new **icon**, extend `ServiceIcon` and `SERVICE_ICONS` in `types.ts`
and add the glyph to `ServiceGlyph.tsx`. Unknown values fall back to `generic`
rather than rendering an empty card.

## Who can publish a card

Discovery lists labelled Ingresses **cluster-wide**, and every field on a card
comes from the Ingress. So the assumption, stated explicitly: *every principal
able to create a labelled Ingress on an allowed host is trusted to publish to
the portal.* Three things narrow what that principal can do:

- Only hosts under `PORTAL_ALLOWED_HOST_SUFFIXES` (default `deedlit.dev`,
  matched on a label boundary, wildcards refused) become cards, so a card
  cannot point off-domain. Extra card links (`portal.deedlit.dev/links`) are
  held to the same list.
- Two Ingresses claiming one host produce one card (the first listed); the
  collision is logged with both namespaces.
- Each card shows its namespace, so one that does not belong is visible.

If anyone other than the operator can create Ingresses (CI tokens, shared
namespaces, operators generating Ingresses), restrict discovery to a namespace
allow-list: a `PORTAL_DISCOVERY_NAMESPACES` setting that fails closed when
unset, one namespaced list call per entry, and per-namespace `Role`s in
`deedlit.dev.infra` in place of the ClusterRole, so the token cannot read
Ingresses anywhere else.

## Security notes

Annotations are operator-supplied input, so the probe target is never built
from a raw annotation. Namespace and service names are validated as DNS labels,
the port is range-checked, the path must be a simple absolute path, and
`health.ts` re-verifies the final URL before any request goes out: plain HTTP,
no credentials in the URL, and a host matching `<service>.<namespace>
.svc.cluster.local` exactly. The exact match matters — a suffix test would also
admit `evil.attacker-controlled.example.svc.cluster.local`, a name whose owner
decides where it resolves. Redirects are not followed. Together that is what
stops a hostile annotation from turning the portal into an SSRF proxy.

Apiserver responses are capped at 2 MiB and named-port lookups at 32 per
refresh, so neither a surprising response nor an unexpectedly large exposed set
can be turned into memory pressure on the pod.

`/api/portal/services` is limited to 30 requests a minute and the refresh
action to 10, both keyed on the session identity rather than on a header — see
`src/lib/rate-limit.ts`. Over the limit the API returns 429 with `Retry-After`;
refresh degrades to a cache-backed re-render rather than an error.

## Transport

The apiserver call carries the ServiceAccount token, so it verifies against the
cluster CA from the projected volume (not the system trust store), floors at
TLS 1.2, and has no configuration switch that disables any of it — the escape
hatch is what gets used at 3am.

The health probes are plain HTTP on purpose. They carry no credential, send no
cookie, do not follow redirects and read only the status line, so an on-path
attacker inside the cluster gains nothing but the ability to lie about whether
a service is up. If that becomes part of the threat model, the answer is a
service mesh or a NetworkPolicy restricting this pod's egress — not TLS bolted
onto the prober, which would need a trust anchor per service.
