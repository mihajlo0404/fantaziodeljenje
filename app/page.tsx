import Link from "next/link";
import { Suspense } from "react";
import { Card, Loading, btnCls, btnGhostCls } from "@/components/ui";
import { formatDate, getSession, isPast, type League, type Round } from "@/lib/data";
import { getTheme, leagueLabels } from "@/lib/themes";

async function Dashboard() {
  const { supabase, user, profile } = await getSession();

  const { data: memberships } = await supabase
    .from("league_members")
    .select("role, leagues(*)")
    .eq("user_id", user.id)
    .order("joined_at", { ascending: false });

  const mine = (memberships ?? [])
    .map((m) => ({ role: m.role as string, league: m.leagues as unknown as League }))
    .filter((m) => m.league);
  const ids = mine.map((m) => m.league.id);

  const [{ data: ranks }, { data: members }, { data: rounds }, { data: publicLeagues }] = await Promise.all([
    ids.length
      ? supabase.from("leaderboard").select("league_id, rank, total_points").eq("user_id", user.id)
      : Promise.resolve({ data: [] as { league_id: string; rank: number; total_points: number }[] }),
    ids.length
      ? supabase.from("league_members").select("league_id").in("league_id", ids)
      : Promise.resolve({ data: [] as { league_id: string }[] }),
    ids.length
      ? supabase.from("rounds").select("*").in("league_id", ids).eq("status", "upcoming").order("number")
      : Promise.resolve({ data: [] as Round[] }),
    supabase.from("leagues").select("*").eq("is_public", true).order("created_at", { ascending: false }).limit(12),
  ]);

  const rankBy = new Map((ranks ?? []).map((r) => [r.league_id, r]));
  const countBy = new Map<string, number>();
  for (const m of members ?? []) countBy.set(m.league_id, (countBy.get(m.league_id) ?? 0) + 1);
  const nextRound = new Map<string, Round>();
  for (const r of (rounds ?? []) as Round[]) if (!nextRound.has(r.league_id) && !isPast(r.deadline)) nextRound.set(r.league_id, r);
  const discover = ((publicLeagues ?? []) as League[]).filter((l) => !ids.includes(l.id));

  return (
    <div className="space-y-8">
      {/* Uvod */}
      <section className="hero-glow relative overflow-hidden rounded-3xl border border-line p-6 sm:p-10">
        <div className="stripe-bg pointer-events-none absolute inset-0" />
        <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full border-[22px] border-accent/25" />
        <div className="relative">
          <p className="font-display text-sm font-semibold uppercase tracking-[0.25em] text-accent">Zdravo, {profile.display_name}</p>
          <h1 className="mt-1 font-display text-5xl font-extrabold uppercase leading-[0.9] tracking-tight sm:text-7xl">
            Tvoje <span className="text-accent">lige</span>
          </h1>
          <p className="mt-3 max-w-xl text-muted">
            Napravi ligu za odeljenje, ekipu, kancelariju ili bend, dodaj igrače i pozovi prijatelje kodom. Ili uđi u ligu
            u koju su te pozvali.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/lige/nova" className={`${btnCls} px-6 py-3 text-lg`}>+ Napravi ligu</Link>
            <Link href="/pridruzi" className={`${btnGhostCls} px-6 py-3 text-lg`}>Uđi kodom</Link>
            <Link href="/fantazi" className={`${btnGhostCls} px-6 py-3 text-lg`}>Sve moje fantazi →</Link>
          </div>
        </div>
      </section>

      {/* Moje lige */}
      {mine.length === 0 ? (
        <Card>
          <p className="py-6 text-center text-muted">
            Još nisi ni u jednoj ligi. Napravi svoju ili uđi pomoću koda koji ti je poslao prijatelj.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {mine.map(({ league, role }) => {
            const theme = getTheme(league.theme);
            const labels = leagueLabels(league);
            const r = rankBy.get(league.id);
            const next = nextRound.get(league.id);
            return (
              <Link
                key={league.id}
                href={`/liga/${league.id}`}
                className="group relative overflow-hidden rounded-2xl border border-line bg-surface transition hover:-translate-y-0.5 hover:border-accent/70 hover:shadow-xl hover:shadow-accent/10"
              >
                <div className="h-1.5" style={{ background: league.accent ?? "var(--accent)" }} />
                <div className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-3xl" aria-hidden>{theme.icon}</span>
                    <span className="rounded-full bg-surface-2 px-2.5 py-0.5 font-display text-xs font-bold uppercase tracking-wider text-muted">
                      {role === "owner" ? "Vlasnik" : role === "admin" ? "Admin" : "Član"}
                    </span>
                  </div>
                  <h2 className="mt-2 font-display text-2xl font-extrabold uppercase leading-tight group-hover:text-accent">
                    {league.name}
                  </h2>
                  <p className="text-sm text-muted">
                    {theme.name} · {countBy.get(league.id) ?? 1} {(countBy.get(league.id) ?? 1) === 1 ? "član" : "članova"}
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-2 text-center">
                    <div className="rounded-lg bg-background/60 py-2">
                      <div className="font-display text-2xl font-bold text-accent">{r ? `${r.rank}.` : "–"}</div>
                      <div className="font-display text-[10px] uppercase tracking-[0.15em] text-muted">Plasman</div>
                    </div>
                    <div className="rounded-lg bg-background/60 py-2">
                      <div className="font-display text-2xl font-bold">{r ? Number(r.total_points) : 0}</div>
                      <div className="font-display text-[10px] uppercase tracking-[0.15em] text-muted">Poeni</div>
                    </div>
                  </div>
                  <p className="mt-3 truncate text-xs text-muted">
                    {next ? (
                      <>
                        {labels.round} {next.number}: rok <span className="text-accent-2">{formatDate(next.deadline)}</span>
                      </>
                    ) : (
                      "Nema otvorenog kola"
                    )}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* Javne lige */}
      {discover.length > 0 && (
        <section>
          <h2 className="mb-3 font-display text-2xl font-extrabold uppercase tracking-wide">Javne lige</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {discover.map((l) => {
              const theme = getTheme(l.theme);
              return (
                <Link
                  key={l.id}
                  href={`/pridruzi/${l.id}`}
                  className="flex items-center gap-3 rounded-xl border border-line bg-surface/80 p-4 hover:border-accent/60"
                >
                  <span className="text-2xl" aria-hidden>{theme.icon}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-display text-lg font-bold uppercase">{l.name}</div>
                    <div className="truncate text-xs text-muted">{l.description || theme.name}</div>
                  </div>
                  <span className="font-display text-sm font-bold uppercase text-accent">Uđi →</span>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Dashboard />
    </Suspense>
  );
}
