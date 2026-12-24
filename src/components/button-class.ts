import { cn } from "@carneirofc/ui";

const BASE =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold transition-colors duration-100 disabled:cursor-progress disabled:opacity-70";

const VARIANT = {
  /** The one main action of a screen. */
  solid:
    "slant min-h-11 px-6 text-sm text-ground [--fill:var(--ink)] hover:text-on-accent hover:[--fill:var(--lavender)]",
  /** Everything else that needs to look like a button. */
  line: "min-h-9 border border-rule-strong px-3 text-xs hover:bg-ink hover:text-ground",
  /** An icon on its own; give it an `aria-label`. */
  icon: "size-9 text-ink-soft hover:bg-raised hover:text-ink"
} as const;

/** Shared by `<button>` and `<Link>`, which is why it is a class and not a component. */
export function buttonClass(variant: keyof typeof VARIANT, extra?: string): string {
  return cn(BASE, VARIANT[variant], extra);
}
