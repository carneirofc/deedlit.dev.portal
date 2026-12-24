import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/button-class";
import { ScenePage } from "@/components/scene/ScenePage";
import { Signpost } from "@/components/scene/Signpost";

export const metadata: Metadata = { title: "Not found" };

/** Only ever seen signed in: an anonymous request is sent to `/login` first. */
export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col">
      <ScenePage id="lost" title="No road leads here" drawing={<Signpost />}>
        <p className="mt-3 text-ink-soft">There is no page at this address.</p>
        <Link href="/" className={buttonClass("solid", "mt-6")}>
          Back to services
        </Link>
      </ScenePage>
    </div>
  );
}
