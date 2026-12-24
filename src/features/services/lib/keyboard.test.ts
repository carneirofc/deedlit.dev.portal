import { describe, expect, it } from "vitest";
import { type Box, isMoveKey, isSearchShortcut, moveIndex } from "@/features/services/lib/keyboard";

const cell = (column: number, row: number, span = 1): Box => ({
  left: column * 110,
  top: row * 50,
  width: 100 * span + 10 * (span - 1),
  height: 40
});

/**
 * One wide down row, then three columns of uneven length read top to bottom:
 *
 *   0 0 0
 *   1 4 6
 *   2 5
 *   3
 */
const boxes: Box[] = [
  cell(0, 0, 3),
  cell(0, 1),
  cell(0, 2),
  cell(0, 3),
  cell(1, 1),
  cell(1, 2),
  cell(2, 1)
];

describe("moveIndex", () => {
  it("walks down a column, then on to the top of the next one", () => {
    expect(moveIndex(boxes, 0, "ArrowDown")).toBe(1);
    expect(moveIndex(boxes, 1, "ArrowDown")).toBe(2);
    expect(moveIndex(boxes, 3, "ArrowDown")).toBe(4);
    expect(moveIndex(boxes, 5, "ArrowDown")).toBe(6);
  });

  it("reaches every row by holding down, and stops on the last", () => {
    const visited = [0];
    for (let i = 0; i < boxes.length + 2; i++) {
      visited.push(moveIndex(boxes, visited[visited.length - 1], "ArrowDown"));
    }
    expect([...new Set(visited)]).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(visited.at(-1)).toBe(6);
  });

  it("goes up the column and into the down row above it", () => {
    expect(moveIndex(boxes, 5, "ArrowUp")).toBe(4);
    expect(moveIndex(boxes, 6, "ArrowUp")).toBe(0);
  });

  it("leaves for the search box from the first row only", () => {
    expect(moveIndex(boxes, 0, "ArrowUp")).toBe(-1);
    // No row above it, but the list has not started here: carry on backwards.
    expect(moveIndex([cell(0, 0), cell(1, 0)], 1, "ArrowUp")).toBe(0);
  });

  it("moves sideways to the row nearest level, one column at a time", () => {
    expect(moveIndex(boxes, 1, "ArrowRight")).toBe(4);
    expect(moveIndex(boxes, 3, "ArrowRight")).toBe(5);
    expect(moveIndex(boxes, 5, "ArrowRight")).toBe(6);
    expect(moveIndex(boxes, 6, "ArrowLeft")).toBe(4);
  });

  it("stays put at the left and right edges", () => {
    expect(moveIndex(boxes, 2, "ArrowLeft")).toBe(2);
    expect(moveIndex(boxes, 6, "ArrowRight")).toBe(6);
  });

  it("jumps to the ends, and copes with an empty or changed list", () => {
    expect(moveIndex(boxes, 4, "Home")).toBe(0);
    expect(moveIndex(boxes, 4, "End")).toBe(6);
    expect(moveIndex([], 0, "ArrowDown")).toBe(-1);
    expect(moveIndex(boxes, 99, "ArrowDown")).toBe(0);
  });
});

describe("isMoveKey", () => {
  it("accepts arrows, Home and End only", () => {
    expect(isMoveKey("ArrowLeft")).toBe(true);
    expect(isMoveKey("End")).toBe(true);
    expect(isMoveKey("Enter")).toBe(false);
    expect(isMoveKey("a")).toBe(false);
  });
});

describe("isSearchShortcut", () => {
  const press = (key: string, held: string[] = []) => ({
    key,
    ctrlKey: held.includes("Control"),
    metaKey: held.includes("Meta"),
    getModifierState: (name: string) => held.includes(name)
  });

  it("is a bare slash outside a text field", () => {
    expect(isSearchShortcut(press("/"), false)).toBe(true);
    expect(isSearchShortcut(press("/"), true)).toBe(false);
    expect(isSearchShortcut(press("k"), false)).toBe(false);
  });

  it("leaves browser shortcuts alone but accepts a slash typed with AltGr", () => {
    expect(isSearchShortcut(press("/", ["Control"]), false)).toBe(false);
    expect(isSearchShortcut(press("/", ["Meta"]), false)).toBe(false);
    expect(isSearchShortcut(press("/", ["Control", "AltGraph"]), false)).toBe(true);
  });
});
