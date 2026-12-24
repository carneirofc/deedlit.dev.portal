import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FiGithub, FiLoader, FiShield } from "react-icons/fi";
import { auth, signIn, signInProviders } from "@/auth";
import { buttonClass } from "@/components/button-class";
import { PendingSubmitButton } from "@/components/PendingSubmitButton";
import { Gate } from "@/components/scene/Gate";
import { Horizon } from "@/components/scene/Horizon";
import { Wordmark } from "@/components/Wordmark";
import { clientKey, rateLimit, SIGN_IN_LIMIT, SIGN_IN_WINDOW_MS } from "@/lib/rate-limit";
import { safeCallbackUrl } from "@/lib/safe-redirect";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false, follow: false }
};

/**
 * Auth.js sends every failure back here via `pages.error`. `AccessDenied` is
 * the one worth spelling out: it means the provider authenticated the user
 * fine and the allow-list then turned them away — without a distinct message
 * that looks like a broken login rather than a deliberate refusal.
 */
function errorMessage(code: string | undefined): string | null {
  if (!code) return null;

  switch (code) {
    case "AccessDenied":
      return "You signed in, but that account is not on this portal's allow-list. Ask the administrator to add it.";
    case "RateLimited":
      return "Too many sign-in attempts. Wait a minute and try again.";
    case "Verification":
      return "The sign-in link has expired. Try again.";
    case "Configuration":
      return "That sign-in method is not available on this deployment.";
    default:
      return "Sign-in failed. Try again, or check the server logs if it keeps happening.";
  }
}

export default async function LoginPage({
  searchParams
}: {
  searchParams: Promise<{ callbackUrl?: string; error?: string; signedOut?: string }>;
}) {
  const { callbackUrl, error, signedOut } = await searchParams;
  // Attacker-controlled; never pass the raw value on — see `safe-redirect.ts`.
  const destination = safeCallbackUrl(callbackUrl);

  const session = await auth();
  if (session) redirect(destination);

  const message = errorMessage(error);
  const providers = signInProviders();

  /**
   * The provider id arrives from the form, so it is re-checked against the
   * configured list before reaching `signIn()` — a hand-crafted POST must not
   * be able to name a provider this deployment does not offer.
   */
  async function startSignIn(formData: FormData) {
    "use server";
    const requested = formData.get("provider");
    const provider = signInProviders().find((entry) => entry.id === requested);
    if (!provider) redirect("/login?error=Configuration");

    // The Auth.js route handler enforces the same bucket; checking here as well
    // turns a refusal into a friendly error page instead of a bare 429.
    const limited = rateLimit(await clientKey("sign-in"), SIGN_IN_LIMIT, SIGN_IN_WINDOW_MS);
    if (!limited.ok) redirect("/login?error=RateLimited");

    // Goes through the Auth.js handler, which owns the CSRF token — never
    // hand-roll this POST.
    await signIn(provider.id, { redirectTo: destination });
  }

  const refusal =
    message ??
    (providers.length === 0 ? "No sign-in provider is configured on this deployment." : null);

  return (
    <main
      className="scene gate-page flex min-h-screen flex-col justify-end"
      data-refused={refusal !== null}
    >
      <Horizon id="login" height={560} />
      {/* Below `lg` the panel hangs on the wall below the gate. */}
      <div className="absolute inset-x-0 bottom-0 h-92 bg-[var(--stone)] lg:hidden" />
      <div className="absolute inset-x-0 top-0 bottom-92 lg:bottom-0 lg:left-[34%]">
        <Gate />
      </div>

      <div className="page-width relative py-8 lg:py-[8vh]">
        <section className="slab max-w-md py-6 pr-14 pl-7">
          <Wordmark className="mb-6" />
          <h1 className="font-display text-title font-bold">
            {signedOut && !refusal ? "The gate is shut behind you" : "Who goes there?"}
          </h1>
          <p className="mt-3 text-ink-soft">
            {signedOut && !refusal
              ? "You are signed out. Sign in again to come back."
              : "Sign in to reach the services behind this gate. Only accounts on the allow-list get in."}
          </p>

          {refusal && (
            <p role="alert" className="mt-4 border-l-4 border-pink pl-3 font-semibold text-pink">
              {refusal}
            </p>
          )}

          <div className="mt-6 flex flex-col items-start gap-3">
            {providers.map((provider) => {
              const ProviderIcon = provider.id === "github" ? FiGithub : FiShield;
              return (
                <form action={startSignIn} key={provider.id} className="w-full">
                  <input type="hidden" name="provider" value={provider.id} />
                  <PendingSubmitButton
                    className={buttonClass("solid", "w-full")}
                    pendingChildren={
                      <>
                        <FiLoader className="size-4 motion-safe:animate-spin" aria-hidden />
                        Opening the gate…
                      </>
                    }
                  >
                    <ProviderIcon className="size-4" aria-hidden />
                    {provider.label}
                  </PendingSubmitButton>
                </form>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}
