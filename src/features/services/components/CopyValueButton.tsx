"use client";

import { LuCheck, LuX } from "react-icons/lu";
import type { Copier } from "@/features/services/hooks/use-copy-feedback";
import { type CopyStatus, copyStatusFor } from "@/features/services/lib/copy-feedback";

const RESULT_TEXT: Record<CopyStatus, string> = {
  copied: "Copied",
  failed: "Clipboard unavailable",
};

interface CopyValueButtonProps {
  value: string;
  what: string;
  serviceName: string;
  icon: React.ComponentType<{ className?: string }>;
  copier: Copier;
}

export function CopyValueButton({
  value,
  what,
  serviceName,
  icon: Icon,
  copier,
}: CopyValueButtonProps) {
  const status = copyStatusFor(copier.feedback, value, what);
  const ResultIcon = status === "copied" ? LuCheck : status === "failed" ? LuX : Icon;

  return (
    <button
      type="button"
      onClick={() => copier.copy(value, what)}
      title={status ? RESULT_TEXT[status] : `Copy ${what}`}
      aria-label={`Copy ${what} for ${serviceName}`}
      className="copy-button"
    >
      <ResultIcon aria-hidden />
      {status && (
        <span aria-hidden="true" className="copy-result">
          {RESULT_TEXT[status]}
        </span>
      )}
    </button>
  );
}
