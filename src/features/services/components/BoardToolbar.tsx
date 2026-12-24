import type { RefObject } from "react";
import { FiSearch } from "react-icons/fi";
import type { ServiceSummary, StatusFilter } from "@/features/services/lib/summary";

const FILTERS: { value: StatusFilter; label: string; count: keyof ServiceSummary }[] = [
  { value: "all", label: "All", count: "total" },
  { value: "down", label: "Down", count: "down" },
  { value: "up", label: "Up", count: "up" },
  { value: "unknown", label: "Not probed", count: "unknown" }
];

interface BoardToolbarProps {
  searchRef: RefObject<HTMLInputElement | null>;
  query: string;
  onQuery: (query: string) => void;
  status: StatusFilter;
  onStatus: (status: StatusFilter) => void;
  summary: ServiceSummary;
}

export function BoardToolbar({
  searchRef,
  query,
  onQuery,
  status,
  onStatus,
  summary
}: BoardToolbarProps) {
  return (
    <div className="sticky top-0 z-30 bg-ground">
      <div className="page-width flex flex-wrap items-center gap-x-6 gap-y-2 py-3">
        <label className="relative flex w-full items-center sm:w-80 lg:w-96">
          <span className="sr-only">Search services</span>
          <FiSearch className="pointer-events-none absolute left-3 size-4 text-ink-soft" aria-hidden />
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(event) => onQuery(event.target.value)}
            placeholder="Where to?"
            aria-keyshortcuts="/"
            autoComplete="off"
            spellCheck={false}
            className="h-10 w-full border-2 border-rule-strong bg-panel pr-10 pl-9 text-[1rem] placeholder:text-ink-soft focus:border-lavender focus:outline-none sm:text-sm"
          />
          {!query && (
            <kbd className="key pointer-events-none absolute right-2.5 max-sm:hidden">/</kbd>
          )}
        </label>

        <fieldset className="flex flex-wrap">
          <legend className="sr-only">Filter by health</legend>
          {FILTERS.map(({ value, label, count }) => (
            <button
              key={value}
              type="button"
              aria-pressed={status === value}
              onClick={() => onStatus(value)}
              className="slant min-h-9 px-3 text-xs font-semibold whitespace-nowrap text-ink-soft transition-colors duration-100 [--cut:0.5rem] hover:text-ink aria-pressed:text-ground aria-pressed:[--fill:var(--ink)]"
            >
              {label} <span className="tabular-nums">{summary[count]}</span>
            </button>
          ))}
        </fieldset>

        <p className="ml-auto flex items-center gap-2 text-2xs text-ink-soft max-xl:hidden">
          <kbd className="key">↑</kbd>
          <kbd className="key">↓</kbd>
          <kbd className="key">←</kbd>
          <kbd className="key">→</kbd> move
          <kbd className="key ml-3">Enter</kbd> open
        </p>
      </div>
    </div>
  );
}
