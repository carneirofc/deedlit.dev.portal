import { AppShell } from "@/components/layout/AppShell";
import { requireSession } from "@/lib/auth/require-session";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();

  return <AppShell user={session.user}>{children}</AppShell>;
}
