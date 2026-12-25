import { cn } from "@carneirofc/ui";

const VARIANT = {
  solid: "button",
  small: "button button-small",
  icon: "icon-button",
} as const;

export function buttonClass(variant: keyof typeof VARIANT, extra?: string): string {
  return cn(VARIANT[variant], extra);
}
