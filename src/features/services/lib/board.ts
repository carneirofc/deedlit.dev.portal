import {
  type CategoryGroup,
  groupByCategory,
  type ServiceSummary,
  stateOf
} from "@/features/services/lib/summary";
import type {
  DiscoveryFailure,
  LocalServiceApp,
  ServiceHealthMap
} from "@/features/services/types";

/**
 * What the services page says and in which order. Pure, so the rule that
 * matters most (a down service comes before everything else) is unit-tested.
 */

export interface BoardSections {
  /** Down services, in discovery order. Always rendered first. */
  down: LocalServiceApp[];
  /** Everything else, by category. A down service is not repeated here. */
  groups: CategoryGroup[];
}

export function splitBoard(apps: LocalServiceApp[], health: ServiceHealthMap): BoardSections {
  const isDown = (app: LocalServiceApp) => stateOf(health, app.id) === "down";
  return {
    down: apps.filter(isDown),
    groups: groupByCategory(apps.filter((app) => !isDown(app)))
  };
}

/** The sections flattened: the order rows are rendered and arrow keys walk. */
export function boardOrder({ down, groups }: BoardSections): LocalServiceApp[] {
  return [...down, ...groups.flatMap((group) => group.apps)];
}

/** Lower is better; 3 means the text matched somewhere other than the name. */
function nameRank(name: string, needle: string): number {
  const haystack = name.toLowerCase();
  if (haystack.startsWith(needle)) return 0;
  if (haystack.split(/[\s._-]+/).some((word) => word.startsWith(needle))) return 1;
  return haystack.includes(needle) ? 2 : 3;
}

/**
 * The service Enter opens from the search box: the best match on the name, so
 * "gra" is Grafana even when another match is listed above it. Null for an
 * empty search, because Enter in an untouched box should not go anywhere.
 */
export function bestMatch(ordered: LocalServiceApp[], query: string): LocalServiceApp | null {
  const needle = query.trim().toLowerCase();
  if (!needle) return null;

  let best: LocalServiceApp | null = null;
  let bestRank = Number.POSITIVE_INFINITY;
  for (const app of ordered) {
    const rank = nameRank(app.name, needle);
    if (rank < bestRank) {
      best = app;
      bestRank = rank;
    }
  }
  return best;
}

export type Mood = "calm" | "trouble" | "lost" | "empty";

export interface Headline {
  mood: Mood;
  title: string;
  detail: string;
}

const FAILURE_LABEL: Record<DiscoveryFailure, string> = {
  rbac: "permission denied by the Kubernetes API",
  unauthenticated: "the service account token was rejected",
  unreachable: "the Kubernetes API is unreachable",
  "invalid-response": "the Kubernetes API returned an unreadable response"
};

const NAMES_SHOWN = 3;

function listNames(names: string[]): string {
  const shown = names.slice(0, NAMES_SHOWN).join(", ");
  const rest = names.length - NAMES_SHOWN;
  return rest > 0 ? `${shown} and ${rest} more` : shown;
}

/** The page's one-sentence answer to "is everything all right?". */
export function describeBoard(
  summary: ServiceSummary,
  downNames: string[],
  degraded?: { reason: DiscoveryFailure }
): Headline {
  const { total, up, down, unknown, medianResponseMs } = summary;

  // Outranks a down service: with discovery broken, every status is old news.
  if (degraded) {
    return {
      mood: "lost",
      title: "Lost sight of the cluster",
      detail: `Service discovery is failing: ${FAILURE_LABEL[degraded.reason]}.`
    };
  }

  if (total === 0) {
    return {
      mood: "empty",
      title: "Nothing on the horizon",
      detail: "No service is advertising itself to the portal."
    };
  }

  if (down > 0) {
    const probed = up + down;
    // Everything at once is rarely that many separate failures.
    if (up === 0 && down > 2) {
      return {
        mood: "trouble",
        title: down === total ? `All ${total} are down` : `All ${probed} probed are down`,
        detail: "Nothing answers. Suspect the cluster network or the portal's own egress first."
      };
    }
    return { mood: "trouble", title: `${down} down`, detail: listNames(downNames) };
  }

  if (up === 0) {
    return {
      mood: "calm",
      title: total === 1 ? "1 service" : `${total} services`,
      detail: "None could be probed, so their health is unknown."
    };
  }

  const pace = medianResponseMs === null ? "" : `Median reply ${medianResponseMs} ms.`;
  return {
    mood: "calm",
    title: unknown === 0 ? `All ${total} answering` : `${up} answering`,
    detail: [pace, unknown > 0 ? `${unknown} not probed.` : ""].filter(Boolean).join(" ")
  };
}
