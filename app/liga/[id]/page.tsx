import Link from "next/link";
import { Suspense } from "react";
import { CopyInvite } from "@/components/copy-invite";
import { Card, Flash, Loading, Stat } from "@/components/ui";
import { formatDate, fmtPts, getCurrentRound, getLeagueContext, isPast, type Round } from "@/lib/data";

type Row = { team_id: string; team_name: string; display_name: string; points: number };

/** Rang sa deljenim mestima (isti broj poena = isto mesto). Redovi su već sortirani. */
function withRanks<T extends { points: number }>(rows: T[]) {
  return rows.map((r) => ({ ...r, rank: rows.findIndex((x) => x.points === r.points) + 1 }));
}

async function LeagueHome({ params, searchParams }: PageProps<"/liga/[id]">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { supabase, league, team, labels, isAdmin } = await getLeagueContext(id);
  const accent = league.accent ?? "#ff6b00";

  const [round, { data: roundsData }, { data: total }, { count: playerCount }] = await Promise.all([
    getCurrentRound(supabase, id),
    supabase.from("rounds").select("*").eq("league_id", id).eq("status", "scored").order("number"),
    supabase.from("leaderboard").select("*").eq("league_id", id).order("rank"),
    supabase.from("players").select("*", { count: "exact", head: true }).eq("league_id", id).eq("role", "student"),
  ]);

  const scored = (roundsData ?? []) as Round[];
  const selected = scored.find((r) => String(r.id) === sp.kolo);
  const lastScored = scored.at(-1);

  let rows: Row[];
  if (selected) {
    const { data } = await supabase
      .from("team_round_scores")
      .select("team_id, points, fantasy_teams(name, profiles(display_name))")
      .eq("round_id", selected.id)
      .order("points", { ascending: false });
    rows = (data ?? []).map((r) => {
      const t = r.fantasy_teams as unknown as { name: string; profiles: { display_name: string } };
      return { team_id: r.team_id, team_name: t.name, display_name: t.profiles.display_name, points: Number(r.points) };
    });
  } else {
    rows = (total ?? []).map((r) => ({ ...r, points: Number(r.total_points) }));
  }
  const ranked = withRanks(rows);

  const me = (total ?? []).find((r) => r.team_id === team?.id);
  const { data: myLast } =
    team && lastScored
      ? await supabase.from("team_round_scores").select("points").eq("team_id", team.id).eq("round_id", lastScored.id).maybeSingle()
      : { data: null };

  // tuđi timovi su vidljivi ako liga to dozvoljava (posle roka) ili adminu
  const canOpenTeams = isAdmin || (league.reveal_lineups && scored.length > 0);
  const roundLocked = round ? isPast(round.deadline) : false;

  const tab = (active: boolean) =>
    `shrink-0 rounded-full px-4 py-1.5 font-display text-sm font-bold uppercase tracking-wider ${
      active ? "text-white" : "border border-line text-muted hover:text-foreground"
    }`;

  return (
    <div className="space-y-5">
      <Flash error={sp.greska} ok={sp.ok} />

      {isAdmin && (playerCount ?? 0) === 0 && (
        <Link
          href={`/liga/${id}/upravljanje/igraci`}
          className="block rounded-2xl border border-accent/50 bg-accent/10 p-4 hover:bg-accent/15"
        >
          <p className="font-display text-lg font-bold uppercase">Korak 1: dodaj {labels.players.toLowerCase()} →</p>
          <p className="text-sm text-muted">Liga još nema nijednog igrača. Dodaj ih (i {labels.coaches.toLowerCase()}), pa napravi prvo kolo.</p>
        </Link>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          {/* Tekuće kolo */}
          <section
            className="relative overflow-hidden rounded-2xl border border-line p-5 sm:p-6"
            style={{ background: `linear-gradient(120deg, ${accent}33, transparent 60%), var(--surface)` }}
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-display text-xs font-semibold uppercase tracking-[0.25em]" style={{ color: accent }}>
                  Tekuće {labels.round.toLowerCase()}
                </p>
                {round && !roundLocked ? (
                  <>
                    <p className="font-display text-3xl font-extrabold uppercase leading-tight">
                      {round.number}. {labels.round.toLowerCase()} · {round.name}
                    </p>
                    <p className="text-sm text-muted">
                      Rok za izmene: <span className="font-semibold text-accent-2">{formatDate(round.deadline)}</span>
                    </p>
                  </>
                ) : (
                  <p className="mt-1 text-muted">Trenutno nema otvorenog kola.</p>
                )}
              </div>
              <Link
                href={`/liga/${id}/tim`}
                className="inline-flex items-center gap-2 self-start rounded-xl px-6 py-3 font-display text-xl font-extrabold uppercase tracking-wider text-white shadow-xl hover:brightness-110 sm:self-auto"
                style={{ background: accent, boxShadow: `0 12px 30px -10px ${accent}` }}
              >
                {team?.bank == null ? "Sastavi tim" : "Moj tim"} <span aria-hidden>→</span>
              </Link>
            </div>
          </section>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Moj tim" value={<span className="block truncate text-xl">{team?.name ?? "–"}</span>} />
            <Stat label="Plasman" value={me ? `${me.rank}.` : "–"} tone="accent" />
            <Stat label="Ukupno" value={me ? fmtPts(me.total_points) : 0} />
            <Stat
              label={lastScored ? `${lastScored.number}. ${labels.round.toLowerCase()}` : "Poslednje kolo"}
              value={myLast ? fmtPts(myLast.points) : "–"}
            />
          </div>

          {/* Rang-lista */}
          <Card title="Rang-lista">
            <div className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1">
              <Link href={`/liga/${id}`} className={tab(!selected)} style={!selected ? { background: accent } : undefined}>
                Ukupno
              </Link>
              {scored.map((r) => (
                <Link
                  key={r.id}
                  href={`/liga/${id}?kolo=${r.id}`}
                  className={tab(selected?.id === r.id)}
                  style={selected?.id === r.id ? { background: accent } : undefined}
                >
                  {r.number}. {labels.round.toLowerCase()}
                </Link>
              ))}
            </div>
            {selected && <p className="mb-3 text-sm text-muted">{selected.name}</p>}

            {ranked.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">Još nema timova.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left font-display text-xs uppercase tracking-[0.15em] text-muted">
                    <th className="w-14 py-2">#</th>
                    <th className="py-2">Tim</th>
                    <th className="hidden py-2 sm:table-cell">Menadžer</th>
                    <th className="py-2 text-right">Poeni</th>
                  </tr>
                </thead>
                <tbody>
                  {ranked.map((r) => {
                    const mine = r.team_id === team?.id;
                    const name = canOpenTeams || mine ? (
                      <Link href={mine ? `/liga/${id}/tim` : `/liga/${id}/timovi/${r.team_id}`} className="hover:text-accent">
                        {r.team_name}
                      </Link>
                    ) : (
                      r.team_name
                    );
                    return (
                      <tr key={r.team_id} className={`border-b border-line/60 last:border-0 ${mine ? "bg-accent/10" : ""}`}>
                        <td className="py-2.5">
                          <span
                            className={`grid h-7 w-7 place-items-center rounded-full font-display text-sm font-bold ${
                              r.rank === 1 ? "bg-accent-2 text-black" : r.rank <= 3 ? "bg-white/15" : "text-muted"
                            }`}
                          >
                            {r.rank}
                          </span>
                        </td>
                        <td className={`py-2.5 font-semibold ${mine ? "text-accent" : ""}`}>{name}</td>
                        <td className="hidden py-2.5 text-muted sm:table-cell">{r.display_name}</td>
                        <td className="py-2.5 text-right font-display text-lg font-bold">{fmtPts(r.points)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Card>
        </div>

        {/* Poziv i pravila */}
        <aside className="space-y-5">
          <Card title="Pozovi prijatelje">
            <p className="mb-3 text-sm text-muted">Pošalji link ili kod – ko uđe, dobija svoj tim u ovoj ligi.</p>
            <CopyInvite code={league.invite_code} />
          </Card>
          <Card title="Pravila">
            <ul className="space-y-1.5 text-sm">
              <Rule k="Budžet" v={`${Number(league.budget)} kredita`} />
              <Rule k={labels.starters} v={`${league.starters_count} × 100%`} />
              {league.bench_count > 0 && <Rule k={labels.bench} v={`${league.bench_count} × ${Math.round(league.bench_multiplier * 100)}%`} />}
              <Rule k="Kapiten" v={`× ${Number(league.captain_multiplier)}`} />
              {league.coach_enabled && (
                <Rule k={labels.coach} v={league.coach_points_mode === "average" ? "prosek svih" : "svoj rezultat"} />
              )}
              {league.prediction_enabled && (
                <Rule k="Procena proseka" v={`tačno = ${fmtPts(league.prediction_max)}, bliže = više, preceniš = 0`} />
              )}
              <Rule k="Izmene po kolu" v={String(league.transfers_per_round)} />
              <Rule k={labels.result} v={`${fmtPts(league.points_min)} – ${fmtPts(league.points_max)}`} />
              <Rule k="Fantazi poeni" v={`${fmtPts(league.fp_min)} – ${fmtPts(league.fp_max)}`} />
              <Rule k="Cena drži" v={`${Number(league.price_k)} × cena FP`} />
            </ul>
            {league.description && <p className="mt-3 border-t border-line pt-3 text-sm text-muted">{league.description}</p>}
          </Card>
        </aside>
      </div>
    </div>
  );
}

function Rule({ k, v }: { k: string; v: string }) {
  return (
    <li className="flex justify-between gap-3">
      <span className="text-muted">{k}</span>
      <span className="text-right font-semibold">{v}</span>
    </li>
  );
}

export default function Page(props: PageProps<"/liga/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      <LeagueHome {...props} />
    </Suspense>
  );
}
