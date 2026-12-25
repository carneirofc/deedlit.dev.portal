import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { fontVariables } from "@/app/fonts";
import { editionScript, PAGE_COLOURS } from "@/lib/edition/edition";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Service Portal | deedlit.dev",
    template: "%s | deedlit.dev portal",
  },
  description: "Private dashboard for the deedlit.dev cluster's services.",
  applicationName: "deedlit.dev portal",
  robots: { index: false, follow: false },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: PAGE_COLOURS.light },
    { media: "(prefers-color-scheme: dark)", color: PAGE_COLOURS.dark },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <html lang="en" className={fontVariables} suppressHydrationWarning>
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: a constant script that must run before first paint, under the request nonce */}
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: editionScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
