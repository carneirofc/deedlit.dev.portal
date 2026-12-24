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
      <clipPath id="tower-crown">
        <path d="M-5-5h55v66l-14-10-6 7-6-11-7 14-5-9-12 8z" />
      </clipPath>
      <pattern id="fog" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="5" height="5" fill="var(--mist)" />
        <circle cx="2.5" cy="2.5" r="0.9" fill="var(--fog)" />
      </pattern>
    </svg>
  );
}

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
          <g transform="translate(22 30) rotate(52 20 40)">
            <path className="tower-body" clipPath="url(#tower-crown)" d={body} />
          </g>
          <path className="tower-body" clipPath="url(#tower-stump)" d={body} />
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
