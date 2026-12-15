import { Suspense } from "react";
import { getLeagueContext } from "@/lib/data";
import { LeagueTabs } from "./tabs";

async function LeagueHeader({ params }: { params: LayoutProps<"/liga/[id]">["params"] }) {
  const { id } = await params;
  const { league, theme, isAdmin, role } = await getLeagueContext(id);
  const accent = league.accent ?? "#ff6b00";

  return (
    <div className="mb-4 sm:mb-6">
      <div
        className="relative overflow-hidden rounded-2xl border border-line bg-surface px-4 pt-3 sm:px-6 sm:pt-5"
        style={{ backgroundImage: `radial-gradient(500px 220px at 100% 0%, ${accent}55, transparent 70%), linear-gradient(135deg, #18203a, #0f1628 60%)` }}
      >
        <div className="stripe-bg pointer-events-none absolute inset-0" />
        <div className="relative flex items-center gap-3 sm:gap-4">
          <span
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-2xl sm:h-14 sm:w-14 sm:rounded-2xl sm:text-3xl shadow-lg"
            style={{ background: `${accent}26`, boxShadow: `inset 0 0 0 2px ${accent}` }}
            aria-hidden
          >
            {theme.icon}
          </span>
          <div className="min-w-0">
            <p className="font-display text-xs font-semibold uppercase tracking-[0.25em]" style={{ color: accent }}>
              {theme.name} · {role === "owner" ? "tvoja liga" : role === "admin" ? "admin" : "član"}
            </p>
            <h1 className="truncate font-display text-2xl font-extrabold uppercase leading-none tracking-tight sm:text-4xl">
              {league.name}
            </h1>
          </div>
        </div>
        <LeagueTabs base={`/liga/${league.id}`} isAdmin={isAdmin} accent={accent} />
      </div>
    </div>
  );
}

export default function LeagueLayout({ children, params }: LayoutProps<"/liga/[id]">) {
  return (
    <>
      <Suspense fallback={<div className="mb-6 h-[124px] animate-pulse rounded-2xl border border-line bg-surface" />}>
        <LeagueHeader params={params} />
      </Suspense>
      {children}
    </>
  );
}
