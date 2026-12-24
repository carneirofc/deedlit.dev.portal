import { Horizon } from "@/components/scene/Horizon";

/** The same scene before anyone has looked: same height, so nothing jumps. */
export function BoardSkeleton() {
  return (
    <main className="watch" aria-busy="true">
      <div className="scene watch-scene" aria-busy="true">
        <Horizon id="watch-loading" />
        <div className="lamp" />
        <div className="rampart" />
      </div>
      <div className="watch-caption page-width">
        <div className="slab w-fit max-w-lg py-4 pr-14 pl-5">
          <h1 className="font-display text-title font-bold">Looking over the cluster…</h1>
          <p className="mt-1.5 text-ink-soft">Finding services and checking that they answer.</p>
        </div>
      </div>
    </main>
  );
}
