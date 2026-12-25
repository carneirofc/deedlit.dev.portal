import { Panel } from "@/components/scene/Panel";
import { Plate } from "@/components/scene/Plate";
import { BoardTier } from "@/features/services/components/BoardTier";

export function BoardSkeleton() {
  return (
    <main>
      <BoardTier busy>
        <Panel className="tier-caption caption">
          <h1 className="title-lg">Looking over the cluster…</h1>
          <p className="text-muted">Finding services and checking that they answer.</p>
        </Panel>
        <Panel className="tier-art" art={<Plate scene="watch" />} />
        <Panel
          className="tier-skyline"
          art={
            <>
              <div className="sky" />
              <div className="lamp" />
            </>
          }
        />
      </BoardTier>
    </main>
  );
}
