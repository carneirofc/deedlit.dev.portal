import {
  type BoardApp,
  type DiscoveryFailure,
  type HealthState,
  type PortalSnapshot,
  SERVICE_CATEGORIES,
  SERVICE_ICONS,
  type ServiceHealth,
  type ServiceLink,
} from "@/features/services/types";

const HEALTH_STATES: readonly HealthState[] = ["up", "down", "unknown"];
const CLUSTER_FAILURES: readonly DiscoveryFailure[] = [
  "rbac",
  "unauthenticated",
  "unreachable",
  "invalid-response",
];

function refuse(field: string): never {
  throw new Error(`Invalid snapshot: ${field}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function record(value: unknown, field: string): Record<string, unknown> {
  return isRecord(value) ? value : refuse(field);
}

function list(value: unknown, field: string): unknown[] {
  return Array.isArray(value) ? value : refuse(field);
}

function text(value: unknown, field: string): string {
  return typeof value === "string" ? value : refuse(field);
}

function filledText(value: unknown, field: string): string {
  return text(value, field).trim() ? text(value, field) : refuse(field);
}

function finite(value: unknown, field: string): number {
  return typeof value === "number" && Number.isFinite(value) ? value : refuse(field);
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], field: string): T {
  return allowed.find((candidate) => candidate === value) ?? refuse(field);
}

function timestamp(value: unknown, field: string): string {
  const raw = text(value, field);
  return Number.isNaN(Date.parse(raw)) || new Date(raw).toISOString() !== raw ? refuse(field) : raw;
}

function httpsUrl(value: unknown, field: string): string {
  const raw = text(value, field);
  const url = URL.canParse(raw) ? new URL(raw) : refuse(field);
  return url.protocol === "https:" && !url.username && !url.password ? raw : refuse(field);
}

function parseLink(value: unknown): ServiceLink {
  const link = record(value, "link");
  return { label: filledText(link.label, "link.label"), url: httpsUrl(link.url, "link.url") };
}

function parseApp(value: unknown): BoardApp {
  const app = record(value, "app");
  return {
    id: filledText(app.id, "app.id"),
    name: filledText(app.name, "app.name"),
    host: filledText(app.host, "app.host"),
    url: httpsUrl(app.url, "app.url"),
    ...(app.links === undefined ? {} : { links: list(app.links, "app.links").map(parseLink) }),
    description: text(app.description, "app.description"),
    ...(app.namespace === undefined ? {} : { namespace: text(app.namespace, "app.namespace") }),
    category: oneOf(app.category, SERVICE_CATEGORIES, "app.category"),
    icon: oneOf(app.icon, SERVICE_ICONS, "app.icon"),
    order: finite(app.order, "app.order"),
  };
}

function responseTime(value: unknown): number {
  const milliseconds = finite(value, "health.responseTime");
  return milliseconds >= 0 ? milliseconds : refuse("health.responseTime");
}

function parseHealth(value: unknown): ServiceHealth {
  const health = record(value, "health");
  return {
    state: oneOf(health.state, HEALTH_STATES, "health.state"),
    ...(health.responseTime === undefined
      ? {}
      : { responseTime: responseTime(health.responseTime) }),
    ...(health.detail === undefined ? {} : { detail: text(health.detail, "health.detail") }),
    checkedAt: timestamp(health.checkedAt, "health.checkedAt"),
  };
}

function parseDegraded(value: unknown): NonNullable<PortalSnapshot["degraded"]> {
  const degraded = record(value, "degraded");
  const { servingLastGood } = degraded;
  return {
    reason: oneOf(degraded.reason, CLUSTER_FAILURES, "degraded.reason"),
    since: timestamp(degraded.since, "degraded.since"),
    servingLastGood:
      typeof servingLastGood === "boolean" ? servingLastGood : refuse("degraded.servingLastGood"),
  };
}

export function parseSnapshot(value: unknown): PortalSnapshot {
  const snapshot = record(value, "snapshot");
  const apps = list(snapshot.apps, "apps").map(parseApp);
  if (new Set(apps.map((app) => app.id)).size !== apps.length) refuse("app.id is not unique");

  const health = record(snapshot.health, "health");
  const healthOf = ({ id }: BoardApp) =>
    parseHealth(Object.hasOwn(health, id) ? health[id] : undefined);

  return {
    apps,
    health: Object.fromEntries(apps.map((app) => [app.id, healthOf(app)])),
    collectedAt: timestamp(snapshot.collectedAt, "collectedAt"),
    ...(snapshot.degraded === undefined ? {} : { degraded: parseDegraded(snapshot.degraded) }),
  };
}
