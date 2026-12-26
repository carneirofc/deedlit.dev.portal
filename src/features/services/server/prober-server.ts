import { createServer, type Server, type ServerResponse } from "node:http";
import type { PortalSnapshot } from "../types.ts";

const LIMITS = { headersTimeout: 5_000, requestTimeout: 10_000, maxHeaderSize: 8 * 1024 };

function reply(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(JSON.stringify(body));
}

export function createProberServer(getSnapshot: () => Promise<PortalSnapshot>): Server {
  const routes = new Map<string | undefined, () => Promise<unknown>>([
    ["/healthz", async () => ({ status: "ok" })],
    ["/snapshot", () => getSnapshot()],
  ]);

  return createServer(LIMITS, (request, response) => {
    const read = routes.get(request.url);
    if (!read) {
      reply(response, 404, { error: "Not found" });
      return;
    }
    if (request.method !== "GET") {
      response.setHeader("Allow", "GET");
      reply(response, 405, { error: "Method not allowed" });
      return;
    }
    read().then(
      (body) => reply(response, 200, body),
      () => reply(response, 500, { error: "Internal error" }),
    );
  });
}
