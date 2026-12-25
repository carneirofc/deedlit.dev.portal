"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth, sessionKey, signOut } from "@/auth";
import { invalidatePortalSnapshot } from "@/features/services/server/snapshot";
import type { RefreshState } from "@/features/services/types";
import { rateLimit } from "@/lib/rate-limit";

const REFRESH_LIMIT = 10;
const REFRESH_WINDOW_MS = 60_000;

export async function refreshServices(_previous: RefreshState): Promise<RefreshState> {
  const session = await auth();
  if (!session) redirect("/login");

  const limited = rateLimit(
    `portal-refresh:${sessionKey(session)}`,
    REFRESH_LIMIT,
    REFRESH_WINDOW_MS,
  );
  if (limited.ok) invalidatePortalSnapshot();

  revalidatePath("/");
  return { refreshed: limited.ok };
}

export async function signOutAction(): Promise<void> {
  await signOut({ redirectTo: "/login?signedOut=1" });
}
