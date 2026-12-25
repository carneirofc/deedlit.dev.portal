import { readFile } from "node:fs/promises";
import { request as httpsRequest } from "node:https";
import { localServiceApps } from "@/features/services/data/local-services";
import {
  type DiscoveryFailure,
  type LocalServiceApp,
  PORTAL_ANNOTATIONS,
  PORTAL_EXPOSE_LABEL,
  SERVICE_CATEGORIES,
  SERVICE_ICONS,
  type ServiceCategory,
  type ServiceIcon,
  type ServiceLink,
} from "@/features/services/types";
import { logger } from "@/lib/logger";

const SA_DIR = "/var/run/secrets/kubernetes.io/serviceaccount";
const TOKEN_PATH = `${SA_DIR}/token`;
const CA_PATH = `${SA_DIR}/ca.crt`;
const API_TIMEOUT_MS = 5_000;

export const API_DEADLINE_MS = 6_000;

const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;

const MAX_PORT_LOOKUPS = 32;

const API_HOST =
  process.env.KUBERNETES_SERVICE_HOST && process.env.KUBERNETES_SERVICE_PORT
    ? `https://${process.env.KUBERNETES_SERVICE_HOST}:${process.env.KUBERNETES_SERVICE_PORT}`
    : "https://kubernetes.default.svc";

interface IngressBackendService {
  name?: string;
  port?: { number?: number; name?: string };
}

interface ServiceResponse {
  spec?: { ports?: Array<{ name?: string; port?: number }> };
}

interface IngressListResponse {
  items?: Array<{
    metadata?: {
      name?: string;
      namespace?: string;
      uid?: string;
      annotations?: Record<string, string>;
    };
    spec?: {
      rules?: Array<{
        host?: string;
        http?: { paths?: Array<{ backend?: { service?: IngressBackendService } }> };
      }>;
    };
  }>;
}

async function readClusterCredentials(): Promise<{ token: string; ca: string } | null> {
  try {
    const [token, ca] = await Promise.all([
      readFile(TOKEN_PATH, "utf8"),
      readFile(CA_PATH, "utf8"),
    ]);

    return { token: token.trim(), ca };
  } catch {
    return null;
  }
}

function isIpLiteral(hostname: string): boolean {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) || hostname.includes(":");
}

export function getJson(
  url: string,
  { token, ca }: { token: string; ca: string },
  { deadlineMs = API_DEADLINE_MS }: { deadlineMs?: number } = {},
): Promise<{ status: number; body: string }> {
  const target = new URL(url);

  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (settle: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline);
      settle();
    };
    const fail = (error: Error) =>
      done(() => {
        req.destroy();
        reject(error);
      });

    const deadline = setTimeout(
      () => fail(new Error(`No complete response within ${deadlineMs}ms`)),
      deadlineMs,
    );

    const req = httpsRequest(
      {
        hostname: target.hostname,
        port: target.port || 443,
        path: `${target.pathname}${target.search}`,
        method: "GET",
        ca,
        rejectUnauthorized: true,
        minVersion: "TLSv1.2",
        ...(isIpLiteral(target.hostname) ? {} : { servername: target.hostname }),
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        timeout: API_TIMEOUT_MS,
      },
      (res) => {
        const chunks: Buffer[] = [];
        let bytes = 0;

        res.on("data", (chunk: Buffer) => {
          bytes += chunk.length;
          if (bytes > MAX_RESPONSE_BYTES) {
            fail(new Error(`Response exceeded ${MAX_RESPONSE_BYTES} bytes`));
            return;
          }
          chunks.push(chunk);
        });
        res.on("error", fail);
        res.on("aborted", () => fail(new Error("Response aborted")));
        res.on("close", () => {
          if (!res.complete) fail(new Error("Response closed before it completed"));
        });
        res.on("end", () =>
          done(() =>
            resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8") }),
          ),
        );
      },
    );

    req.on("timeout", () => fail(new Error(`Idle for ${API_TIMEOUT_MS}ms`)));
    req.on("error", fail);
    req.end();
  });
}

