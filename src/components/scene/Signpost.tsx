/** Two boards on a post, neither pointing anywhere useful. */
export function Signpost() {
  return (
    <svg viewBox="0 0 120 200" aria-hidden="true" className="h-full overflow-visible">
      <path className="tower-body" d="M55 200V26l6-10 6 10v174z" />
      <path className="tower-body" d="M20 44l78-10 14 12-11 14-81 10-6-14z" />
      <path className="tower-body" d="M100 86l-76-8-16 13 13 14 79 8 5-14z" />
      <text
        x="60"
        y="62"
        transform="rotate(-7 60 60)"
        textAnchor="middle"
        fill="var(--stone-edge)"
        className="font-display lining-nums text-[1.375rem] font-bold"
      >
        404
      </text>
      <path stroke="var(--stone-edge)" strokeWidth="2" d="M34 94l22 2M62 97l10 1M78 99l8 1M34 102l10 1M50 104l28 2.500" />
      <path className="tower-body" d="M40 200c4-12 12-16 21-16s18 4 24 16z" />
    </svg>
  );
}
