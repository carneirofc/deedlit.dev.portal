"use client";

import { useFormStatus } from "react-dom";

interface PendingSubmitButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "type" | "disabled"> {
  pendingChildren?: React.ReactNode;
}

export function PendingSubmitButton({
  children,
  pendingChildren,
  className,
  ...props
}: PendingSubmitButtonProps) {
  const { pending } = useFormStatus();

  return (
    <button {...props} type="submit" disabled={pending} aria-busy={pending} className={className}>
      {pending ? (pendingChildren ?? children) : children}
    </button>
  );
}
