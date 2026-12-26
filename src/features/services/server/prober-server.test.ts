import { request as httpRequest, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PortalSnapshot } from "@/features/services/types";
import { createProberServer } from "./prober-server";

const SNAPSHOT: PortalSnapshot = { apps: [], health: {}, collectedAt: "2026-06-15T12:00:00.000Z" };

let server: Server | undefined;
afterEach(() => server?.close());

async function start(getSnapshot = vi.fn(async () => SNAPSHOT)) {
  const listening = createProberServer(getSnapshot);
  server = listening;
  await new Promise<void>((resolve) => listening.listen(0, "127.0.0.1", resolve));
  const { port } = listening.address() as AddressInfo;

  const ask = (path: string, method = "GET", body?: string) =>
    new Promise<{ status: number; headers: NodeJS.Dict<string | string[]>; body: string }>(
      (resolve, reject) => {
        const request = httpRequest({ host: "127.0.0.1", port, path, method }, (response) => {
          let text = "";
          response.on("data", (chunk) => {
            text += chunk;
          });
          response.on("end", () =>
            resolve({ status: response.statusCode ?? 0, headers: response.headers, body: text }),
          );
        });
        request.on("error", reject);
        request.end(body);
      },
    );
  return { ask, getSnapshot };
}

describe("the prober's HTTP interface", () => {
  it("serves the snapshot as uncached JSON", async () => {
    const { ask } = await start();
    const { status, headers, body } = await ask("/snapshot");
    expect(status).toBe(200);
    expect(headers["content-type"]).toBe("application/json");
    expect(headers["cache-control"]).toBe("no-store");
    expect(JSON.parse(body)).toEqual(SNAPSHOT);
  });

  it("answers its health check without collecting anything", async () => {
    const { ask, getSnapshot } = await start();
    expect(await ask("/healthz")).toMatchObject({ status: 200, body: '{"status":"ok"}' });
    expect(getSnapshot).not.toHaveBeenCalled();
  });

  it.each([
    "/",
    "/snapshot/",
    "/snapshot?url=http://a.apps.svc.cluster.local/",
    "//snapshot",
    "/healthz/../snapshot",
    "http://example.com/snapshot",
    "/api/portal/services",
    "/login",
  ])("has nothing at %s", async (path) => {
    const { ask, getSnapshot } = await start();
    expect((await ask(path)).status).toBe(404);
    expect((await ask(path, "POST")).status).toBe(404);
    expect(getSnapshot).not.toHaveBeenCalled();
  });

  it.each(["POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"])("refuses %s", async (method) => {
    const { ask, getSnapshot } = await start();
    for (const path of ["/snapshot", "/healthz"]) {
      expect(await ask(path, method)).toMatchObject({ status: 405, headers: { allow: "GET" } });
    }
    expect(getSnapshot).not.toHaveBeenCalled();
  });

  it("passes nothing from the request on to the collection", async () => {
    const { ask, getSnapshot } = await start();
    await ask("/snapshot", "GET", '{"probeUrl":"http://a.apps.svc.cluster.local/"}');
    expect(getSnapshot.mock.calls).toEqual([[]]);
  });

  it("says nothing about an unexpected failure", async () => {
    const { ask } = await start(vi.fn(async () => Promise.reject(new Error("internal detail"))));
    const { status, body } = await ask("/snapshot");
    expect(status).toBe(500);
    expect(body).not.toContain("internal detail");
  });
});
