import type { Metadata } from "next";
import { LuLoader, LuLogOut } from "react-icons/lu";
import { signOutAction } from "@/app/actions";
import { buttonClass } from "@/components/button-class";
import { PendingSubmitButton } from "@/components/PendingSubmitButton";
import { Opener } from "@/components/scene/Opener";
import { requireSession } from "@/lib/auth/require-session";

export const metadata: Metadata = { title: "Account" };

export const dynamic = "force-dynamic";

const PROVIDER_LABEL: Record<string, string> = {
  github: "GitHub",
  oidc: "Single sign-on (OIDC)",
};

function sessionRules(isGitHub: boolean): { rule: string; meaning: string }[] {
  return [
    {
      rule: "Nothing is stored about you",
      meaning: `The session is an encrypted cookie. There is no user database, and your ${
        isGitHub ? "GitHub" : "identity provider"
      } access token is never kept.`,
    },
    {
      rule: "The allow-list is checked on every request",
      meaning: "Taken off the list, this session stops at the next click, not when it expires.",
    },
    {
      rule: "Membership is read when you sign in",
      meaning: `${
        isGitHub ? "GitHub organization or team membership" : "Your groups at the identity provider"
      } can change later; the portal only notices at your next sign-in.`,
    },
    {
      rule: "It ends after eight idle hours, or one day",
      meaning: "Using the portal does not extend the day. After that, you sign in again.",
    },
  ];
}

export default async function AccountPage() {
  const { user } = await requireSession("/account");
  const provider = user?.provider ?? "unknown";

  const facts: { label: string; value: string; mono?: boolean }[] = [
    { label: "Let in by", value: user?.access ?? "—" },
    { label: "Signed in with", value: PROVIDER_LABEL[provider] ?? provider },
    { label: "Account id", value: user?.subject ?? "—", mono: true },
    ...(user?.email ? [{ label: "Email", value: user.email }] : []),
  ];

  return (
    <main>
      <Opener scene="vigil" side="end">
        <h1 className="title-lg break-words">{user?.name || user?.username || "Account"}</h1>
        <p className="mt-1 truncate text-muted">
          {user?.username ? `@${user.username}` : "The provider sent no username"}
        </p>
        <form action={signOutAction} className="mt-5">
          <PendingSubmitButton
            className={buttonClass("solid")}
            pendingChildren={
              <>
                <LuLoader className="motion-safe:animate-spin" aria-hidden />
                Signing out…
              </>
            }
          >
            <LuLogOut aria-hidden />
            Sign out
          </PendingSubmitButton>
        </form>
      </Opener>

      <div className="page mt-12 grid items-start gap-x-16 gap-y-12 lg:grid-cols-2">
        <section aria-labelledby="who">
          <h2 id="who" className="section-title title-md">
            Who the portal sees
          </h2>
          <dl>
            {facts.map(({ label, value, mono }) => (
              <div key={label} className="border-b border-line py-3 sm:flex sm:gap-6">
                <dt className="w-36 shrink-0 text-muted">{label}</dt>
                <dd className={`min-w-0 break-words ${mono ? "font-mono" : "font-bold"}`}>
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="session-rules">
          <h2 id="session-rules" className="section-title title-md">
            How this session works
          </h2>
          <dl>
            {sessionRules(provider === "github").map(({ rule, meaning }) => (
              <div key={rule} className="border-b border-line py-3">
                <dt className="font-bold">{rule}</dt>
                <dd className="mt-0.5 text-muted">{meaning}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </main>
  );
}
