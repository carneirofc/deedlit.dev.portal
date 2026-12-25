import type { RefObject } from "react";
import { LuSearch } from "react-icons/lu";
import type { ServiceSummary, StatusFilter } from "@/features/services/lib/summary";

const FILTERS: { value: StatusFilter; label: string; count: keyof ServiceSummary }[] = [
  { value: "all", label: "All", count: "total" },
  { value: "down", label: "Down", count: "down" },
  { value: "up", label: "Up", count: "up" },
  { value: "unknown", label: "Not probed", count: "unknown" },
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
  summary,
}: BoardToolbarProps) {
  return (
    <div className="toolbar">
      <div className="page">
        <label className="search">
          <span className="sr-only">Search services</span>
          <LuSearch aria-hidden />
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(event) => onQuery(event.target.value)}
            placeholder="Where to?"
            aria-keyshortcuts="/"
            autoComplete="off"
            spellCheck={false}
          />
          {!query && <kbd className="key max-sm:hidden">/</kbd>}
        </label>

        <fieldset className="picker health-filter">
          <legend className="sr-only">Filter by health</legend>
          {FILTERS.map(({ value, label, count }) => (
            <button
              key={value}
              type="button"
              aria-pressed={status === value}
              data-alarm={value === "down"}
              onClick={() => onStatus(value)}
              className="panel picker-option"
            >
              {label} <span className="tabular-nums">{summary[count]}</span>
            </button>
          ))}
        </fieldset>

        <p className="ml-auto flex items-center gap-2 text-2xs text-muted max-xl:hidden">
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
