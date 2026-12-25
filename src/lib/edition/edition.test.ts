import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import {
  EDITIONS,
  editionCookie,
  editionFrom,
  editionScript,
  PAGE_COLOURS,
  parseEdition,
} from "@/lib/edition/edition";

function editionFromScript(cookie: string, prefersDark: boolean): string | undefined {
  const dataset: { theme?: string } = {};
  runInNewContext(editionScript, {
    document: { cookie, documentElement: { dataset } },
    matchMedia: () => ({ matches: prefersDark }),
  });
  return dataset.theme;
}

describe.each([
  ["editionScript", editionFromScript],
  ["editionFrom", editionFrom],
])("%s", (_name, editionShown) => {
  it.each(EDITIONS)("restores the stored %s edition over the system preference", (edition) => {
    const stored = editionCookie(edition).split(";")[0];
    expect(editionShown(`other=1; ${stored}; last=2`, edition !== "dark")).toBe(edition);
  });

  it.each([
    ["", true, "dark"],
    ["", false, "light"],
    ["deedlit-theme=neon", true, "dark"],
    ["deedlit-theme=darkest", false, "light"],
    ["not-deedlit-theme=comic", false, "light"],
  ])("falls back to the system preference for %j", (cookie, prefersDark, expected) => {
    expect(editionShown(cookie, prefersDark)).toBe(expected);
  });
});

describe("parseEdition", () => {
  it("accepts only known editions", () => {
    expect(EDITIONS.map(parseEdition)).toEqual([...EDITIONS]);
    expect(parseEdition("neon")).toBeNull();
    expect(parseEdition(undefined)).toBeNull();
  });
});

describe("PAGE_COLOURS", () => {
  it.each([
    ["light", ":root"],
    ["dark", 'html[data-theme="dark"]'],
  ] as const)("matches the %s page token", (edition, selector) => {
    const css = readFileSync(new URL("../../styles/tokens.css", import.meta.url), "utf8");
    const block = css.slice(css.indexOf(`${selector} {`));
    expect(block.match(/--page: (#[0-9a-f]{6});/)?.[1]).toBe(PAGE_COLOURS[edition]);
  });
});
