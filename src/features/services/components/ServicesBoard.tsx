"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { buttonClass } from "@/components/button-class";
import { BoardScene, type Degraded } from "@/features/services/components/BoardScene";
import { BoardToolbar } from "@/features/services/components/BoardToolbar";
import type { RefreshAction } from "@/features/services/components/RefreshButton";
import { ServiceSection } from "@/features/services/components/ServiceSection";
import { Skyline } from "@/features/services/components/Skyline";
import { useBoardKeys } from "@/features/services/hooks/use-board-keys";
import { useCopyFeedback } from "@/features/services/hooks/use-copy-feedback";
import {
  bestMatch,
  boardOrder,
  describeBoard,
  splitBoard
} from "@/features/services/lib/board";
import {
  filterServices,
  groupByCategory,
  type StatusFilter,
  summarize
} from "@/features/services/lib/summary";
import type { LocalServiceApp, ServiceHealthMap } from "@/features/services/types";

interface ServicesBoardProps {
  apps: LocalServiceApp[];
  health: ServiceHealthMap;
  /** When the probes behind `health` ran. */
  collectedAt: string;
  /** Set when discovery is failing and this is the last good view (or none). */
  degraded?: Degraded;
  /** Server action: re-probes (unless rate-limited) and revalidates the page. */
  refreshAction: RefreshAction;
}

/** Past this many rows, descriptions are cut to one line to save scrolling. */
const CROWDED = 12;

/** The service a pointer or focus event happened on. */
function serviceIdAt(event: React.SyntheticEvent): string | null {
  const row = (event.target as Element).closest<HTMLElement>("[data-service-id]");
  return row?.dataset.serviceId ?? null;
}

/**
 * The services page. Discovery and probing happen on the server and arrive as
 * props; this is a client component for the search, the filter, the keyboard
 * and the link between a row and its tower.
 */
export function ServicesBoard({
  apps,
  health,
  collectedAt,
  degraded,
  refreshAction
}: ServicesBoardProps) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [pointedId, setPointedId] = useState<string | null>(null);
  const copier = useCopyFeedback();
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const { summary, headline, skyline } = useMemo(() => {
    const totals = summarize(apps, health);
    const downNames = splitBoard(apps, health).down.map((app) => app.name);
    return {
      summary: totals,
      headline: describeBoard(totals, downNames, degraded),
      skyline: groupByCategory(apps).flatMap((group) => group.apps)
    };
  }, [apps, health, degraded]);

  const { board, shown, target } = useMemo(() => {
    const sections = splitBoard(filterServices(apps, health, query, status), health);
    const ordered = boardOrder(sections);
    return { board: sections, shown: ordered, target: bestMatch(ordered, query) };
  }, [apps, health, query, status]);

  const shownIds = useMemo(() => new Set(shown.map((app) => app.id)), [shown]);
  const targetId = target?.id ?? null;

  const clear = useCallback(() => {
    setQuery("");
    setStatus("all");
  }, []);
  useBoardKeys({ searchRef, listRef, targetId, onClear: clear });

  const section = { health, copier, targetId };

  return (
    <main>
      <BoardScene
        headline={headline}
        collectedAt={collectedAt}
        degraded={degraded}
        refreshAction={refreshAction}
        count={apps.length}
      >
        {apps.length > 0 && (
          <Skyline
            apps={skyline}
            health={health}
            activeId={pointedId ?? targetId}
            shownIds={shownIds}
            onPoint={setPointedId}
          />
        )}
      </BoardScene>

      {apps.length > 0 && (
        <BoardToolbar
          searchRef={searchRef}
          query={query}
          onQuery={setQuery}
          status={status}
          onStatus={setStatus}
          summary={summary}
        />
      )}

      {/* biome-ignore lint/a11y/noStaticElementInteractions: only mirrors which row is pointed at onto the skyline; every action is on the rows' own links and buttons. */}
      <div
        ref={listRef}
        className="page-width pt-5 pb-10"
        onPointerOver={(event) => setPointedId(serviceIdAt(event))}
        onPointerLeave={() => setPointedId(null)}
        onFocus={(event) => setPointedId(serviceIdAt(event))}
        onBlur={() => setPointedId(null)}
      >
        {apps.length > 0 && shown.length === 0 && (
          <div className="flex flex-wrap items-center gap-4">
            <p>No service matches that.</p>
            <button type="button" className={buttonClass("line")} onClick={clear}>
              Show all {summary.total}
            </button>
          </div>
        )}

        {board.down.length > 0 && (
          <ServiceSection id="down" label="Down" apps={board.down} trouble {...section} />
        )}
        <div
          className="service-columns"
          data-crowded={shown.length > CROWDED}
          // From the full list, not the matches, so typing does not resize columns.
          style={{ "--max-columns": Math.min(4, apps.length) } as React.CSSProperties}
        >
          {board.groups.map((group) => (
            <ServiceSection
              key={group.category}
              id={group.category}
              label={group.label}
              apps={group.apps}
              {...section}
            />
          ))}
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {copier.feedback?.message ??
          (query || status !== "all" ? `${shown.length} of ${summary.total} services shown` : "")}
      </p>
    </main>
  );
}
