import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/button-class";
import { Opener } from "@/components/scene/Opener";

export const metadata: Metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <main className="py-6">
      <Opener scene="vault" side="end">
        <h1 className="title-lg">No road leads here</h1>
        <p className="mt-3 text-muted">There is no page at this address.</p>
        <Link href="/" className={buttonClass("solid", "mt-5")}>
          Back to services
        </Link>
      </Opener>
    </main>
  );
}
