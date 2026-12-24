import { cookies } from "next/headers";
import { localServiceApps } from "@/features/services/data/local-services";
import type { PortalSnapshot } from "@/features/services/server/snapshot";
import {
  type LocalServiceApp,
  SERVICE_CATEGORIES,
  SERVICE_ICONS,
  type ServiceHealth
} from "@/features/services/types";

/**
 * Stands in for `features/services/server/snapshot.ts` under `pnpm dev:local`
 * (aliased in `next.config.ts`, dev server only). The state comes from a cookie
 * that the page on port 3019 sets; the names match `scripts/dev-local.mjs`.
 */

/** A way back to the switcher from the portal itself, as the first service. */
const SWITCHER: LocalServiceApp = {
  id: "demo-switcher",
  name: "Demo States",
  host: "localhost:3019",
  url: "http://localhost:3019/",
  description: "Choose which made-up services this page shows.",
  category: "ops",
  icon: "generic",
  order: 0
};

const NAMES = ["Lantern", "Harbor", "Quill", "Anvil", "Orchard", "Beacon", "Cellar", "Loom", "Atlas", "Mill"];
const ROOMS = ["Console", "Index", "Desk", "Vault"];
const DESCRIPTIONS = [
  "",
  "Keeps the lights on.",
  "A longer description that explains what the service is for, who asked for it and where the data ends up."
];
const FAILURES = ["HTTP 502", "Timed out after 3000ms", "Connection failed"];

const ago = (seconds: number) => new Date(Date.now() - seconds * 1000).toISOString();

const up = (index: number): ServiceHealth => ({
  state: "up",
  responseTime: 6 + ((index * 17) % 90),
  checkedAt: ago(0)
});
const down = (index: number): ServiceHealth => ({
  state: "down",
  detail: FAILURES[index % FAILURES.length],
  checkedAt: ago(0)
});
const unknown = (): ServiceHealth => ({
  state: "unknown",
  detail: "No in-cluster backend to probe",
  checkedAt: ago(0)
});

function manyApps(count: number): LocalServiceApp[] {
  return Array.from({ length: count }, (_, index) => {
    if (index === 0) return SWITCHER;
    const name = NAMES[index % NAMES.length];
    const host = `${name.toLowerCase()}-${index}.example.com`;
    return {
      id: `demo-${index}`,
      name:
        index === 7
          ? "Extraordinarily Long Service Name That Somebody Annotated Without Thinking"
          : `${name} ${ROOMS[Math.floor(index / NAMES.length) % ROOMS.length]}`,
      host,
      url: `https://${host}`,
      namespace: `demo-${index % 6}`,
      description: DESCRIPTIONS[index % DESCRIPTIONS.length],
      category: SERVICE_CATEGORIES[(index * 5) % SERVICE_CATEGORIES.length],
      icon: SERVICE_ICONS[index % SERVICE_ICONS.length],
      order: index
    };
  });
}

function view(
  apps: LocalServiceApp[],
  healthOf: (index: number) => ServiceHealth,
  rest: Partial<PortalSnapshot> = {}
): PortalSnapshot {
  return {
    apps,
    health: Object.fromEntries(apps.map((app, index) => [app.id, healthOf(index)])),
    collectedAt: ago(0),
    ...rest
  };
}

export async function getPortalSnapshot(): Promise<PortalSnapshot> {
  const state = (await cookies()).get("portal-demo")?.value;
  const nine = [SWITCHER, ...localServiceApps.slice(0, 8)];

  switch (state) {
    case "up":
      return view(nine, up);
    case "alldown":
      return view(nine, down);
    case "unknown":
      return view(nine, unknown);
    case "few":
      return view(nine.slice(0, 3), up);
    case "many":
      return view(manyApps(40), (index) =>
        index % 13 === 5 ? down(index) : index % 9 === 2 ? unknown() : up(index)
      );
    case "empty":
      return view([], up);
    case "stale":
      return view(nine, up, {
        collectedAt: ago(400),
        degraded: { reason: "unreachable", since: ago(300), servingLastGood: true }
      });
    case "lost":
      return view([], up, {
        degraded: { reason: "rbac", since: ago(200), servingLastGood: false }
      });
    case "slow":
      await new Promise((resolve) => setTimeout(resolve, 6000));
      return view(nine, up);
    case "crash":
      throw new Error("Demo crash, asked for on the service states page");
    default:
      return view(nine, (index) => (index === 4 ? down(index) : index === 8 ? unknown() : up(index)));
  }
}

/** Nothing is cached here, so every refresh is a fresh read already. */
export function invalidatePortalSnapshot(): void {}
