/** Merlons along a wall top, as path commands from the current point. */
function crenels(count: number, width: number, depth: number): string {
  return `h${width}v${depth}h${width}v-${depth}`.repeat(count);
}

const ARCH = "M310 700V470c0-70 44-112 90-140 46 28 90 70 90 140v230z";
/** A tower; the right-hand one is the same path moved across. */
const TOWER = "M150 700V230l-22-26v-52h24v20h26v-20h28v20h26v-20h24v52l-22 26v470z";
const TOWER_OFFSET = 416;

/** A few courses of stone, enough to give the wall a surface. */
const COURSES =
  "M-330 520h64M-250 540h40M-150 610h70M-60 590h44M20 520h60M60 540h50M-420 580h54M20 640h72M-220 660h60M720 520h60M760 540h44M730 610h70M860 580h54M168 370h34M186 384h36M172 560h40M192 574h34M584 390h34M604 404h30M588 540h40M280 400h22M284 540h18M500 420h20M498 580h28";

function GateTower({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <path className="gate-stone" d={TOWER} />
      <path className="gate-stone" d="M202 152V40h4v112z" />
      <path fill="var(--lavender)" d="M206 42l62 14-20 12 18 14-60 4z" />
      <path
        className="tower-lit"
        d="M186 300a8 10 0 0 1 16 0v34h-16zM186 450a8 10 0 0 1 16 0v34h-16z"
      />
    </g>
  );
}

/**
 * The gatehouse from the outside, portcullis down, with a glimpse of the towers
 * beyond. That glimpse is a fixed drawing: this page is public and must say
 * nothing about which services exist.
 */
export function Gate() {
  return (
    <svg
      viewBox="0 0 800 700"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      className="h-full w-full overflow-visible"
    >
      <clipPath id="gate-arch">
        <path d={ARCH} />
      </clipPath>

      {/* Curtain wall, running out of the picture on both sides, then the
          raised wall over the arch. */}
      <path className="gate-stone" d={`M-1600 700V452${crenels(100, 20, 16)}V700z`} />
      <path className="gate-stone" d={`M262 700V262${crenels(7, 20, 18)}V700z`} />
      <path className="tower-lit" d="M340 296h10v22h-10zM395 286h10v26h-10zM450 296h10v22h-10z" />
      <GateTower x={0} />
      <GateTower x={TOWER_OFFSET} />
      <path d={COURSES} stroke="var(--stone-edge)" strokeWidth="3" opacity="0.45" />

      <g clipPath="url(#gate-arch)">
        <path fill="var(--sky)" d="M300 320h200v380H300z" />
        <path fill="var(--ridge)" d="M300 548l40-34 36 20 40-40 44 36 40-26v196H300z" />
        <path
          className="gate-stone"
          d="M318 580v-62l-4-6v-14h7v5h6v-5h6v5h7v-5h6v14l-4 6v62zM372 580v-70h-5l15-32 15 32h-5v70zM420 580v-56c0-16 6-22 14-26v-12h3v12c8 4 14 10 14 26v56zM462 580v-86l9-20 9 20v86z"
        />
        <path className="tower-lit" d="M328 530h5v9h-5zM380 524h5v10h-5zM430 536h4v10h-4zM438 536h4v10h-4zM469 510h4v10h-4z" />
        <path fill="var(--ridge-near)" d="M300 572h200v128H300z" />
        <path fill="var(--lit)" opacity="0.55" d="M392 572h16l70 128H322z" />
        <g className="gate-bars" strokeWidth="6" fill="none">
          <path d="M328 300v360M364 300v360M400 300v360M436 300v360M472 300v360" />
          <path d="M300 430h200M300 500h200M300 570h200M300 640h200" />
          <path d="M328 655l0 20M364 655l0 20M400 655l0 20M436 655l0 20M472 655l0 20" strokeWidth="12" />
        </g>
      </g>
      <path d={ARCH} fill="none" stroke="var(--stone-edge)" strokeWidth="6" />
    </svg>
  );
}
