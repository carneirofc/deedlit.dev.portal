import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const run = promisify(execFile);

const [, line, patch] =
  /^ {6}next:\n {8}specifier: .+\n {8}version: (\d+\.\d+)\.(\d+)/m.exec(
    readFileSync("pnpm-lock.yaml", "utf8"),
  ) ?? [];
const locked = `${line}.${patch}`;
const newer = `${line}.${Number(patch) + 1}`;

async function checkAgainst(registry: RequestListener) {
  const server = createServer(registry);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  try {
    const script = ["scripts/check-next-patch.mjs", `http://127.0.0.1:${port}`];
    return { failed: false, ...(await run(process.execPath, script)) };
  } catch (error) {
    return { failed: true, stdout: "", stderr: String((error as { stderr?: unknown }).stderr) };
  } finally {
    server.close();
  }
}

const listing =
  (...versions: string[]): RequestListener =>
  (request, response) => {
    response.statusCode = request.url === "/next" ? 200 : 404;
    response.end(JSON.stringify({ versions: Object.fromEntries(versions.map((v) => [v, {}])) }));
  };

describe("check-next-patch", () => {
  it("passes while the locked Next.js is the newest patch of its minor", async () => {
    const { failed, stdout } = await checkAgainst(
      listing(`${line}.0`, locked, `${newer}-canary.1`, "999.0.0"),
    );
    expect(failed).toBe(false);
    expect(stdout).toContain(locked);
  });

  it("fails once a newer patch is out, with the command that installs it the same day", async () => {
    const { failed, stderr } = await checkAgainst(listing(locked, newer));
    expect(failed).toBe(true);
    expect(stderr).toContain(`pnpm add next@^${newer}`);
  });

  it.each<[string, RequestListener]>([
    ["does not know the locked version", listing("1.0.0")],
    ["answers with an error", (_request, response) => response.writeHead(503).end("{}")],
    ["answers with something else", (_request, response) => response.end("[]")],
  ])("fails when the registry %s", async (_label, registry) => {
    expect((await checkAgainst(registry)).failed).toBe(true);
  });
});
