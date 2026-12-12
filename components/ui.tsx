import type { ReactNode } from "react";

export function PageTitle({ children, sub, kicker }: { children: ReactNode; sub?: ReactNode; kicker?: ReactNode }) {
  return (
    <div className="mb-6">
      {kicker && <p className="font-display text-sm font-semibold uppercase tracking-[0.2em] text-accent">{kicker}</p>}
      <h1 className="font-display text-4xl font-extrabold uppercase leading-none tracking-tight sm:text-5xl">{children}</h1>
      {sub && <p className="mt-2 text-sm text-muted">{sub}</p>}
    </div>
  );
}

export function Card({ title, children, className = "", action }: { title?: ReactNode; children: ReactNode; className?: string; action?: ReactNode }) {
  return (
    <section className={`rounded-2xl border border-line bg-surface/90 p-4 shadow-lg shadow-black/20 sm:p-5 ${className}`}>
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="font-display text-xl font-bold uppercase tracking-wide">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** Poruka o grešci/uspehu iz ?greska= ili ?ok= */
export function Flash({ error, ok }: { error?: string | string[]; ok?: string | string[] }) {
  if (!error && !ok) return null;
  const isError = Boolean(error);
  return (
    <p
      role={isError ? "alert" : "status"}
      className={`mb-4 rounded-xl border px-4 py-3 text-sm ${
        isError ? "border-bad/40 bg-bad/10 text-bad" : "border-good/40 bg-good/10 text-good"
      }`}
    >
      {String(error ?? ok)}
    </p>
  );
}

export function Loading() {
  return <p className="py-16 text-center font-display text-lg uppercase tracking-widest text-muted">Učitavanje…</p>;
}

export function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: "bad" | "good" | "accent" }) {
  const color = tone === "bad" ? "text-bad" : tone === "good" ? "text-good" : tone === "accent" ? "text-accent" : "";
  return (
    <div className="rounded-xl border border-line bg-surface-2/80 px-3 py-2.5">
      <div className="font-display text-[11px] font-semibold uppercase tracking-[0.15em] text-muted">{label}</div>
      <div className={`font-display text-2xl font-bold leading-tight ${color}`}>{value}</div>
    </div>
  );
}

export const inputCls =
  "w-full rounded-lg border border-line bg-background/70 px-3 py-2 text-sm outline-none placeholder:text-muted/70 focus:border-accent focus:ring-2 focus:ring-accent/30";
export const btnCls =
  "inline-flex items-center justify-center rounded-lg bg-accent px-5 py-2.5 font-display text-base font-bold uppercase tracking-wider text-white shadow-lg shadow-accent/20 hover:brightness-110 disabled:opacity-40 disabled:shadow-none";
export const btnGhostCls =
  "inline-flex items-center justify-center rounded-lg border border-line px-3 py-1.5 font-display text-sm font-semibold uppercase tracking-wide hover:bg-white/5 disabled:opacity-40";
