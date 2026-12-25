import { describe, expect, it } from "vitest";
import { bestMatch, boardOrder, describeBoard, splitBoard } from "@/features/services/lib/board";
import { summarize } from "@/features/services/lib/summary";
import type { HealthState, LocalServiceApp, ServiceHealthMap } from "@/features/services/types";

const at = "2026-10-24T00:00:00.000Z";

function app(id: string, overrides: Partial<LocalServiceApp> = {}): LocalServiceApp {
  return {
    id,
    name: id,
    host: `${id}.example.com`,
    url: `https://${id}.example.com`,
    description: "",
    category: "ops",
    icon: "generic",
    order: 0,
    ...overrides,
  };
}

function healthOf(states: Record<string, HealthState>): ServiceHealthMap {
  return Object.fromEntries(
    Object.entries(states).map(([id, state]) => [id, { state, responseTime: 12, checkedAt: at }]),
  );
}

function headline(states: HealthState[], degraded?: Parameters<typeof describeBoard>[2]) {
  const apps = states.map((_, i) => app(`s${i}`));
  const health = healthOf(Object.fromEntries(states.map((state, i) => [`s${i}`, state])));
  const names = splitBoard(apps, health).down.map((a) => a.name);
  return describeBoard(summarize(apps, health), names, degraded);
}

describe("splitBoard", () => {
  const apps = [
    app("keep", { category: "ops" }),
    app("books", { category: "media" }),
    app("vault", { category: "auth" }),
    app("lamp", { category: "other" }),
  ];

  it("puts down services before every category, whatever their own is", () => {
    const board = splitBoard(
      apps,
      healthOf({ keep: "up", books: "up", vault: "down", lamp: "down" }),
    );
    expect(board.down.map((a) => a.id)).toEqual(["vault", "lamp"]);
    expect(boardOrder(board).map((a) => a.id)).toEqual(["vault", "lamp", "keep", "books"]);
  });

  it("lists each service exactly once", () => {
    const board = splitBoard(apps, healthOf({ books: "down" }));
    expect(boardOrder(board)).toHaveLength(apps.length);
    expect(board.groups.map((g) => g.category)).toEqual(["ops", "auth", "other"]);
  });

  it("does not treat an unprobed service as down", () => {
    expect(splitBoard(apps, {}).down).toEqual([]);
  });
});

describe("bestMatch", () => {
  const ordered = [
    app("photos", { name: "Photographs", description: "graphs of nothing" }),
    app("board", { name: "Status Graphs" }),
    app("graf", { name: "Grafana" }),
  ];

  it("prefers the start of the name, then the start of a word", () => {
    expect(bestMatch(ordered, "gra")?.id).toBe("graf");
    expect(bestMatch(ordered.slice(0, 2), " GRA ")?.id).toBe("board");
  });

  it("falls back to the first listed match", () => {
    expect(bestMatch(ordered, "example.com")?.id).toBe("photos");
  });

  it("has no target for an empty search or no results", () => {
    expect(bestMatch(ordered, "  ")).toBeNull();
    expect(bestMatch([], "gra")).toBeNull();
  });
});

describe("describeBoard", () => {
  it("says so when everything answers", () => {
    expect(headline(["up", "up", "up"])).toEqual({
      mood: "calm",
      title: "All 3 answering",
      detail: "Median reply 12 ms.",
    });
  });

  it("does not claim more than was probed", () => {
    expect(headline(["up", "unknown"])).toMatchObject({
      title: "1 answering",
      detail: "Median reply 12 ms. 1 not probed.",
    });
    expect(headline(["unknown", "unknown"])).toMatchObject({ mood: "calm", title: "2 services" });
  });

  it("names what is down, up to a point", () => {
    expect(headline(["up", "down"])).toEqual({ mood: "trouble", title: "1 down", detail: "s1" });
    expect(headline(["up", "down", "down", "down", "down", "down"]).detail).toBe(
      "s1, s2, s3 and 2 more",
    );
  });

  it("points at the shared cause when nothing answers", () => {
    expect(headline(["down", "down", "down"]).title).toBe("All 3 are down");
    expect(headline(["down", "down", "down", "unknown"]).title).toBe("All 3 probed are down");
  });

  it("reports failing discovery over anything the stale list says", () => {
    const lost = headline(["down", "up"], { reason: "rbac" });
    expect(lost.mood).toBe("lost");
    expect(lost.detail).toContain("permission denied");
    expect(headline([], { reason: "unreachable" }).mood).toBe("lost");
  });

  it("does not mistake an empty list for a failure", () => {
    expect(headline([]).mood).toBe("empty");
  });
});
