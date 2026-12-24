import { RelativeTime } from "@/components/RelativeTime";
import { Horizon } from "@/components/scene/Horizon";
import { type RefreshAction, RefreshButton } from "@/features/services/components/RefreshButton";
import type { Headline } from "@/features/services/lib/board";
import { type DiscoveryFailure, PORTAL_EXPOSE_LABEL } from "@/features/services/types";

export interface Degraded {
  reason: DiscoveryFailure;
  since: string;
  /** False when there is no earlier list to fall back on. */
  servingLastGood: boolean;
}

interface BoardSceneProps {
  headline: Headline;
  collectedAt: string;
  degraded: Degraded | undefined;
  refreshAction: RefreshAction;
  /** How many services there are: with few to list, the view gets more room. */
  count: number;
  /** The skyline; absent when there is nothing to draw. */
  children?: React.ReactNode;
}

/** The view, and the sentence that sums it up. */
export function BoardScene({
  headline,
  collectedAt,
  degraded,
  refreshAction,
  count,
  children
}: BoardSceneProps) {
  const size = count === 0 ? "none" : count <= 4 ? "few" : "many";
  const alarm = headline.mood === "trouble" || headline.mood === "lost";

  return (
    <div className="watch">
      <div className="scene watch-scene" data-mood={headline.mood} data-size={size}>
        <Horizon id="watch" height={count === 0 ? 420 : 260} />
        {children}
        <div className="lamp" />
        <div className="rampart" />
      </div>

      <div className="watch-caption page-width">
        <div
          role={degraded ? "alert" : undefined}
          className={`slab w-fit max-w-lg py-4 pr-14 pl-5 ${alarm ? "on-pink" : ""}`}
        >
          <h1 className="font-display text-title font-bold text-balance">{headline.title}</h1>
          <p className="mt-1.5 line-clamp-3 text-ink-soft">{headline.detail}</p>
          {headline.mood === "empty" && (
            <p className="text-ink-soft">
              Label an Ingress <code className="font-mono text-ink">{PORTAL_EXPOSE_LABEL}=true</code>{" "}
              to put it here.
            </p>
          )}
          {degraded && (
            <p className="text-ink-soft">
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
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <RefreshButton action={refreshAction} />
            {!degraded && (
              <p className="text-xs text-ink-soft">
                Checked <RelativeTime iso={collectedAt} />
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
