import type { LocalServiceApp, ServiceHealth, ServiceHealthMap } from "@/features/services/types";

const PROBE_TIMEOUT_MS = 3_000;

const DNS_LABEL = "[a-z0-9]([-a-z0-9]*[a-z0-9])?";
const IN_CLUSTER_HOST = new RegExp(`^${DNS_LABEL}\\.${DNS_LABEL}\\.svc\\.cluster\\.local$`);

export function isProbeTargetAllowed(rawUrl: string): boolean {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return false;
  }

  if (url.protocol !== "http:") return false;
  if (url.username || url.password) return false;
  if (!IN_CLUSTER_HOST.test(url.hostname)) return false;

  return true;
}

async function probe(service: LocalServiceApp): Promise<ServiceHealth> {
  const checkedAt = new Date().toISOString();

  if (!service.probeUrl) {
    return { state: "unknown", detail: "No in-cluster backend to probe", checkedAt };
  }

  if (!isProbeTargetAllowed(service.probeUrl)) {
    return { state: "unknown", detail: "Probe target rejected", checkedAt };
  }

  const startedAt = Date.now();

  try {
    const response = await fetch(service.probeUrl, {
      method: "GET",
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });

    const responseTime = Date.now() - startedAt;

    await response.body?.cancel().catch(() => undefined);

    const healthy = response.status < 500;

    return {
      state: healthy ? "up" : "down",
      responseTime,
      detail: healthy ? undefined : `HTTP ${response.status}`,
      checkedAt,
    };
  } catch (error) {
    const responseTime = Date.now() - startedAt;
    const timedOut = error instanceof Error && error.name === "TimeoutError";

    return {
      state: "down",
      responseTime,
      detail: timedOut ? `Timed out after ${PROBE_TIMEOUT_MS}ms` : "Connection failed",
      checkedAt,
    };
  }
}

export async function checkServices(services: LocalServiceApp[]): Promise<ServiceHealthMap> {
  const results = await Promise.all(
    services.map(async (service) => [service.id, await probe(service)] as const),
  );

  return Object.fromEntries(results);
}
