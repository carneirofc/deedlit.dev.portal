import type { Session } from "next-auth";
import Link from "next/link";
import { FiLoader, FiLogOut } from "react-icons/fi";
import { signOutAction } from "@/app/actions";
import { buttonClass } from "@/components/button-class";
import { NavLinks } from "@/components/layout/NavLinks";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { PendingSubmitButton } from "@/components/PendingSubmitButton";
import { Wordmark } from "@/components/Wordmark";

const SOURCE_URL = "https://github.com/carneirofc/deedlit.dev.portal";

/**
 * The frame around every signed-in page. Rendered only from the `(portal)`
 * layout, after its session check, so it can assume a user. Pages set their own
 * width (`page-width`), because the services scene runs edge to edge.
 */
export function AppShell({ user, children }: { user: Session["user"]; children: React.ReactNode }) {
  const handle = user?.username ? `@${user.username}` : (user?.name ?? "signed in");

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-lavender focus:px-4 focus:py-2 focus:text-on-accent"
      >
        Skip to content
      </a>

      <header className="page-width flex h-14 items-center gap-2 sm:gap-6">
        <Link href="/" aria-label="deedlit.dev, services">
          <Wordmark className="max-sm:[&>span]:sr-only" />
        </Link>
        <NavLinks />
        <div className="ml-auto flex items-center gap-1">
          <span className="mr-2 hidden max-w-48 truncate text-xs text-ink-soft md:block">
            {handle}
          </span>
          <ThemeToggle />
          <form action={signOutAction}>
            <PendingSubmitButton
              title="Sign out"
              aria-label="Sign out"
              className={buttonClass("icon")}
              pendingChildren={<FiLoader className="size-4 motion-safe:animate-spin" aria-hidden />}
            >
              <FiLogOut className="size-4" aria-hidden />
            </PendingSubmitButton>
          </form>
        </div>
      </header>

      <div id="content" className="flex-1">
        {children}
      </div>

      <footer className="page-width flex flex-wrap items-center gap-x-6 gap-y-1 py-6 text-2xs text-ink-soft">
        <span>deedlit.dev service portal</span>
        <a href={SOURCE_URL} target="_blank" rel="noreferrer" className="underline hover:text-ink">
          Source
        </a>
      </footer>
    </div>
  );
}
