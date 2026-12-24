import { useCallback, useEffect, useRef, useState } from "react";
import {
  COPY_FEEDBACK_MS,
  type CopyFeedback,
  copyToClipboard
} from "@/features/services/lib/copy-feedback";

export interface Copier {
  copy: (value: string, what: string) => void;
  /** The latest result; each button shows it only if it is its own. */
  feedback: CopyFeedback | null;
}

/** One result at a time: a new copy replaces the last and restarts the timer. */
export function useCopyFeedback(): Copier {
  const [feedback, setFeedback] = useState<CopyFeedback | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = useCallback(async (value: string, what: string) => {
    setFeedback(await copyToClipboard(value, what, navigator.clipboard));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setFeedback(null), COPY_FEEDBACK_MS);
  }, []);

  return { copy, feedback };
}
