import { Suspense } from "react";
import { Card, Flash, Loading, btnCls, btnGhostCls, inputCls } from "@/components/ui";
import { formatDate, fmtPts, getCurrentRound, getLeagueContext, type Player } from "@/lib/data";
import { toLineup } from "@/lib/lineup";
import { getPlayerStats } from "@/lib/stats";
import { TeamBuilder } from "./team-builder";
import { leaveLeague, renameTeam } from "./actions";

type LineupRow = {
  round_id: number;
  player_id: string;
  slot: "starter" | "bench" | "coach";
  bench_order: number | null;
  is_captain: boolean;
  rounds: { number: number };
};

async function MyTeam({ params, searchParams }: PageProps<"/liga/[id]/tim">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { supabase, league, team, labels, scene, role } = await getLeagueContext(id);
  if (!team) {
    return <Card><p className="py-6 text-center text-muted">Nemaš tim u ovoj ligi.</p></Card>;
  }

  const round = await getCurrentRound(supabase, id);
  const [{ data: players }, { data: lineupRows }, { data: scores }, { data: lastScored }, stats, { data: preds }] = await Promise.all([
    supabase.from("players").select("*").eq("league_id", id).order("name"),
    supabase.from("lineups").select("round_id, player_id, slot, bench_order, is_captain, rounds(number)").eq("team_id", team.id),
    supabase.from("team_round_scores").select("round_id, points, prediction_points, rounds(number, name)").eq("team_id", team.id),
    supabase.from("rounds").select("id").eq("league_id", id).eq("status", "scored").order("number", { ascending: false }).limit(1),
    getPlayerStats(supabase, id),
    league.prediction_enabled
      ? supabase.from("predictions").select("round_id, value").eq("team_id", team.id)
      : Promise.resolve({ data: [] as { round_id: number; value: number }[] }),
  ]);
  const predBy = new Map((preds ?? []).map((p) => [p.round_id, Number(p.value)]));

  const rows = (lineupRows ?? []) as unknown as LineupRow[];
  const byRound = new Map<number, LineupRow[]>();
  for (const r of rows) byRound.set(r.rounds.number, [...(byRound.get(r.rounds.number) ?? []), r]);
  const numbers = [...byRound.keys()].sort((a, b) => b - a);

  const currentNo = round?.number ?? Infinity;
  const prevNo = numbers.find((n) => n < currentNo);
  const prev = prevNo != null ? toLineup(byRound.get(prevNo)!) : null;
  const saved = round && byRound.has(round.number) ? toLineup(byRound.get(round.number)!) : null;
  const latest = numbers.length ? toLineup(byRound.get(numbers[0])!) : null;

  const allPlayers = (players ?? []) as Player[];
  const priceOf = new Map(allPlayers.map((p) => [p.id, Number(p.price)]));

  // raspoloživi krediti = banka + trenutna vrednost tima koji se "prodaje"
  const base = saved ?? prev;
  const available =
    team.bank == null || !base
      ? Number(league.budget)
      : Number(team.bank) + [...base.starters, ...base.bench, base.coach].reduce((s, pid) => s + (pid ? priceOf.get(pid) ?? 0 : 0), 0);

  let isFirstOfTerm = true;
  if (round) {
    const { data: first } = await supabase
      .from("rounds")
      .select("number")
      .eq("league_id", id)
      .eq("term_id", round.term_id)
      .order("number")
      .limit(1)
      .single();
    isFirstOfTerm = first?.number === round.number;
  }

  const lastId = lastScored?.[0]?.id;
  const { data: lastResults } = lastId
    ? await supabase.from("round_results").select("player_id, points, fp, absent").eq("round_id", lastId)
    : { data: [] };
  const lastPoints: Record<string, number | "ods."> = {};
  for (const r of lastResults ?? []) lastPoints[r.player_id] = r.absent ? "ods." : Number(r.fp ?? r.points);

  type ScoreRow = { round_id: number; points: number; prediction_points: number; rounds: { number: number; name: string } };
  const history = ((scores ?? []) as unknown as ScoreRow[]).sort((a, b) => a.rounds.number - b.rounds.number);

  // stvarni prosek po kolu (za poređenje sa prognozom)
  const avgBy = new Map<number, number>();
  if (league.prediction_enabled && history.length) {
    const { data: rr } = await supabase
      .from("round_results")
      .select("round_id, points, absent, players!inner(role)")
      .in("round_id", history.map((h) => h.round_id))
      .eq("players.role", "student")
      .eq("absent", false);
    const acc = new Map<number, { s: number; n: number }>();
    for (const r of rr ?? []) {
      const a = acc.get(r.round_id) ?? { s: 0, n: 0 };
      acc.set(r.round_id, { s: a.s + Number(r.points), n: a.n + 1 });
    }
    for (const [k, a] of acc) avgBy.set(k, Math.round((a.s / a.n) * 10) / 10);
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="font-display text-xs font-semibold uppercase tracking-[0.25em] text-accent">Moj tim</p>
          <h2 className="font-display text-3xl font-extrabold uppercase leading-none">{team.name}</h2>
        </div>
        <p className="text-sm text-muted">
          {round
            ? <>{round.number}. {labels.round.toLowerCase()} – {round.name} · rok <span className="text-accent-2">{formatDate(round.deadline)}</span></>
            : "Trenutno nema otvorenog kola – tim se ne može menjati."}
        </p>
      </div>
      <Flash error={sp.greska} ok={sp.ok} />



      <TeamBuilder
        // novo stanje kad se promeni kolo ili sastav tima (stranica se čuva skrivena između navigacija)
        key={`${round?.id ?? "zatvoreno"}-${league.starters_count}-${league.bench_count}-${league.coach_enabled}-${league.prediction_enabled}`}
        leagueId={id}
        roundId={round?.id ?? null}
        boardText={round ? `${round.number}. ${labels.round.toLowerCase()} · ${round.name}` : "Nema otvorenog kola"}
        players={allPlayers.filter((p) => p.active)}
        settings={{
          starters: league.starters_count,
          bench: league.bench_count,
          transfers: league.transfers_per_round,
          captainMultiplier: Number(league.captain_multiplier),
          benchMultiplier: Number(league.bench_multiplier),
          coachEnabled: league.coach_enabled,
          coachMode: league.coach_points_mode,
        }}
        labels={labels}
        scene={scene}
        accent={league.accent ?? "#ff6b00"}
        initial={saved ?? prev ?? latest ?? { starters: [], bench: [], coach: null, captain: null }}
        prev={prev}
        available={available}
        coachLocked={Boolean(prev?.coach) && !isFirstOfTerm}
        lastPoints={lastPoints}
        stats={stats}
        prediction={
          league.prediction_enabled
            ? {
                leagueId: id,
                roundId: round?.id ?? null,
                initial: round ? predBy.get(round.id) ?? null : null,
                min: Number(league.points_min),
                max: Number(league.points_max),
                maxPoints: Number(league.prediction_max),
                window: Number(league.prediction_window),
              }
            : null
        }
      />

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Card title="Moji poeni po kolima">
          {history.length === 0 ? (
            <p className="text-sm text-muted">Još nema obračunatih kola.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {history.map((h) => (
                <li key={h.rounds.number} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block">{h.rounds.number}. {labels.round.toLowerCase()} – {h.rounds.name}</span>
                    {league.prediction_enabled && (
                      <span className="block text-xs text-muted">
                        prognoza {predBy.has(h.round_id) ? fmtPts(predBy.get(h.round_id)!) : "–"} · prosek{" "}
                        {avgBy.has(h.round_id) ? fmtPts(avgBy.get(h.round_id)!) : "–"} ·{" "}
                        <span className={Number(h.prediction_points) > 0 ? "text-good" : predBy.has(h.round_id) ? "text-bad" : ""}>
                          +{fmtPts(h.prediction_points)}
                        </span>
                      </span>
                    )}
                  </span>
                  <span className="font-display text-lg font-bold">{fmtPts(h.points)}</span>
                </li>
              ))}
              <li className="flex justify-between py-2 font-bold">
                <span>Ukupno</span>
                <span className="font-display text-xl text-accent">{fmtPts(history.reduce((s, h) => s + Number(h.points), 0))}</span>
              </li>
            </ul>
          )}
        </Card>
        <Card title="Tim">
          <form action={renameTeam} className="flex gap-2">
            <input type="hidden" name="league_id" value={id} />
            <input name="name" defaultValue={team.name} required maxLength={40} className={inputCls} />
            <button className={btnCls}>Sačuvaj</button>
          </form>
          {role !== "owner" && (
            <form action={leaveLeague} className="mt-4 border-t border-line pt-4">
              <input type="hidden" name="league_id" value={id} />
              <button className={`${btnGhostCls} text-bad`}>Napusti ligu</button>
              <span className="ml-2 text-xs text-muted">Tvoj tim i poeni se brišu.</span>
            </form>
          )}
        </Card>
      </div>
    </>
  );
}

export default function Page(props: PageProps<"/liga/[id]/tim">) {
  return (
    <Suspense fallback={<Loading />}>
      <MyTeam {...props} />
    </Suspense>
  );
}
