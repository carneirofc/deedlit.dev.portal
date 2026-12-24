"use client";

import { useActionState } from "react";
import { FiRefreshCw } from "react-icons/fi";
import { buttonClass } from "@/components/button-class";
import { PendingSubmitButton } from "@/components/PendingSubmitButton";
import type { RefreshState } from "@/features/services/types";

export type RefreshAction = (previous: RefreshState) => Promise<RefreshState>;

const INITIAL: RefreshState = { refreshed: null };

/**
 * Disabled while a re-probe runs: it can take several seconds, and a button
 * that stays clickable invites repeat clicks that burn the refresh budget.
 */
export function RefreshButton({ action }: { action: RefreshAction }) {
  const [state, formAction] = useActionState(action, INITIAL);

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <PendingSubmitButton
        title="Run the health checks again"
        className={buttonClass("line")}
        pendingChildren={
          <>
            <FiRefreshCw className="size-3.5 motion-safe:animate-spin" aria-hidden />
            Checking…
          </>
        }
      >
        <FiRefreshCw className="size-3.5" aria-hidden />
        Check again
      </PendingSubmitButton>
      <p role="status" className="text-xs">
        {state.refreshed === false && "Too many checks this minute. Showing the last one."}
      </p>
    </form>
  );
}
