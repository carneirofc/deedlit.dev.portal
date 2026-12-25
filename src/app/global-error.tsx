"use client";

import "./globals.css";
import { fontVariables } from "@/app/fonts";
import { PageError } from "@/components/scene/PageError";
import { editionFrom } from "@/lib/edition/edition";

export default function GlobalError(props: { error: unknown; retry: () => void }) {
  return (
    <html
      lang="en"
      className={fontVariables}
      ref={(html) => {
        const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
        html?.setAttribute("data-theme", editionFrom(document.cookie, prefersDark));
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