function pickAnnotation(
  annotations: Record<string, string> | undefined,
  key: string,
): string | undefined {
  const value = annotations?.[key]?.trim();
  return value ? value : undefined;
}

function parseIcon(raw: string | undefined): ServiceIcon {
  return SERVICE_ICONS.includes(raw as ServiceIcon) ? (raw as ServiceIcon) : "generic";
}

function parseCategory(raw: string | undefined): ServiceCategory {
  return SERVICE_CATEGORIES.includes(raw as ServiceCategory) ? (raw as ServiceCategory) : "other";
}

function parseOrder(raw: string | undefined): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) ? parsed : 100;
}

export function parseHealthPath(raw: string | undefined): string {
  if (!raw) return "/";
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("..")) return "/";
  if (/[^\w\-./~%?=&]/.test(raw)) return "/";
  return raw;
}

export function parsePort(
  raw: string | undefined,
  fallback: number | undefined,
): number | undefined {
  if (!raw || !/^\d{1,5}$/.test(raw)) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (Number.isInteger(parsed) && parsed > 0 && parsed < 65536) return parsed;
  return fallback;
}

export function isValidDnsLabel(value: string | undefined): value is string {
  return !!value && /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/.test(value) && value.length <= 63;
}

type PortLookup = Map<string, Map<string, number>>;

interface ServiceRef {
  namespace: string;
  name: string;
}

function namedPortBackends(body: IngressListResponse): ServiceRef[] {
  const refs = new Map<string, ServiceRef>();

  for (const item of body.items ?? []) {
    const namespace = item.metadata?.namespace;
    if (!isValidDnsLabel(namespace)) continue;

    for (const rule of item.spec?.rules ?? []) {
      for (const path of rule.http?.paths ?? []) {
        const backend = path.backend?.service;
        if (!backend?.port?.name) continue;
        if (!isValidDnsLabel(backend.name)) continue;

        refs.set(`${namespace}/${backend.name}`, { namespace, name: backend.name });
      }
    }
  }

  return [...refs.values()].slice(0, MAX_PORT_LOOKUPS);
}

async function resolveNamedPorts(
  refs: ServiceRef[],
  credentials: { token: string; ca: string },
): Promise<PortLookup> {
  const lookup: PortLookup = new Map();
  if (!refs.length) return lookup;

  const results = await Promise.all(
    refs.map(async (ref) => {
      const url = `${API_HOST}/api/v1/namespaces/${ref.namespace}/services/${ref.name}`;

      try {
        const response = await getJson(url, credentials);
        if (response.status < 200 || response.status >= 300) {
          logger.warn("Portal service lookup failed; set portal.deedlit.dev/health-port", {
            service: `${ref.namespace}/${ref.name}`,
            status: response.status,
          });
          return null;
        }
        return { ref, body: JSON.parse(response.body) as ServiceResponse };
      } catch (error) {
        logger.warn("Portal service lookup threw", {
          service: `${ref.namespace}/${ref.name}`,
          reason: error instanceof Error ? error.message : "unknown error",
        });
        return null;
      }
    }),
  );

  for (const result of results) {
    if (!result) continue;

    const ports = new Map<string, number>();
    for (const port of result.body.spec?.ports ?? []) {
      if (port.name && typeof port.port === "number") ports.set(port.name, port.port);
    }

    lookup.set(`${result.ref.namespace}/${result.ref.name}`, ports);
  }

  return lookup;
}

const DEFAULT_HOST_SUFFIXES = ["deedlit.dev"];

export function allowedHostSuffixes(): string[] {
  const configured = (process.env.PORTAL_ALLOWED_HOST_SUFFIXES ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase().replace(/^\./, ""))
    .filter(Boolean);
  return configured.length ? configured : DEFAULT_HOST_SUFFIXES;
}

export function isAllowedHost(host: string, suffixes: string[]): boolean {
  const name = host.toLowerCase();
  if (!/^[a-z0-9]([-a-z0-9.]*[a-z0-9])?$/.test(name) || name.includes("..")) return false;
  return suffixes.some((suffix) => name === suffix || name.endsWith(`.${suffix}`));
}

