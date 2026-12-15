"use client";

import { useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";

/** Na telefonu: meni je sklopljen iza dugmeta ☰ i otvara se ispod logoa. Od sm navise: uvek otvoren u redu. */
export function MobileMenu({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  // posle klika na link (nova putanja) meni se sam zatvara
  const [openPath, setOpenPath] = useState(path);
  if (openPath !== path) {
    setOpenPath(path);
    setOpen(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={open ? "Zatvori meni" : "Otvori meni"}
        className="ml-auto grid h-10 w-10 place-items-center rounded-xl border border-line text-foreground sm:hidden"
      >
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          {open ? <path d="M5 5l10 10M15 5L5 15" /> : <path d="M3 5h14M3 10h14M3 15h14" />}
        </svg>
      </button>
      <nav
        className={`${open ? "flex" : "hidden"} w-full flex-col pb-2 sm:flex sm:w-auto sm:flex-1 sm:flex-row sm:items-center sm:gap-x-1 sm:pb-0`}
      >
        {children}
      </nav>
    </>
  );
}
