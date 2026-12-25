import localFont from "next/font/local";

const display = localFont({
  src: "../../assets/fonts/grenze-gotisch-latin-500-normal.woff2",
  weight: "500",
  variable: "--font-grenze",
  adjustFontFallback: "Times New Roman",
  fallback: ["Georgia", "serif"],
});

const text = localFont({
  src: [
    { path: "../../assets/fonts/zen-kaku-gothic-new-latin-400-normal.woff2", weight: "400" },
    { path: "../../assets/fonts/zen-kaku-gothic-new-latin-700-normal.woff2", weight: "700" },
  ],
  variable: "--font-zen",
  fallback: ["system-ui", "sans-serif"],
});

const mono = localFont({
  src: "../../assets/fonts/ibm-plex-mono-latin-400-normal.woff2",
  weight: "400",
  variable: "--font-plex",
  fallback: ["ui-monospace", "monospace"],
});

export const fontVariables = `${display.variable} ${text.variable} ${mono.variable}`;
