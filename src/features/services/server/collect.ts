import type { BoardApp, LocalServiceApp } from "../types.ts";
import { discoverServices } from "./discover.ts";
import { checkServices } from "./health.ts";
import type { Reading } from "./snapshot-cache.ts";

function toBoardApp({ probeUrl: _probeUrl, ...app }: LocalServiceApp): BoardApp {
  return app;
}

export async function collectServices(): Promise<Reading> {
  const discovery = await discoverServices();
  if (!discovery.ok) return discovery;

  const health = await checkServices(discovery.apps);
  return {
    ok: true,
    snapshot: {
      apps: discovery.apps.map(toBoardApp),
      health,
      collectedAt: new Date().toISOString(),
    },
  };
}
