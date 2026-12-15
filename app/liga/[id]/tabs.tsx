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
    <nav className="relative -mx-1 mt-2 flex sm:mt-4 gap-1 overflow-x-auto">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className={`relative shrink-0 px-2 pb-2 pt-1 font-display text-sm sm:px-3 sm:pb-3 sm:text-base font-bold uppercase tracking-wider transition-colors ${
            t.active ? "text-foreground" : "text-muted hover:text-foreground"
          }`}
        >
          {t.label}
          {t.active && <span className="absolute inset-x-2 bottom-0 h-1 sm:inset-x-3 rounded-t" style={{ background: accent }} />}
        </Link>
      ))}
    </nav>
  );
}
