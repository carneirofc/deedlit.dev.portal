interface HalftoneProps {
  /** Unique in the document: it names the SVG pattern. */
  id: string;
  /** Height in px over which the dots change size. */
  height: number;
  /** Dot radius at the top and at the bottom, in px. */
  from: number;
  to: number;
  /** Distance between dots, in px. */
  pitch?: number;
  className?: string;
}

/**
 * A printed tone: dots on a 45° screen that grow or shrink down the page. One
 * pattern column holds the whole gradient and repeats sideways, so any width
 * costs the same few dozen circles.
 */
export function Halftone({ id, height, from, to, pitch = 9, className = "" }: HalftoneProps) {
  const rows = Math.ceil(height / (pitch / 2));
  const dots = Array.from({ length: rows }, (_, row) => ({
    y: (row * pitch) / 2,
    r: Math.max(0, from + ((to - from) * row) / (rows - 1)),
    // Odd rows sit half a step across: split over the tile's two edges.
    xs: row % 2 ? [0, pitch] : [pitch / 2]
  }));

  return (
    <svg aria-hidden="true" width="100%" height={height} className={`pointer-events-none ${className}`}>
      <pattern id={id} width={pitch} height={height} patternUnits="userSpaceOnUse">
        {dots.flatMap(({ y, r, xs }) =>
          r < 0.25
            ? []
            : xs.map((x) => (
                <circle key={`${x}-${y}`} cx={x} cy={y} r={Number(r.toFixed(2))} fill="currentColor" />
              ))
        )}
      </pattern>
      <rect width="100%" height={height} fill={`url(#${id})`} />
    </svg>
  );
}
