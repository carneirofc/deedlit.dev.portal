/** The gatehouse and the domain. Same drawing as `src/app/icon.svg`. */
export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg viewBox="0 0 32 32" aria-hidden="true" className="size-7 shrink-0">
        <path fill="var(--ink)" d="M2 31V12L7 3l5 9v4h8v-4l5-9 5 9v19z" />
        <path fill="var(--cyan)" d="M11 31v-5c0-3 2-5 5-7 3 2 5 4 5 7v5z" />
      </svg>
      <span className="font-display text-[1.375rem] font-bold leading-none">deedlit.dev</span>
    </span>
  );
}
