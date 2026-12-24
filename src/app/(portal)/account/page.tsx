import type { Metadata } from "next";
import { FiLoader, FiLogOut } from "react-icons/fi";
import { signOutAction } from "@/app/actions";
import { buttonClass } from "@/components/button-class";
import { PendingSubmitButton } from "@/components/PendingSubmitButton";
import { Horizon } from "@/components/scene/Horizon";
import { LitTower } from "@/components/scene/Tower";
import { requireSession } from "@/lib/auth/require-session";
import { initials } from "@/lib/initials";

export const metadata: Metadata = { title: "Account" };

export const dynamic = "force-dynamic";

const PROVIDER_LABEL: Record<string, string> = {
  github: "GitHub",
  oidc: "Single sign-on (OIDC)"
};

/** What the portal does with the session, in the order a reader would ask. */
function sessionRules(isGitHub: boolean): { rule: string; meaning: string }[] {
  return [
    {
      rule: "Nothing is stored about you",
      meaning: `The session is an encrypted cookie. There is no user database, and your ${
        isGitHub ? "GitHub" : "identity provider"
      } access token is never kept.`
    },
    {
      rule: "The allow-list is checked on every request",
      meaning: "Taken off the list, this session stops at the next click, not when it expires."
    },
    {
      rule: "Membership is read when you sign in",
      meaning: `${
        isGitHub
          ? "GitHub organization or team membership"
          : "Your groups at the identity provider"
      } can change later; the portal only notices at your next sign-in.`
    },
    {
      rule: "Eight idle hours end it",
      meaning: "After that you are sent back to the sign-in page."
    }
  ];
}

export default async function AccountPage() {
  const { user } = await requireSession("/account");
  const provider = user?.provider ?? "unknown";

  const facts: { label: string; value: string; mono?: boolean }[] = [
    { label: "Let in by", value: user?.access ?? "—" },
    { label: "Signed in with", value: PROVIDER_LABEL[provider] ?? provider },
    { label: "Account id", value: user?.subject ?? "—", mono: true },
    ...(user?.email ? [{ label: "Email", value: user.email }] : [])
  ];

  return (
    <main>
      <div className="scene h-48 md:h-56">
        <Horizon id="account" />
        <div className="absolute right-[6%] bottom-2 h-36 md:right-[24%] md:h-44">
          <LitTower category="auth" />
        </div>
        <div className="rampart" />
      </div>

      <div className="page-width grid items-start gap-x-16 gap-y-10 pb-10 lg:grid-cols-2">
        <section className="slab -mt-16 md:-mt-28 max-w-2xl [--cut:3rem]">
          <div className="flex items-center gap-5 p-6 pr-16 sm:p-8 sm:pr-20">
            <span
              aria-hidden="true"
              className="slant grid size-20 shrink-0 place-items-center font-display text-4xl font-bold text-on-accent [--cut:1rem] [--fill:var(--lavender)]"
            >
              {initials(user)}
            </span>
            <div className="min-w-0">
              <h1 className="font-display text-title font-bold break-words">
                {user?.name || user?.username || "Account"}
              </h1>
              <p className="mt-1 truncate text-ink-soft">
                {user?.username ? `@${user.username}` : "The provider sent no username"}
              </p>
            </div>
          </div>

          <dl className="mr-16 ml-6 pb-4 sm:ml-8">
            {facts.map(({ label, value, mono }) => (
              <div key={label} className="border-t border-rule py-3 sm:flex sm:gap-6">
                <dt className="w-32 shrink-0 text-ink-soft">{label}</dt>
                <dd className={`min-w-0 break-words font-semibold ${mono ? "font-mono" : ""}`}>
                  {value}
                </dd>
              </div>
            ))}
          </dl>

          <form action={signOutAction} className="px-6 pb-7 sm:px-8">
            <PendingSubmitButton
              className={buttonClass("line")}
              pendingChildren={
                <>
                  <FiLoader className="size-4 motion-safe:animate-spin" aria-hidden />
                  Signing out…
                </>
              }
            >
              <FiLogOut className="size-4" aria-hidden />
              Sign out
            </PendingSubmitButton>
          </form>
        </section>

        <section aria-labelledby="session-rules" className="max-w-2xl lg:pt-6">
          <h2 id="session-rules" className="font-display text-2xl font-bold">
            How this session works
          </h2>
          <dl className="mt-4">
            {sessionRules(provider === "github").map(({ rule, meaning }) => (
              <div key={rule} className="border-t border-rule py-4">
                <dt className="font-semibold">{rule}</dt>
                <dd className="mt-1 text-ink-soft">{meaning}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </main>
  );
}
