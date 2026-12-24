"use client";

import "./globals.css";
import { fontVariables } from "@/app/fonts";
import { PageError } from "@/components/scene/PageError";

/**
 * The root layout itself failed, so this brings its own document. The inline
 * theme script is not available here (no nonce): it follows the system theme
 * once mounted, and is the light edition until then.
 */
export default function GlobalError(props: { error: unknown; retry: () => void }) {
  return (
    <html
      lang="en"
      className={fontVariables}
      ref={(html) => {
        const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
        html?.setAttribute("data-theme", dark ? "dark" : "light");
      }}
    >
      <body>
        <title>Portal error</title>
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
        <PageError {...props} />
      </body>
    </html>
  );
}
