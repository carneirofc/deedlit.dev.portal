import { redirect } from "next/navigation";
import type { Session } from "next-auth";
import { auth } from "@/auth";

export async function requireSession(returnTo = "/"): Promise<Session> {
  const session = await auth();
  if (!session) {
    const query = returnTo === "/" ? "" : `?callbackUrl=${encodeURIComponent(returnTo)}`;
    redirect(`/login${query}`);
  }
  return session;
}
