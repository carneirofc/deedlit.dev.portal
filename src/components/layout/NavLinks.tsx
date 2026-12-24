"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Services" },
  { href: "/account", label: "Account" }
] as const;

export function NavLinks() {
  const pathname = usePathname();

  return (
    <nav aria-label="Primary" className="flex items-center">
      {LINKS.map(({ href, label }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className="slant px-3.5 py-2 font-semibold text-ink-soft transition-colors duration-100 [--cut:0.5rem] hover:text-ink aria-[current]:text-on-accent aria-[current]:[--fill:var(--lavender)] sm:px-4"
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
