import Link from "next/link";
import { Suspense } from "react";
import { Card, Flash, Loading, btnCls, inputCls } from "@/components/ui";
import { formKey, formatDate, fmtPts, isPast, leagueRules, requireLeagueAdmin, type Player, type Round } from "@/lib/data";
import { fantasyPoints } from "@/lib/scoring";
import { saveResults, scoreRound } from "../../actions";

async function Results({ params, searchParams }: PageProps<"/liga/[id]/upravljanje/kola/[roundId]">) {
  const [{ id, roundId }, sp] = await Promise.all([params, searchParams]);
  const { supabase, league, labels } = await requireLeagueAdmin(id);

  const manualCoach = league.coach_enabled && league.coach_points_mode === "manual";
  const [{ data: round }, { data: playersData }, { data: results }, { data: scores }] = await Promise.all([
    supabase.from("rounds").select("*").eq("id", roundId).eq("league_id", id).maybeSingle(),
    supabase.from("players").select("*").eq("league_id", id).order("role", { ascending: false }).order("name"),
    supabase.from("round_results").select("player_id, points, absent").eq("round_id", roundId),
    supabase.from("team_round_scores").select("points, fantasy_teams(name)").eq("round_id", roundId).order("points", { ascending: false }),
  ]);
  if (!round) return <Card><p className="py-6 text-center text-muted">Kolo ne postoji.</p></Card>;
  const r = round as Round;

  const res = new Map((results ?? []).map((x) => [x.player_id, x]));
  const players = ((playersData ?? []) as Player[]).filter(
    (p) => (p.role === "student" || manualCoach) && (p.active || res.has(p.id)),
  );
  const locked = isPast(r.deadline);
  const rules = leagueRules(league);
  const presentStudents = (results ?? []).filter((x) => !x.absent && players.find((p) => p.id === x.player_id)?.role === "student");
  const avg = presentStudents.length ? presentStudents.reduce((s, x) => s + Number(x.points), 0) / presentStudents.length : null;

  return (
    <>
      <div className="mb-5">
        <Link href={`/liga/${id}/upravljanje/kola`} className="text-sm text-muted">← Raspored</Link>
        <h2 className="mt-1 font-display text-3xl font-extrabold uppercase leading-none">
          {r.number}. {labels.round.toLowerCase()} – {r.name}
        </h2>
        <p className="text-sm text-muted">
          Rok: {formatDate(r.deadline)} · {r.status === "scored" ? "obračunato" : "nije obračunato"}
        </p>
      </div>
      <Flash error={sp.greska} ok={sp.ok} />

      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <Card title={`${labels.result} (${fmtPts(league.points_min)} – ${fmtPts(league.points_max)})`}>
          <form key={formKey(results, players.map((p) => p.id))} action={saveResults}>
            <input type="hidden" name="league_id" value={id} />
            <input type="hidden" name="round_id" value={r.id} />
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left font-display text-xs uppercase tracking-[0.15em] text-muted">
                  <th className="py-2">Ime</th>
                  <th className="w-28 py-2">Poeni</th>
                  <th className="w-20 py-2 text-right" title="Fantazi poeni iz sačuvanog rezultata">FP</th>
                  <th className="w-24 py-2 text-center">{labels.absent}</th>
                </tr>
              </thead>
              <tbody>
                {players.map((p) => {
                  const x = res.get(p.id);
                  return (
                    <tr key={p.id} className="border-b border-line/60 last:border-0">
                      <td className="py-1.5">
                        <input type="hidden" name="player_id" value={p.id} />
                        {p.name}
                        {p.role === "coach" && <span className="ml-2 rounded bg-accent-2/15 px-1.5 text-xs text-accent-2">{labels.coach}</span>}
                      </td>
                      <td className="py-1.5">
                        <input
                          name={`points_${p.id}`}
                          type="number"
                          step="0.1"
                          min={league.points_min}
                          max={league.points_max}
                          defaultValue={x && !x.absent ? Number(x.points) : ""}
                          className={`${inputCls} py-1`}
                        />
                      </td>
                      <td className="py-1.5 text-right font-display text-base font-bold">
                        {x ? (x.absent ? <span className="text-muted">0</span> : (() => {
                          const fp = fantasyPoints(Number(x.points), rules);
                          return <span className={fp < 0 ? "text-bad" : ""}>{fmtPts(fp)}</span>;
                        })()) : <span className="text-muted">–</span>}
                      </td>
                      <td className="py-1.5 text-center">
                        <input type="checkbox" name={`absent_${p.id}`} defaultChecked={x?.absent ?? false} className="h-4 w-4 accent-[#ff6b00]" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="my-3 text-xs text-muted">
              FP = fantazi poeni koje timovi dobijaju (vidi Pravila). Prazno polje = {labels.absent.toLowerCase()} (0 poena, cena {Number(league.absent_price_change) > 0 ? "+" : ""}
              {Number(league.absent_price_change)}).
            </p>
            <button className={btnCls}>Sačuvaj rezultate</button>
          </form>
        </Card>

        <div className="space-y-4">
          <Card title="Obračun">
            {league.coach_enabled && !manualCoach && (
              <p className="mb-3 text-sm text-muted">
                Prosek ({labels.coach.toLowerCase()}): <strong className="text-foreground">{avg == null ? "–" : avg.toFixed(1)}</strong>
              </p>
            )}
            {locked ? (
              <form action={scoreRound}>
                <input type="hidden" name="league_id" value={id} />
                <input type="hidden" name="round_id" value={r.id} />
                <button className={`${btnCls} w-full`}>{r.status === "scored" ? "Ponovo obračunaj" : "Obračunaj kolo"}</button>
                <p className="mt-2 text-xs text-muted">
                  Računa poene timova i menja cene. Ponovni obračun je moguć samo za poslednje obračunato kolo.
                </p>
              </form>
            ) : (
              <p className="text-sm text-muted">Obračun je moguć tek posle roka ({formatDate(r.deadline)}).</p>
            )}
          </Card>
          {(scores ?? []).length > 0 && (
            <Card title="Poeni timova">
              <ol className="divide-y divide-line text-sm">
                {(scores ?? []).map((s, i) => (
                  <li key={i} className="flex justify-between py-1.5">
                    <span>{(s.fantasy_teams as unknown as { name: string }).name}</span>
                    <span className="font-display text-base font-bold">{fmtPts(s.points)}</span>
                  </li>
                ))}
              </ol>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

export default function Page(props: PageProps<"/liga/[id]/upravljanje/kola/[roundId]">) {
  return (
    <Suspense fallback={<Loading />}>
      <Results {...props} />
    </Suspense>
  );
}
