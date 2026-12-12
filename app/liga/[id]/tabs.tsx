"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function LeagueTabs({ base, isAdmin, accent }: { base: string; isAdmin: boolean; accent: string }) {
  const path = usePathname();
  const tabs = [
    { href: base, label: "Liga", active: path === base || path.startsWith(`${base}/timovi`) },
    { href: `${base}/tim`, label: "Moj tim", active: path.startsWith(`${base}/tim`) },
    { href: `${base}/igraci`, label: "Igrači", active: path.startsWith(`${base}/igraci`) },
    ...(isAdmin ? [{ href: `${base}/upravljanje`, label: "Upravljanje", active: path.startsWith(`${base}/upravljanje`) }] : []),
  ];
  return (
    <nav className="relative -mx-1 mt-4 flex gap-1 overflow-x-auto">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className={`relative shrink-0 px-3 pb-3 pt-1 font-display text-base font-bold uppercase tracking-wider transition-colors ${
            t.active ? "text-foreground" : "text-muted hover:text-foreground"
          }`}
        >
          {t.label}
          {t.active && <span className="absolute inset-x-3 bottom-0 h-1 rounded-t" style={{ background: accent }} />}
        </Link>
      ))}
    </nav>
  );
}
