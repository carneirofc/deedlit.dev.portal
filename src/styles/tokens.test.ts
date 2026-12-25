import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");

function tokensOf(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  const block = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]),
  );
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

const PAIRS: [string, string, number][] = [
  ...["page", "face", "caption", "raised"].flatMap((bg): [string, string, number][] => [
    ["text", bg, 4.5],
    ["muted", bg, 4.5],
    ["cyan", bg, 4.5],
    ["pink", bg, 4.5],
  ]),
  ["cyan", "marker", 4.5],
  ["on-accent", "cyan", 4.5],
  ["on-accent", "pink", 4.5],
  ["on-accent", "lavender", 4.5],
  ["on-accent", "chosen", 4.5],
  ["lavender", "page", 3],
  ["lavender", "face", 3],
  ["lavender", "caption", 3],
  ["stone", "sky", 1.5],
  ["lit", "stone", 3],
  ["fog", "mist", 3],
];

describe.each([
  ["print", ":root"],
  ["night", 'html[data-theme="dark"]'],
  ["comic", 'html[data-theme="comic"]'],
])("%s edition contrast", (_, selector) => {
  const tokens = tokensOf(selector);

  it.each(PAIRS)("%s on %s is at least %s:1", (foreground, background, minimum) => {
    expect(contrast(tokens[foreground], tokens[background])).toBeGreaterThanOrEqual(minimum);
  });
});
