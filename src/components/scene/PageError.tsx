"use client";

import { buttonClass } from "@/components/button-class";
import { Opener } from "@/components/scene/Opener";

function digestOf(error: unknown): string | null {
  return error instanceof Error && "digest" in error ? String(error.digest) : null;
}

export function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = digestOf(error);

  return (
    <main className="py-6">
      <Opener scene="ruin" alarm>
        <h1 className="title-lg">The portal itself broke</h1>
        <p className="mt-3">
          This page failed to load. That says nothing about the services behind it.
        </p>
        {digest && (
          <p className="mt-2">
            Look for <code className="font-mono">{digest}</code> in the portal&apos;s logs.
          </p>
        )}
        <button type="button" onClick={retry} className={buttonClass("solid", "mt-5")}>
          Try again
        </button>
      </Opener>
    </main>
  );
}
