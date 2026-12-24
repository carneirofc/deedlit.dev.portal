"use client";

import { PageError } from "@/components/scene/PageError";

/** A page failed inside the shell; the header stays usable around it. */
export default function PortalError(props: { error: unknown; retry: () => void }) {
  return <PageError {...props} />;
}
