import { TOWERS } from "@/components/scene/towers";
import type { HealthState, ServiceCategory } from "@/features/services/types";

/**
 * The clip shapes and the fog tone the towers refer to. Rendered once per page,
 * and never `display: none`: a pattern in a hidden subtree paints nothing.
 */
export function TowerDefs() {
  return (
    <svg aria-hidden="true" width="0" height="0" className="absolute">
      <clipPath id="tower-stump">
        <path d="M-5 105V60l12-8 5 9 7-14 6 11 6-7 14 10v44z" />
      </clipPath>
      <pattern id="fog" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="5" height="5" fill="var(--mist)" />
        <circle cx="2.5" cy="2.5" r="0.9" fill="var(--fog)" />
      </pattern>
    </svg>
  );
}

/** What is left of the crown: squared blocks at the foot of the stump. */
const RUBBLE =
  "M31 100l1-11 9-3 4 5-1 9zM46 100l2-7 7 1 1 6zM39 85l3-8 8 2-1 8-6 2zM-9 100l1-7 7-2 3 9z";

/**
 * One service, drawn. Up is whole and lit; unknown is a shape in the fog; down
 * has lost its crown. The state comes from `data-state` on the wrapper
 * (`scene.css`), only the broken shape needs different markup.
 */
export function Tower({ category, state }: { category: ServiceCategory; state: HealthState }) {
  const { body, lit } = TOWERS[category] ?? TOWERS.other;

  return (
    <svg viewBox="0 0 40 100" aria-hidden="true">
      {state === "down" ? (
        <>
          <path className="tower-body" clipPath="url(#tower-stump)" d={body} />
          <path className="tower-body" d={RUBBLE} />
        </>
      ) : (
        <>
          <path className="tower-body" d={body} />
          <path className="tower-lit" d={lit} />
        </>
      )}
    </svg>
  );
}

/** A single standing tower that fills the height of its parent. */
export function LitTower({ category }: { category: ServiceCategory }) {
  return (
    <div className="tower aspect-[2/5] h-full [--tower-height:100%]" data-state="up">
      <Tower category={category} state="up" />
    </div>
  );
}
