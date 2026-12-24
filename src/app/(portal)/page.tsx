import { Suspense } from "react";
import { refreshServices } from "@/app/actions";
import { BoardSkeleton } from "@/features/services/components/BoardSkeleton";
import { ServicesBoard } from "@/features/services/components/ServicesBoard";
import { getPortalSnapshot } from "@/features/services/server/snapshot";
import { requireSession } from "@/lib/auth/require-session";

// Discovery and health are live cluster state; caching the *render* would be a
// lie. The snapshot behind it has its own short TTL, which bounds how often a
// reload can make the portal probe every service — see `server/snapshot.ts`.
export const dynamic = "force-dynamic";

async function Services() {
  const snapshot = await getPortalSnapshot();
  return <ServicesBoard {...snapshot} refreshAction={refreshServices} />;
}

export default async function ServicesPage() {
  await requireSession();

  return (
    // Streams the shell immediately; a slow probe delays only this part.
    <Suspense fallback={<BoardSkeleton />}>
      <Services />
    </Suspense>
  );
}
