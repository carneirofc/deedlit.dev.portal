import { Suspense } from "react";
import { refreshServices } from "@/app/actions";
import { BoardSkeleton } from "@/features/services/components/BoardSkeleton";
import { ServicesBoard } from "@/features/services/components/ServicesBoard";
import { getPortalSnapshot } from "@/features/services/server/snapshot";
import { requireSession } from "@/lib/auth/require-session";

export const dynamic = "force-dynamic";

async function Services() {
  const snapshot = await getPortalSnapshot();
  return <ServicesBoard {...snapshot} refreshAction={refreshServices} />;
}

export default async function ServicesPage() {
  await requireSession();

  return (
    <Suspense fallback={<BoardSkeleton />}>
      <Services />
    </Suspense>
  );
}
