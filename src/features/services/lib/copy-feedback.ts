export type CopyStatus = "copied" | "failed";

export interface CopyFeedback {
  key: string;
  status: CopyStatus;
  message: string;
}

export const COPY_FEEDBACK_MS = 2_000;

export function copyKey(value: string, what: string): string {
  return `${what}\u0000${value}`;
}

export async function copyToClipboard(
  value: string,
  what: string,
  clipboard: Pick<Clipboard, "writeText"> | undefined,
): Promise<CopyFeedback> {
  const key = copyKey(value, what);
  try {
    if (!clipboard) throw new Error("no clipboard");
    await clipboard.writeText(value);
    return { key, status: "copied", message: `Copied ${what}: ${value}` };
  } catch {
    return { key, status: "failed", message: "Clipboard unavailable" };
  }
}

export function copyStatusFor(
  feedback: CopyFeedback | null,
  value: string,
  what: string,
): CopyStatus | null {
  return feedback?.key === copyKey(value, what) ? feedback.status : null;
}
