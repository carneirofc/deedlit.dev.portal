import { cn } from "@carneirofc/ui";
import { RelativeTime } from "@/components/RelativeTime";
import { Panel } from "@/components/scene/Panel";
import { Plate } from "@/components/scene/Plate";
import { BoardTier } from "@/features/services/components/BoardTier";
import { type RefreshAction, RefreshButton } from "@/features/services/components/RefreshButton";
import type { Headline } from "@/features/services/lib/board";
import { type DiscoveryFailure, PORTAL_EXPOSE_LABEL } from "@/features/services/types";

export interface Degraded {
  reason: DiscoveryFailure;
  since: string;
  servingLastGood: boolean;
}

interface BoardSceneProps {
  headline: Headline;
  collectedAt: string;
  degraded: Degraded | undefined;
  refreshAction: RefreshAction;
  skyline: React.ReactNode;
}

export function BoardScene({
  headline,
  collectedAt,
  degraded,
  refreshAction,
  skyline,
}: BoardSceneProps) {
  const alarm = headline.mood === "trouble" || headline.mood === "lost";

  return (
    <BoardTier mood={headline.mood}>
      <Panel
        role={degraded ? "alert" : undefined}
        className={cn("tier-caption lands", alarm ? "on-pink" : "caption")}
      >
        <h1 className="title-lg">{headline.title}</h1>
        <p className="line-clamp-3 text-muted">{headline.detail}</p>
        {headline.mood === "empty" && (
          <p className="text-muted">
            Label an Ingress <code className="font-mono text-text">{PORTAL_EXPOSE_LABEL}=true</code>{" "}
            to put it here.
          </p>
        )}
        {degraded && (
          <p className="text-muted">
            Failing since <RelativeTime iso={degraded.since} />.{" "}
            {degraded.servingLastGood ? (
              <>
                This list is from <RelativeTime iso={collectedAt} /> and may be out of date.
              </>
            ) : (
              "There is no earlier list to show."
            )}
          </p>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2">
          <RefreshButton action={refreshAction} />
          {!degraded && (
            <p className="text-xs text-muted">
              Checked <RelativeTime iso={collectedAt} />
            </p>
          )}
        </div>
      </Panel>

      {skyline ? (
        <>
          <Panel className="tier-art lands" art={<Plate scene="watch" />} />
          <Panel
            className="tier-skyline lands"
            art={
              <>
                <div className="sky" />
                {skyline}
                <div className="lamp" />
              </>
            }
          />
        </>
      ) : (
        <Panel className="tier-wide lands" art={<Plate scene="road" />} />
      )}
    </BoardTier>
  );
}
