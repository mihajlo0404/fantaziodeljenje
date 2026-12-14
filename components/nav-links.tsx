"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Moje lige", match: (p: string) => p === "/" || p.startsWith("/liga/") },
  { href: "/lige/nova", label: "Nova liga", match: (p: string) => p.startsWith("/lige/nova") },
  { href: "/pridruzi", label: "Pridruži se", match: (p: string) => p.startsWith("/pridruzi") },
  { href: "/fantazi", label: "Sve fantazi", match: (p: string) => p.startsWith("/fantazi") },
];

export function NavLinks() {
  const path = usePathname();
  return (
    <>
      {LINKS.map((l) => {
        const active = l.match(path);
        return (
          <Link
            key={l.href}
            href={l.href}
            className={`relative shrink-0 whitespace-nowrap px-2 py-2 font-display text-sm sm:px-3 sm:py-4 sm:text-base font-bold uppercase tracking-wider transition-colors ${
              active ? "text-foreground" : "text-muted hover:text-foreground"
            }`}
          >
            {l.label}
            {active && <span className="absolute inset-x-2 bottom-0 h-[3px] sm:inset-x-3 rounded-t bg-accent" />}
          </Link>
        );
      })}
    </>
  );
}
