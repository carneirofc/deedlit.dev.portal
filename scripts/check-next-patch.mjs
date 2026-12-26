import { readFileSync } from "node:fs";

const REGISTRY_TIMEOUT_MS = 60_000;
const RELEASE = /^(\d+\.\d+)\.(\d+)$/;
const LOCKED_NEXT = /^ {6}next:\n {8}specifier: .+\n {8}version: ([^(\s]+)/m;

function parseRelease(version) {
  const [, line, patch] = RELEASE.exec(version) ?? [];
  return line ? { line, patch: Number(patch) } : null;
}

async function publishedVersions(registry) {
  const response = await fetch(new URL("/next", registry), {
    headers: { Accept: "application/vnd.npm.install-v1+json" },
    signal: AbortSignal.timeout(REGISTRY_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`the registry answered ${response.status}`);
  return Object.keys((await response.json()).versions ?? {});
}

async function check(registry) {
  const version = LOCKED_NEXT.exec(readFileSync("pnpm-lock.yaml", "utf8"))?.[1] ?? "";
  const locked = parseRelease(version);
  if (!locked) throw new Error("pnpm-lock.yaml does not resolve next to a stable release");

  const patches = (await publishedVersions(registry))
    .map(parseRelease)
    .filter((release) => release?.line === locked.line)
    .map((release) => release.patch);
  if (!patches.includes(locked.patch)) throw new Error(`the registry does not list ${version}`);

  const newest = `${locked.line}.${Math.max(...patches)}`;
  if (newest !== version) {
    throw new Error(
      `next ${version} is behind ${newest}. Run: pnpm add next@^${newest} && pnpm test`,
    );
  }
  console.log(`next ${version} is the newest patch of ${locked.line}`);
}

check(process.argv[2] ?? "https://registry.npmjs.org").catch((error) => {
  console.error(`Next.js patch check failed: ${error.message}`);
  process.exitCode = 1;
});
