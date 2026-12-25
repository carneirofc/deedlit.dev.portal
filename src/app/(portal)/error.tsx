"use client";

import { PageError } from "@/components/scene/PageError";

export default function PortalError(props: { error: unknown; retry: () => void }) {
  return <PageError {...props} />;
}
