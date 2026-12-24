"use client";

import { buttonClass } from "@/components/button-class";
import { Ruin } from "@/components/scene/Ruin";
import { ScenePage } from "@/components/scene/ScenePage";

/** The digest is the only part of a server error that reaches the browser. */
function digestOf(error: unknown): string | null {
  return error instanceof Error && "digest" in error ? String(error.digest) : null;
}

export function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = digestOf(error);

  return (
    <div className="flex min-h-[calc(100vh-7.75rem)] flex-col">
      <ScenePage id="fault" title="The portal itself broke" drawing={<Ruin />}>
        <p className="mt-3 text-ink-soft">
          This page failed to load. That says nothing about the services behind it.
        </p>
        {digest && (
          <p className="mt-2 text-ink-soft">
            Look for <code className="font-mono text-ink">{digest}</code> in the portal&apos;s logs.
          </p>
        )}
        <button type="button" onClick={retry} className={buttonClass("solid", "mt-6")}>
          Try again
        </button>
      </ScenePage>
    </div>
  );
}
