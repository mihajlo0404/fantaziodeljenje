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
            className={`relative px-3 py-4 font-display text-base font-bold uppercase tracking-wider transition-colors ${
              active ? "text-foreground" : "text-muted hover:text-foreground"
            }`}
          >
            {l.label}
            {active && <span className="absolute inset-x-3 bottom-0 h-[3px] rounded-t bg-accent" />}
          </Link>
        );
      })}
    </>
  );
}
