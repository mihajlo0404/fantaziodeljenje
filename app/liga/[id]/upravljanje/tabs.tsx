"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { sub: "", label: "Pravila" },
  { sub: "/izgled", label: "Tema i nazivi" },
  { sub: "/igraci", label: "Igrači" },
  { sub: "/kola", label: "Kola i rezultati" },
  { sub: "/clanovi", label: "Članovi i poziv" },
];

export function ManageTabs() {
  const path = usePathname();
  const base = path.split("/").slice(0, 3).join("/") + "/upravljanje";
  return (
    <nav className="mb-5 flex gap-2 overflow-x-auto pb-1">
      {TABS.map((t) => {
        const href = base + t.sub;
        const active = t.sub === "" ? path === base : path.startsWith(href);
        return (
          <Link
            key={t.sub}
            href={href}
            className={`shrink-0 rounded-full px-4 py-1.5 font-display text-sm font-bold uppercase tracking-wider ${
              active ? "bg-accent text-white" : "border border-line text-muted hover:text-foreground"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
