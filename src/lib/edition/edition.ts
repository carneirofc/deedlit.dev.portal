export const EDITIONS = ["light", "dark", "comic"] as const;

export type Edition = (typeof EDITIONS)[number];

const EDITION_COOKIE = "deedlit-theme";

export const PAGE_COLOURS = { light: "#edf4ff", dark: "#0a0c13" } as const;

export const editionScript = `
(() => {
  const stored = document.cookie.match(/(?:^|; )${EDITION_COOKIE}=(${EDITIONS.join("|")})(?:;|$)/);
  const preferred = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  document.documentElement.dataset.theme = stored ? stored[1] : preferred;
})();
`;

export function parseEdition(value: string | undefined): Edition | null {
  return EDITIONS.find((edition) => edition === value) ?? null;
}

export function editionFrom(cookies: string, prefersDark: boolean): Edition {
  const stored = cookies
    .split("; ")
    .find((cookie) => cookie.startsWith(`${EDITION_COOKIE}=`))
    ?.slice(EDITION_COOKIE.length + 1);
  return parseEdition(stored) ?? (prefersDark ? "dark" : "light");
}

export function editionCookie(edition: Edition): string {
  return `${EDITION_COOKIE}=${edition}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`;
}
