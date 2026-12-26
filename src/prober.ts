import { collectServices } from "./features/services/server/collect.ts";
import { createProberServer } from "./features/services/server/prober-server.ts";
import { createSnapshotCache } from "./features/services/server/snapshot-cache.ts";
import { logger } from "./lib/logger.ts";

const DEFAULT_PORT = "3001";

function configuredPort(): number {
  const raw = process.env.PORT?.trim() || DEFAULT_PORT;
  if (/^\d{1,5}$/.test(raw) && Number(raw) < 65_536) return Number(raw);

  logger.error(`The prober cannot start: PORT is not a port number: ${raw}`);
  process.exit(1);
}

const host = process.env.HOSTNAME?.trim() || "0.0.0.0";
const server = createProberServer(createSnapshotCache(collectServices).get);

server.listen(configuredPort(), host, () => {
  const address = server.address();
  const port = typeof address === "object" ? address?.port : address;
  logger.info(`Portal prober listening on ${host}:${port}`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => server.close(() => process.exit(0)));
}
