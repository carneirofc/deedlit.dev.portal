import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { describe, expect, it } from "vitest";
import nextConfig from "../next.config";

const tracked = execFileSync("git", ["ls-files", "-co", "--exclude-standard"], { encoding: "utf8" })
  .split("\n")
  .filter((path) => path && existsSync(path));
const read = (path: string) => readFileSync(path, "utf8");
const matching = (pattern: RegExp) => tracked.filter((path) => pattern.test(path));

function offenders(paths: string[], pattern: RegExp): string[] {
  return paths.flatMap((path) =>
    [...read(path).matchAll(new RegExp(pattern, "g"))].map((match) => `${path}: ${match[0]}`),
  );
}

const STATIC_IMPORT = /^(?:import|export)\s(?!type\s)(?:[^"';]*?\sfrom\s)?"([^"]+)"/gm;

function loadedUpFront(entries: string[]): { files: string[]; packages: string[] } {
  const files = new Set(entries);
  const packages = new Set<string>();
  for (const file of files) {
    for (const [, specifier] of read(file).matchAll(STATIC_IMPORT)) {
      if (!/^(?:@\/|\.)/.test(specifier)) {
        packages.add(specifier);
        continue;
      }
      const base = specifier.replace(/^@\//, "src/");
      const path = base === specifier ? join(dirname(file), specifier) : base;
      const found = [path, `${path}.ts`, `${path}.tsx`].find((candidate) =>
        tracked.includes(candidate),
      );
      if (!found) throw new Error(`${file} imports ${specifier}, which is not a file here`);
      if (/\.tsx?$/.test(found)) files.add(found);
    }
  }
  return { files: [...files].sort(), packages: [...packages].sort() };
}

function lockedNext(): { major: number; minor: number; patch: number } {
  const resolved = /^ {6}next:\n {8}specifier: .+\n {8}version: (\d+)\.(\d+)\.(\d+)(?![\w.-])/m;
  const [, major, minor, patch] = resolved.exec(read("pnpm-lock.yaml"))?.map(Number) ?? [];
  return { major, minor, patch };
}

function animationsOutsideMotionQuery(css: string): string[] {
  const open: string[] = [];
  const found: string[] = [];
  for (const [, prelude, declaration] of css.matchAll(/([^{};]*)\{|([^{};]*);|\}/g)) {
    if (prelude !== undefined) open.push(prelude.trim());
    else if (declaration === undefined) open.pop();
    else if (
      /^\s*animation(-name)?:(?!\s*none)/.test(declaration) &&
      !open.some((rule) => rule.includes("prefers-reduced-motion: no-preference"))
    )
      found.push(`${open.at(-1)} {${declaration.trim()}}`);
  }
  return found;
}

describe("look", () => {
  const styles = matching(/^src\/.*\.css$/);
  const outsideTokens = styles.filter((path) => path !== "src/styles/tokens.css");
  const markup = matching(/^src\/.*\.tsx$/);

  it("writes colours only in tokens.css", () => {
    expect(
      offenders([...outsideTokens, ...markup], /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/),
    ).toEqual([]);
    expect(offenders(markup, /["'[]#[0-9a-f]{3,8}\b/i)).toEqual([]);
  });

  it("has no rounded corners, blur or soft shadows", () => {
    expect(
      offenders(styles, /\b(?:border(?:-\w+){0,2}-radius|backdrop-filter|filter)\s*:/),
    ).toEqual([]);
    expect(
      offenders(
        markup,
        /(?<=["'`\s:])(?:rounded|shadow|drop-shadow|blur|backdrop|bg-linear)\b[\w-]*/,
      ),
    ).toEqual([]);
  });

  it("keeps pink for trouble", () => {
    const allowed = [
      "src/app/login/page.tsx",
      "src/components/scene/Opener.tsx",
      "src/features/services/components/BoardScene.tsx",
      "src/features/services/components/ServiceRow.tsx",
    ];
    const users = markup.filter((path) => /\b(?:on|text|bg|border)-pink\b/.test(read(path)));
    expect(users.sort()).toEqual(allowed);
  });

  it("animates only when motion is welcome", () => {
    expect(
      styles.flatMap((path) =>
        animationsOutsideMotionQuery(read(path)).map((at) => `${path}: ${at}`),
      ),
    ).toEqual([]);
    expect(offenders(markup, /(?<!motion-safe:)\banimate-\w+/)).toEqual([]);
  });
});

describe("session boundary", () => {
  it.each(matching(/^src\/app\/\(portal\)\/(?:.*\/)?(?:page|layout)\.tsx$/))(
    "%s requires a session",
    (path) => {
      expect(read(path)).toMatch(/await requireSession\(/);
    },
  );

  it.each(
    matching(/^src\/app\/(?:.*\/)?route\.ts$/).filter(
      (path) => !/^src\/app\/api\/(?:auth\/.*|health)\/route\.ts$/.test(path),
    ),
  )("%s checks the session", (path) => {
    expect(read(path)).toMatch(/await auth\(\)/);
  });

  it("never redirects to a raw callbackUrl", () => {
    expect(offenders(matching(/^src\/.*\.tsx?$/), /redirect(?:To)?[(:]\s*callbackUrl/)).toEqual([]);
  });
});

describe("request bodies", () => {
  it("are buffered for the proxy only up to the size of a form post", () => {
    expect(nextConfig(PHASE_PRODUCTION_BUILD).experimental?.proxyClientMaxBodySize).toBe("64kb");
  });
});

describe("module boundaries", () => {
  const sources = matching(/^(?:src|dev)\/.*\.tsx?$/).filter((path) => !path.endsWith(".test.ts"));

  const importers = (module: string, keyword = "(?:from |import\\()") =>
    sources
      .filter((path) =>
        new RegExp(`${keyword}"[^"]*(?:server|\\.)/(?:${module})(?:\\.ts)?"`).test(read(path)),
      )
      .sort();

  it("discovers and probes in one module only", () => {
    expect(importers("discover|health")).toEqual(["src/features/services/server/collect.ts"]);
    expect(importers("collect")).toEqual([
      "src/features/services/server/snapshot.ts",
      "src/prober.ts",
    ]);
  });

  it("never loads that module up front in the web process", () => {
    const web = loadedUpFront(matching(/^src\/(?:app\/.*|proxy)\.tsx?$/)).files;
    expect(web).toContain("src/features/services/server/snapshot.ts");
    expect(web.filter((path) => /server\/(?:collect|discover|health)\.ts$/.test(path))).toEqual([]);
    expect(importers("collect", "await import\\(")).toEqual([
      "src/features/services/server/snapshot.ts",
    ]);
  });

  it("builds the prober without the web app, a package or a sign-in setting", () => {
    const { files, packages } = loadedUpFront(["src/prober.ts"]);
    expect(files).toEqual([
      "src/features/services/data/local-services.ts",
      "src/features/services/server/collect.ts",
      "src/features/services/server/discover.ts",
      "src/features/services/server/health.ts",
      "src/features/services/server/prober-server.ts",
      "src/features/services/server/snapshot-cache.ts",
      "src/features/services/types.ts",
      "src/lib/logger.ts",
      "src/prober.ts",
    ]);
    expect(packages.filter((name) => !name.startsWith("node:"))).toEqual([]);
    expect(offenders(files, /AUTH_\w+/)).toEqual([]);
  });

  it("keeps the health endpoint free of dependencies", () => {
    const imports = [...read("src/app/api/health/route.ts").matchAll(/^import .* from "(.+)";$/gm)];
    expect(imports.map(([, module]) => module)).toEqual(["next/server"]);
  });

  it("never turns off certificate checks", () => {
    expect(offenders(sources, /rejectUnauthorized:\s*false|NODE_TLS_REJECT_UNAUTHORIZED/)).toEqual(
      [],
    );
  });

  it("isolates local development from every setting the app reads", () => {
    const settings = sources.flatMap((path) =>
      [...read(path).matchAll(/\benv(?:\.|\[")((?:AUTH|PORTAL)_\w+)/g)].map(([, name]) => name),
    );
    const script = read("scripts/dev-local.mjs");
    expect([...new Set(settings)].filter((name) => !script.includes(name))).toEqual([]);
  });
});

describe("docs", () => {
  it("name only files that exist", () => {
    const missing = matching(/\.md$/).flatMap((doc) =>
      [...read(doc).matchAll(/`((?:src|scripts|dev|docs|public|vendor)\/[\w./()-]+)`/g)]
        .map(([, path]) => path)
        .filter((path) => !existsSync(path))
        .map((path) => `${doc}: ${path}`),
    );
    expect(missing).toEqual([]);
  });
});

describe("supply chain", () => {
  const dockerfile = read("Dockerfile");
  const manifest = JSON.parse(read("package.json"));

  it("builds with the pnpm version the repository pins", () => {
    const version = dockerfile.match(/^ARG PNPM_VERSION=(.+)$/m)?.[1];
    expect(manifest.packageManager).toBe(`pnpm@${version}`);
  });

  it("installs in the image with the release-age exceptions of the repository", () => {
    expect(tracked).toContain("pnpm-workspace.yaml");
    expect(dockerfile).toMatch(/^COPY package\.json pnpm-lock\.yaml pnpm-workspace\.yaml \.\/$/m);
  });

  it("starts every stage from one digest-pinned Ubuntu, another stage or scratch", () => {
    const stages = [...dockerfile.matchAll(/^FROM (\S+) AS (\S+)$/gm)];
    const names = stages.map(([, , name]) => name);
    const external = stages
      .map(([, base]) => base)
      .filter((base) => base !== "scratch" && !names.includes(base));
    expect(new Set(external).size).toBe(1);
    expect(external[0]).toMatch(/^docker\.io\/library\/ubuntu:26\.04@sha256:[0-9a-f]{64}$/);
  });

  it("resolves Next.js to a release with the December 2026 security fixes", () => {
    const { major, minor, patch } = lockedNext();
    expect(major * 1_000_000 + minor * 1000 + patch).toBeGreaterThanOrEqual(16_005_002);
  });

  it("hears about new releases without a commit", () => {
    const workflow = read(".github/workflows/portal.yml");
    expect(workflow).toMatch(/^ {2}schedule:\n {4}- cron: "/m);
    expect(workflow).toMatch(/run: node scripts\/check-next-patch\.mjs$/m);

    const ecosystems = read(".github/dependabot.yml").matchAll(/^ {2}- package-ecosystem: (.+)$/gm);
    expect([...ecosystems].map(([, name]) => name)).toEqual(["npm", "docker", "github-actions"]);
  });

  it("still scans the image while a newer Next.js patch is waiting", () => {
    const [, ...jobs] = read(".github/workflows/portal.yml").split(/^ {2}(?=[\w-]+:\n {4}\S)/m);
    const blocking = jobs.filter((job) => /^(?:verify|scan):/.test(job));
    expect(blocking).toHaveLength(2);
    expect(blocking.join("")).not.toContain("check-next-patch");
  });

  it("ships the prober next to the web server, in the image and in a local build", () => {
    const { outDir } = JSON.parse(read("tsconfig.prober.json")).compilerOptions;
    expect(outDir).toBe(".next/standalone/prober");
    expect(dockerfile).toMatch(/^COPY --from=builder \/app\/\.next\/standalone \.\/$/m);
    expect(dockerfile).toContain("node_modules/.bin/tsc -p tsconfig.prober.json");
    expect(manifest.scripts.postbuild).toContain("tsc -p tsconfig.prober.json");
  });

  it("runs as a numeric user", () => {
    expect(dockerfile.match(/^USER .+$/gm)).toEqual(["USER 1001:1001"]);
  });

  it("gives every scanner exception an expiry date", () => {
    const exceptions = read(".trivyignore.yaml")
      .split(/^\s*- (?=id:)/m)
      .slice(1);
    for (const exception of exceptions) {
      expect(exception).toMatch(/^\s*expired_at: \d{4}-\d{2}-\d{2}$/m);
    }
  });

  it.each(["linux-x64-gnu", "darwin-arm64", "win32-x64-msvc"])(
    "keeps the %s binaries in the lockfile",
    (platform) => {
      expect(read("pnpm-lock.yaml")).toContain(`lightningcss-${platform}@`);
    },
  );
});
