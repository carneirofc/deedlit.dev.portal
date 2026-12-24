import { Halftone } from "@/components/scene/Halftone";

/**
 * Sky, moon and the far ridge: the backdrop every scene shares. Purely
 * decorative, so all of it is hidden from assistive technology.
 */
export function Horizon({ id, height = 260 }: { id: string; height?: number }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <Halftone
        id={`${id}-sky`}
        height={height}
        from={3.4}
        to={0.2}
        className="absolute inset-x-0 top-0 text-[var(--sky-dot)]"
      />
      <svg
        viewBox="0 0 120 120"
        aria-hidden="true"
        className="absolute top-[8%] right-[12%] h-[62%] max-h-[min(18rem,48vw)] overflow-visible"
      >
        <defs>
          <pattern id={`${id}-moon`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <circle cx="2.5" cy="2.5" r="1.3" fill="var(--moon-dot)" />
          </pattern>
        </defs>
        <circle cx="60" cy="60" r="58" fill="var(--moon)" stroke="var(--sky)" strokeWidth="3" />
        {/* The shaded limb: the disc minus a second disc shifted towards the light. */}
        <path d="M60 2a58 58 0 1 0 0 116 72 72 0 0 1 0-116z" fill={`url(#${id}-moon)`} />
      </svg>
      <svg
        viewBox="0 0 1200 100"
        preserveAspectRatio="xMidYMax slice"
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-[52%] max-h-60 w-full"
      >
        <path
          fill="var(--ridge)"
          d="M0 62 90 44l60 12 96-34 70 26 84-12 72 20 110-38 66 24 90-16 98 30 74-24 86 20 104-34 100 26v64H0z"
        />
        <path
          fill="var(--ridge-near)"
          d="M0 82l130-14 118 12 150-20 126 18 160-12 140 14 122-20 134 16 120-10v34H0z"
        />
      </svg>
    </div>
  );
}
