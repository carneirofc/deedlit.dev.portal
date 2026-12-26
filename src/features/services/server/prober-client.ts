import { parseSnapshot } from "@/features/services/server/parse-snapshot";
import type { Reading } from "@/features/services/server/snapshot-cache";
import { logger } from "@/lib/logger";

export const PROBER_TIMEOUT_MS = 10_000;

export const MAX_SNAPSHOT_BYTES = 1024 * 1024;

function snapshotUrl(base: string): string {
  const url = URL.canParse(base) ? new URL(base) : null;
  if (!url || !/^https?:$/.test(url.protocol) || url.username || url.password) {
    throw new Error("PORTAL_PROBER_URL is not an http or https address without credentials");
  }
  return `${url.origin}${url.pathname.replace(/\/+$/, "")}/snapshot`;
}

async function readCapped(response: Response): Promise<string> {
  if (!response.body) throw new Error("empty answer");

  const chunks: Uint8Array[] = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > MAX_SNAPSHOT_BYTES) {
      throw new Error(`answer exceeded ${MAX_SNAPSHOT_BYTES} bytes`);
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function readFromProber(base: string): Promise<Reading> {
  try {
    const response = await fetch(snapshotUrl(base), {
      method: "GET",
      headers: { Accept: "application/json" },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(PROBER_TIMEOUT_MS),
    });
    if (response.status !== 200) {
      await response.body?.cancel();
      throw new Error(`HTTP ${response.status}`);
    }

    const snapshot = parseSnapshot(JSON.parse(await readCapped(response)));
    if (snapshot.degraded && !snapshot.degraded.servingLastGood) {
      return { ok: false, reason: snapshot.degraded.reason };
    }
    return { ok: true, snapshot };
  } catch (error) {
    logger.error("The prober gave no usable snapshot", {
      reason: error instanceof Error ? error.message : "unknown error",
    });
    return { ok: false, reason: "prober-unavailable" };
  }
}
