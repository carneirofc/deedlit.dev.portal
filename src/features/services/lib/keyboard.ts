export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

const MOVE_KEYS = ["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Home", "End"] as const;
export type MoveKey = (typeof MOVE_KEYS)[number];

export function isMoveKey(key: string): key is MoveKey {
  return (MOVE_KEYS as readonly string[]).includes(key);
}

const SLACK = 2;

function overlapsAcross(a: Box, b: Box): boolean {
  return a.left < b.left + b.width - SLACK && b.left < a.left + a.width - SLACK;
}

function cheapest(boxes: Box[], cost: (box: Box) => [number, number] | null): number | null {
  let best: { index: number; cost: [number, number] } | null = null;
  boxes.forEach((box, index) => {
    const value = cost(box);
    if (!value) return;
    if (
      !best ||
      value[0] < best.cost[0] ||
      (value[0] === best.cost[0] && value[1] < best.cost[1])
    ) {
      best = { index, cost: value };
    }
  });
  return (best as { index: number } | null)?.index ?? null;
}

export function moveIndex(boxes: Box[], current: number, key: MoveKey): number {
  const from = boxes[current];
  if (!from) return boxes.length ? 0 : -1;

  switch (key) {
    case "Home":
      return 0;
    case "End":
      return boxes.length - 1;

    case "ArrowDown": {
      const below = cheapest(boxes, (box) =>
        box.top >= from.top + from.height - SLACK && overlapsAcross(box, from)
          ? [box.top, box.left]
          : null,
      );
      return below ?? Math.min(current + 1, boxes.length - 1);
    }

    case "ArrowUp": {
      const above = cheapest(boxes, (box) =>
        box.top + box.height <= from.top + SLACK && overlapsAcross(box, from)
          ? [-box.top, box.left]
          : null,
      );
      return above ?? current - 1;
    }

    case "ArrowLeft":
    case "ArrowRight": {
      const middle = from.top + from.height / 2;
      const side = cheapest(boxes, (box) => {
        const gap =
          key === "ArrowRight"
            ? box.left - (from.left + from.width)
            : from.left - (box.left + box.width);
        if (gap < -SLACK) return null;
        return [Math.round(gap), Math.abs(box.top + box.height / 2 - middle)];
      });
      return side ?? current;
    }
  }
}

interface KeyLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  getModifierState(key: string): boolean;
}

export function isSearchShortcut(event: KeyLike, typing: boolean): boolean {
  if (event.key !== "/" || typing) return false;
  return (!event.ctrlKey && !event.metaKey) || event.getModifierState("AltGraph");
}
