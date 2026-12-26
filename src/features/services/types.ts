export type ServiceIcon =
  | "gallery"
  | "prompt"
  | "metrics"
  | "comfyui"
  | "searnime"
  | "files"
  | "idp"
  | "database"
  | "storage"
  | "registry"
  | "books"
  | "generic";

export const SERVICE_ICONS: readonly ServiceIcon[] = [
  "gallery",
  "prompt",
  "metrics",
  "comfyui",
  "searnime",
  "files",
  "idp",
  "database",
  "storage",
  "registry",
  "books",
  "generic",
];

export type ServiceCategory =
  "archive" | "workflow" | "ops" | "storage" | "auth" | "media" | "other";

export const SERVICE_CATEGORIES: readonly ServiceCategory[] = [
  "archive",
  "workflow",
  "ops",
  "storage",
  "auth",
  "media",
  "other",
];

export interface ServiceLink {
  label: string;
  url: string;
}

export interface LocalServiceApp {
  id: string;
  name: string;
  host: string;
  url: string;
  links?: ServiceLink[];
  description: string;
  namespace?: string;
  category: ServiceCategory;
  icon: ServiceIcon;
  order: number;
  probeUrl?: string;
}

export type BoardApp = Omit<LocalServiceApp, "probeUrl">;

export type HealthState = "up" | "down" | "unknown";

export interface ServiceHealth {
  state: HealthState;
  responseTime?: number;
  detail?: string;
  checkedAt: string;
}

export type ServiceHealthMap = Record<string, ServiceHealth>;

export type DiscoveryFailure =
  "rbac" | "unauthenticated" | "unreachable" | "invalid-response" | "prober-unavailable";

export interface PortalSnapshot {
  apps: BoardApp[];
  health: ServiceHealthMap;
  collectedAt: string;
  degraded?: {
    reason: DiscoveryFailure;
    since: string;
    servingLastGood: boolean;
  };
}

export interface RefreshState {
  refreshed: boolean | null;
}

export const PORTAL_EXPOSE_LABEL = "app.deedlit.dev/expose";

export const PORTAL_ANNOTATIONS = {
  name: "portal.deedlit.dev/name",
  description: "portal.deedlit.dev/description",
  category: "portal.deedlit.dev/category",
  icon: "portal.deedlit.dev/icon",
  healthPath: "portal.deedlit.dev/health-path",
  healthPort: "portal.deedlit.dev/health-port",
  order: "portal.deedlit.dev/order",
  path: "portal.deedlit.dev/path",
  links: "portal.deedlit.dev/links",
} as const;