export const MAX_SERVICE_LINKS = 8;
const MAX_LINK_LABEL = 48;

export function cardUrl(host: string, rawPath: string | undefined): string {
  const path = rawPath && parseHealthPath(rawPath) === rawPath ? rawPath : "/";
  return path === "/" ? `https://${host}` : `https://${host}${path}`;
}

export function resolveLinkUrl(raw: string, host: string, hostSuffixes: string[]): string | null {
  if (raw.startsWith("/")) {
    return parseHealthPath(raw) === raw ? `https://${host}${raw}` : null;
  }

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.port) {
    return null;
  }
  if (!isAllowedHost(parsed.hostname, hostSuffixes)) return null;
  return parsed.toString();
}

function cleanLabel(raw: string): string {
  const printable = [...raw].filter((char) => {
    const code = char.charCodeAt(0);
    return code > 0x1f && code !== 0x7f;
  });
  return printable.join("").trim().slice(0, MAX_LINK_LABEL);
}

export function parseLinks(
  raw: string | undefined,
  host: string,
  hostSuffixes: string[],
  context: string,
): ServiceLink[] {
  if (!raw) return [];

  let entries: unknown;
  try {
    entries = JSON.parse(raw);
  } catch {
    logger.warn("Portal links ignored: annotation is not valid JSON", { ingress: context });
    return [];
  }
  if (!Array.isArray(entries)) {
    logger.warn("Portal links ignored: annotation is not a JSON array", { ingress: context });
    return [];
  }

  const links: ServiceLink[] = [];
  for (const entry of entries) {
    if (links.length >= MAX_SERVICE_LINKS) {
      logger.warn("Portal links truncated", { ingress: context, max: MAX_SERVICE_LINKS });
      break;
    }

    const { label: rawLabel, url: rawUrl } = (entry ?? {}) as { label?: unknown; url?: unknown };
    const label = typeof rawLabel === "string" ? cleanLabel(rawLabel) : "";
    const url =
      typeof rawUrl === "string" ? resolveLinkUrl(rawUrl.trim(), host, hostSuffixes) : null;

    if (!label || !url) {
      logger.warn("Portal link dropped: needs a label and a path or allowed https URL", {
        ingress: context,
      });
      continue;
    }
    links.push({ label, url });
  }

  return links;
}

export function toServiceApp(
  item: NonNullable<IngressListResponse["items"]>[number],
  portLookup: PortLookup,
  hostSuffixes: string[] = allowedHostSuffixes(),
): LocalServiceApp | null {
  const namespace = item.metadata?.namespace;
  const ingressName = item.metadata?.name;
  const annotations = item.metadata?.annotations;

  const rule = item.spec?.rules?.find((candidate) => candidate.host);
  const host = rule?.host;
  if (!host || !ingressName || !isValidDnsLabel(namespace)) return null;

  if (!isAllowedHost(host, hostSuffixes)) {
    logger.warn("Portal card dropped: Ingress host is outside PORTAL_ALLOWED_HOST_SUFFIXES", {
      ingress: `${namespace}/${ingressName}`,
      host,
    });
    return null;
  }

  const backend = rule?.http?.paths?.find((path) => path.backend?.service?.name)?.backend?.service;
  const backendName = backend?.name;

  const namedPort =
    backend?.port?.name && backendName
      ? portLookup.get(`${namespace}/${backendName}`)?.get(backend.port.name)
      : undefined;

  const port = parsePort(
    pickAnnotation(annotations, PORTAL_ANNOTATIONS.healthPort),
    backend?.port?.number ?? namedPort,
  );

  const probeUrl =
    isValidDnsLabel(backendName) && port
      ? `http://${backendName}.${namespace}.svc.cluster.local:${port}${parseHealthPath(
          pickAnnotation(annotations, PORTAL_ANNOTATIONS.healthPath),
        )}`
      : undefined;

  const links = parseLinks(
    pickAnnotation(annotations, PORTAL_ANNOTATIONS.links),
    host,
    hostSuffixes,
    `${namespace}/${ingressName}`,
  );

  return {
    id: item.metadata?.uid ?? `${namespace}/${ingressName}`,
    name: pickAnnotation(annotations, PORTAL_ANNOTATIONS.name) ?? ingressName,
    host,
    url: cardUrl(host, pickAnnotation(annotations, PORTAL_ANNOTATIONS.path)),
    ...(links.length ? { links } : {}),
    namespace,
    description:
      pickAnnotation(annotations, PORTAL_ANNOTATIONS.description) ?? `Ingress in ${namespace}.`,
    category: parseCategory(pickAnnotation(annotations, PORTAL_ANNOTATIONS.category)),
    icon: parseIcon(pickAnnotation(annotations, PORTAL_ANNOTATIONS.icon)),
    order: parseOrder(pickAnnotation(annotations, PORTAL_ANNOTATIONS.order)),
    probeUrl,
  };
}

