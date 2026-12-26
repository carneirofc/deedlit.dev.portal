import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const outDir = mkdtempSync(join(tmpdir(), "portal-prober-"));
let prober: ChildProcess;
let origin: string;

function start(address: { PORT: string; HOSTNAME: string }): ChildProcess {
  const env = { NODE_ENV: "production" as const, ...address };
  return spawn(process.execPath, [join(outDir, "prober.js")], { cwd: outDir, env });
}

const exitCode = (child: ChildProcess) =>
  new Promise<number | null>((resolve) => child.once("exit", resolve));

beforeAll(async () => {
  const compiler = "node_modules/typescript/bin/tsc";
  execFileSync(process.execPath, [compiler, "-p", "tsconfig.prober.json", "--outDir", outDir]);

  prober = start({ PORT: "0", HOSTNAME: "127.0.0.1" });
  origin = await new Promise<string>((resolve, reject) => {
    let output = "";
    prober.stdout?.on("data", (chunk) => {
      output += chunk;
      const [, port] = /listening on 127\.0\.0\.1:(\d+)/.exec(output) ?? [];
      if (port) resolve(`http://127.0.0.1:${port}`);
    });
    prober.once("exit", () => reject(new Error(`The prober stopped: ${output}`)));
  });
}, 60_000);

afterAll(() => {
  prober?.kill("SIGKILL");
  rmSync(outDir, { recursive: true, force: true });
});

describe("the compiled prober", () => {
  it("runs with no setting but its address", async () => {
    expect((await fetch(`${origin}/healthz`)).status).toBe(200);

    const snapshot = await (await fetch(`${origin}/snapshot`)).json();
    expect(snapshot.apps.length).toBeGreaterThan(0);
    expect(Object.keys(snapshot.health).sort()).toEqual(
      snapshot.apps.map((app: { id: string }) => app.id).sort(),
    );
    expect(snapshot.degraded).toBeUndefined();
  });

  it("answers repeated requests from one collection", async () => {
    const ask = async () => (await (await fetch(`${origin}/snapshot`)).json()).collectedAt;
    const times = await Promise.all(Array.from({ length: 50 }, ask));
    expect(new Set(times).size).toBe(1);
  });

  it("refuses to start on a port that is not one", async () => {
    expect(await exitCode(start({ PORT: "http", HOSTNAME: "127.0.0.1" }))).toBe(1);
  });

  it("stops cleanly when asked", async () => {
    const stopped = exitCode(prober);
    prober.kill("SIGTERM");
    expect(await stopped).toBe(0);
  });
});
