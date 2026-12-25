import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LuGithub, LuLoader, LuShield } from "react-icons/lu";
import { auth, signIn, signInProviders } from "@/auth";
import { buttonClass } from "@/components/button-class";
import { EditionPicker } from "@/components/layout/EditionPicker";
import { PendingSubmitButton } from "@/components/PendingSubmitButton";
import { Opener } from "@/components/scene/Opener";
import { clientKey, rateLimit, SIGN_IN_LIMIT, SIGN_IN_WINDOW_MS } from "@/lib/rate-limit";
import { safeCallbackUrl } from "@/lib/safe-redirect";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};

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
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; error?: string; signedOut?: string }>;
}) {
  const { callbackUrl, error, signedOut } = await searchParams;
  const destination = safeCallbackUrl(callbackUrl);

  const session = await auth();
  if (session) redirect(destination);

  const message = errorMessage(error);
  const providers = signInProviders();

  async function startSignIn(formData: FormData) {
    "use server";
    const requested = formData.get("provider");
    const provider = signInProviders().find((entry) => entry.id === requested);
    if (!provider) redirect("/login?error=Configuration");

    const limited = rateLimit(await clientKey("sign-in"), SIGN_IN_LIMIT, SIGN_IN_WINDOW_MS);
    if (!limited.ok) redirect("/login?error=RateLimited");

    await signIn(provider.id, { redirectTo: destination });
  }

  const refusal =
    message ??
    (providers.length === 0 ? "No sign-in provider is configured on this deployment." : null);

  const farewell = Boolean(signedOut) && !refusal;

  return (
    <>
      <header className="site-header page">
        <span className="wordmark">deedlit.dev</span>
        <div className="site-tools">
          <EditionPicker />
        </div>
      </header>

      <main className="pb-6">
        <Opener scene="gate">
          <h1 className="title-lg">
            {farewell ? "The gate is shut behind you" : "Who goes there?"}
          </h1>
          <p className="mt-3 text-muted">
            {farewell
              ? "You are signed out. Sign in again to come back."
              : "Sign in to reach the services behind this gate. Only accounts on the allow-list get in."}
          </p>

          {refusal && (
            <p role="alert" className="mt-4 border-l-4 border-pink pl-3 font-bold text-pink">
              {refusal}
            </p>
          )}

          <div className="mt-6 flex flex-col items-start gap-4">
            {providers.map((provider) => {
              const ProviderIcon = provider.id === "github" ? LuGithub : LuShield;
              return (
                <form action={startSignIn} key={provider.id} className="w-full">
                  <input type="hidden" name="provider" value={provider.id} />
                  <PendingSubmitButton
                    className={buttonClass("solid", "w-full")}
                    pendingChildren={
                      <>
                        <LuLoader className="motion-safe:animate-spin" aria-hidden />
                        Opening the gate…
                      </>
                    }
                  >
                    <ProviderIcon aria-hidden />
                    {provider.label}
                  </PendingSubmitButton>
                </form>
              );
            })}
          </div>
        </Opener>
      </main>
    </>
  );
}
