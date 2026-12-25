import Link from "next/link";
import type { Session } from "next-auth";
import { LuLoader, LuLogOut } from "react-icons/lu";
import { signOutAction } from "@/app/actions";
import { buttonClass } from "@/components/button-class";
import { EditionPicker } from "@/components/layout/EditionPicker";
import { NavLinks } from "@/components/layout/NavLinks";
import { PendingSubmitButton } from "@/components/PendingSubmitButton";

const SOURCE_URL = "https://github.com/carneirofc/deedlit.dev.portal";

export function AppShell({ user, children }: { user: Session["user"]; children: React.ReactNode }) {
  const handle = user?.username ? `@${user.username}` : (user?.name ?? "signed in");

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#content" className="skip-link">
        Skip to content
      </a>

      <header className="site-header page">
        <Link href="/" aria-label="deedlit.dev, services">
          <span className="wordmark">deedlit.dev</span>
        </Link>
        <NavLinks />
        <div className="site-tools">
          <span className="hidden max-w-48 truncate text-xs text-muted md:block">{handle}</span>
          <form action={signOutAction}>
            <PendingSubmitButton
              title="Sign out"
              aria-label="Sign out"
              className={buttonClass("icon")}
              pendingChildren={<LuLoader className="motion-safe:animate-spin" aria-hidden />}
            >
              <LuLogOut aria-hidden />
            </PendingSubmitButton>
          </form>
          <EditionPicker />
        </div>
      </header>

      <div id="content" className="flex-1">
        {children}
      </div>

      <footer className="page flex flex-wrap items-center gap-x-6 gap-y-1 pt-10 pb-6 text-xs text-muted">
        <span>deedlit.dev service portal</span>
        <a href={SOURCE_URL} target="_blank" rel="noreferrer" className="link">
          Source
        </a>
      </footer>
    </div>
  );
}
