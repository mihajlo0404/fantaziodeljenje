"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";

/**
 * Na telefonu: meni je sklopljen iza dugmeta ☰ i iskače kao plutajući panel preko stranice
 * (ne gura sadržaj nadole). Zatvara se na link, klik van panela ili Esc. Od sm naviše: uvek u redu.
 */
export function MobileMenu({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  // posle klika na link (nova putanja) meni se sam zatvara
  const [openPath, setOpenPath] = useState(path);
  if (openPath !== path) {
    setOpenPath(path);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={open ? "Zatvori meni" : "Otvori meni"}
        className="relative z-50 ml-auto grid h-10 w-10 place-items-center rounded-xl border border-line text-foreground lg:hidden"
      >
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          {open ? <path d="M5 5l10 10M15 5L5 15" /> : <path d="M3 5h14M3 10h14M3 15h14" />}
        </svg>
      </button>
      {open && (
        <button
          type="button"
          aria-label="Zatvori meni"
          tabIndex={-1}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
        />
      )}
      <nav
        className={`${open ? "flex" : "hidden"} absolute right-3 top-full z-40 mt-1 w-64 max-w-[calc(100vw-1.5rem)] flex-col rounded-2xl border border-line bg-surface px-3 py-2 shadow-2xl shadow-black/50 lg:static lg:mt-0 lg:flex lg:w-auto lg:max-w-none lg:flex-1 lg:flex-row lg:items-center lg:gap-x-1 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none`}
      >
        {children}
      </nav>
    </>
  );
}
