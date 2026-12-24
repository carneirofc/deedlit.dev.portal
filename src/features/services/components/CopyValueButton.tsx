"use client";

import { FiCheck, FiX } from "react-icons/fi";
import type { Copier } from "@/features/services/hooks/use-copy-feedback";
import { type CopyStatus, copyStatusFor } from "@/features/services/lib/copy-feedback";

const RESULT_TEXT: Record<CopyStatus, string> = {
  copied: "Copied",
  failed: "Clipboard unavailable"
};

interface CopyValueButtonProps {
  value: string;
  /** What the value is ("hostname", "URL", …); also names the button. */
  what: string;
  serviceName: string;
  /** The idle icon; a check or a cross replaces it while there is a result. */
  icon: React.ComponentType<{ className?: string }>;
  copier: Copier;
}

/**
 * Copies one value and shows the result on itself. The label is `aria-hidden`:
 * the board's `aria-live` region already announces it.
 */
export function CopyValueButton({
  value,
  what,
  serviceName,
  icon: Icon,
  copier
}: CopyValueButtonProps) {
  const status = copyStatusFor(copier.feedback, value, what);
  const ResultIcon = status === "copied" ? FiCheck : status === "failed" ? FiX : Icon;

  return (
    <button
      type="button"
      onClick={() => copier.copy(value, what)}
      title={status ? RESULT_TEXT[status] : `Copy ${what}`}
      aria-label={`Copy ${what} for ${serviceName}`}
      className="relative grid size-7 shrink-0 place-items-center text-ink-soft transition-colors duration-100 hover:bg-ink hover:text-ground"
    >
      <ResultIcon className="size-3.5" aria-hidden />
      {status && (
        <span
          aria-hidden="true"
          className="absolute right-0 bottom-full z-20 mb-1 bg-ink px-2 py-1 text-2xs font-semibold whitespace-nowrap text-ground"
        >
          {RESULT_TEXT[status]}
        </span>
      )}
    </button>
  );
}