export type DiscoveryResult =
  | { ok: true; apps: LocalServiceApp[]; source: "cluster" | "static" }
  | { ok: false; reason: DiscoveryFailure };

function failureForStatus(status: number): DiscoveryFailure {
  if (status === 401) return "unauthenticated";
  if (status === 403) return "rbac";
  return "unreachable";
}

export async function discoverServices(): Promise<DiscoveryResult> {
  const credentials = await readClusterCredentials();
  if (!credentials) {
    logger.debug("No Kubernetes ServiceAccount token; using the static service list");
    return { ok: true, apps: [...localServiceApps].sort(byOrderThenName), source: "static" };
  }

  const selector = encodeURIComponent(`${PORTAL_EXPOSE_LABEL}=true`);
  const ingressUrl = `${API_HOST}/apis/networking.k8s.io/v1/ingresses?labelSelector=${selector}`;

  let ingressResponse: { status: number; body: string };
  try {
    ingressResponse = await getJson(ingressUrl, credentials);
  } catch (error) {
    logger.error("Kubernetes ingress discovery threw", {
      reason: error instanceof Error ? error.message : "unknown error",
    });
    return { ok: false, reason: "unreachable" };
  }

  if (ingressResponse.status < 200 || ingressResponse.status >= 300) {
    const reason = failureForStatus(ingressResponse.status);
    logger.error("Kubernetes ingress discovery failed", { status: ingressResponse.status, reason });
    return { ok: false, reason };
  }

  let body: IngressListResponse;
  try {
    body = JSON.parse(ingressResponse.body) as IngressListResponse;
  } catch (error) {
    logger.error("Kubernetes ingress discovery returned unparseable JSON", {
      reason: error instanceof Error ? error.message : "unknown error",
    });
    return { ok: false, reason: "invalid-response" };
  }

  const portLookup = await resolveNamedPorts(namedPortBackends(body), credentials);

  const hostSuffixes = allowedHostSuffixes();
  const services = dedupeByHost(
    (body.items ?? [])
      .map((item) => toServiceApp(item, portLookup, hostSuffixes))
      .filter((service): service is LocalServiceApp => service !== null),
  );

  logger.info(`Discovered ${services.length} portal services from Kubernetes`);
  return { ok: true, apps: services.sort(byOrderThenName), source: "cluster" };
}

export function dedupeByHost(services: LocalServiceApp[]): LocalServiceApp[] {
  const byHost = new Map<string, LocalServiceApp>();

  for (const service of services) {
    const key = service.host.toLowerCase();
    const existing = byHost.get(key);
    if (existing) {
      logger.warn("Portal card dropped: host already claimed by another Ingress", {
        host: service.host,
        kept: `${existing.namespace}/${existing.name}`,
        dropped: `${service.namespace}/${service.name}`,
      });
      continue;
    }
    byHost.set(key, service);
  }

  return [...byHost.values()];
}

function byOrderThenName(a: LocalServiceApp, b: LocalServiceApp): number {
  return a.order - b.order || a.name.localeCompare(b.name);
}
