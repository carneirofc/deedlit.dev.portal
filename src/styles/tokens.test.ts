import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Slanted fills are painted on pseudo-elements, which contrast checkers in the
 * browser cannot see through. So the pairs are checked here, at the source.
 */
const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");

function tokensOf(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  const block = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]));
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** [foreground, background, minimum]: 4.5 for text, 3 for control outlines. */
const PAIRS: [string, string, number][] = [
  ...["ground", "panel", "raised"].flatMap((bg): [string, string, number][] => [
    ["ink", bg, 4.5],
    ["ink-soft", bg, 4.5],
    ["cyan", bg, 4.5],
    ["pink", bg, 4.5]
  ]),
  ["on-accent", "pink", 4.5],
  ["on-accent", "lavender", 4.5],
  ["ground", "ink", 4.5],
  ["rule-strong", "ground", 3],
  ["rule-strong", "panel", 3],
  ["lavender", "ground", 3],
  ["lavender", "panel", 3],
  // Glyphs on a service's plate, and the fog outline of an unprobed tower.
  ["lit", "stone", 3],
  ["fog", "mist", 3]
];

describe.each([
  ["light", ":root"],
  ["dark", 'html[data-theme="dark"]']
])("%s theme contrast", (_, selector) => {
  const tokens = tokensOf(selector);

  it.each(PAIRS)("%s on %s is at least %s:1", (foreground, background, minimum) => {
    expect(contrast(tokens[foreground], tokens[background])).toBeGreaterThanOrEqual(minimum);
  });
});
