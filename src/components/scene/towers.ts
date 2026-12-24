import type { ServiceCategory } from "@/features/services/types";

/**
 * One silhouette per kind of service, on a 40 × 100 grid with the ground at
 * y = 100. `lit` is the part that glows while the service answers.
 */
export const TOWERS: Record<ServiceCategory, { body: string; lit: string }> = {
  // The keep.
  ops: {
    body: "M9 100V38L5 32V18h6v5h6v-5h6v5h6v-5h6v14l-4 6v62z",
    lit: "M18 43h4v9h-4zM18 61h4v9h-4zM12 28h3v4h-3zM25 28h3v4h-3z"
  },
  // The mage's horn.
  workflow: {
    body: "M11 100l4-50C15 30 17 14 28 0c-3 18-3 34-2 50l3 50z",
    lit: "M19 44h3v11h-3zM18.500 63h4v8h-4zM18 80h5v6h-5z"
  },
  // A roofed round tower.
  media: {
    body: "M11 100V44H6L20 6l14 38h-5v56z",
    lit: "M17 64V54a3 3 0 0 1 6 0v10zM14 74h4v5h-4zM22 74h4v5h-4z"
  },
  // The domed library.
  archive: {
    body: "M4 100V54h4c0-15 5-22 11-24V16h2v14c6 2 11 9 11 24h4v46z",
    lit: "M9 62h4v14H9zM18 62h4v14h-4zM27 62h4v14h-4zM19 40h2v7h-2z"
  },
  // Twin granaries.
  storage: {
    body: "M3 100V50c0-7 4-10 8.500-10S20 43 20 50V34c0-7 4-10 8.500-10S37 27 37 34v66z",
    lit: "M9 56h5v5H9zM26 40h5v5h-5zM26 56h5v5h-5zM9 72h5v5H9zM26 72h5v5h-5z"
  },
  // The gatehouse.
  auth: {
    body: "M2 100V34L9 14l7 20v10h8V34l7-20 7 20v66z",
    lit: "M13 100V76c0-7 4-11 7-14 3 3 7 7 7 14v24zM7 42h4v8H7zM29 42h4v8h-4z"
  },
  // A timber lookout.
  other: {
    body: "M7 100l6-48H8V34H4l16-14 16 14h-4v18h-5l6 48h-5l-4-36h-8l-4 36z",
    lit: "M12 38h16v9H12z"
  }
};
