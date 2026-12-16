"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Moje lige", match: (p: string) => p === "/" || p.startsWith("/liga/") },
  { href: "/lige/nova", label: "Nova liga", match: (p: string) => p.startsWith("/lige/nova") },
  { href: "/pridruzi", label: "Pridruži se", match: (p: string) => p.startsWith("/pridruzi") },
  { href: "/fantazi", label: "Sve fantazi", match: (p: string) => p.startsWith("/fantazi") },
  { href: "/mg-bre", label: "MG bre", match: (p: string) => p.startsWith("/mg-bre") },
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
            className={`relative shrink-0 whitespace-nowrap px-2 py-2.5 font-display text-base lg:px-3 lg:py-4 lg:text-base font-bold uppercase tracking-wider transition-colors ${
              active ? "text-foreground" : "text-muted hover:text-foreground"
            }`}
          >
            {l.label}
            {active && <span className="absolute bottom-2 left-0 top-2 w-[3px] lg:inset-x-3 lg:bottom-0 lg:left-auto lg:top-auto lg:h-[3px] lg:w-auto rounded-t bg-accent" />}
          </Link>
        );
      })}
    </>
  );
}
