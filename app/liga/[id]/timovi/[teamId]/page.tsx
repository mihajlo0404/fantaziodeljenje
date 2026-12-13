import Link from "next/link";
import { Suspense } from "react";
import { CoachFurniture, Scene } from "@/components/scene";
import { PredictionPaper } from "../../tim/prediction";
import { SeatView } from "@/components/seat";
import { Card, Loading } from "@/components/ui";
import { fmtPts, getLeagueContext, type Player } from "@/lib/data";
import { toLineup } from "@/lib/lineup";

async function OtherTeam({ params, searchParams }: PageProps<"/liga/[id]/timovi/[teamId]">) {
  const [{ id, teamId }, sp] = await Promise.all([params, searchParams]);
  const { supabase, league, labels, scene } = await getLeagueContext(id);

  const [{ data: team }, { data: rows }] = await Promise.all([
    supabase.from("fantasy_teams").select("id, name, profiles(display_name)").eq("id", teamId).eq("league_id", id).maybeSingle(),
    // RLS vraća samo kola koja korisnik sme da vidi (posle roka, ako liga to dozvoljava)
    supabase
      .from("lineups")
      .select("round_id, player_id, slot, bench_order, is_captain, rounds(number, name)")
      .eq("team_id", teamId),
  ]);
  if (!team) return <Card><p className="py-6 text-center text-muted">Tim ne postoji.</p></Card>;

  type Row = { round_id: number; player_id: string; slot: string; bench_order: number | null; is_captain: boolean; rounds: { number: number; name: string } };
  const all = (rows ?? []) as unknown as Row[];
  const rounds = [...new Map(all.map((r) => [r.round_id, r.rounds])).entries()].sort((a, b) => b[1].number - a[1].number);
  const owner = (team.profiles as unknown as { display_name: string } | null)?.display_name;

  if (rounds.length === 0) {
    return (
      <Card title={team.name}>
        <p className="py-4 text-muted">
          Sastav ovog tima još nije vidljiv. {league.reveal_lineups ? "Timovi se otkrivaju posle roka kola." : "Liga je podešena tako da su timovi skriveni."}
        </p>
      </Card>
    );
  }

  const selId = rounds.find(([rid]) => String(rid) === sp.kolo)?.[0] ?? rounds[0][0];
  const sel = rounds.find(([rid]) => rid === selId)![1];
  const lineup = toLineup(all.filter((r) => r.round_id === selId));

  const ids = [...lineup.starters, ...lineup.bench, ...(lineup.coach ? [lineup.coach] : [])];
  const [{ data: players }, { data: results }, { data: score }] = await Promise.all([
    supabase.from("players").select("*").in("id", ids),
    supabase.from("round_results").select("player_id, points, fp, absent").eq("round_id", selId),
    supabase.from("team_round_scores").select("points, prediction_points").eq("team_id", teamId).eq("round_id", selId).maybeSingle(),
  ]);
  const { data: pred } = league.prediction_enabled
    ? await supabase.from("predictions").select("value").eq("team_id", teamId).eq("round_id", selId).maybeSingle()
    : { data: null };
  const byId = new Map(((players ?? []) as Player[]).map((p) => [p.id, p]));
  const res = new Map((results ?? []).map((r) => [r.player_id, r]));
  const pts = (pid: string) => {
    const r = res.get(pid);
    return r ? (r.absent ? "ods." : fmtPts(r.fp ?? r.points) + " pt") : null;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href={`/liga/${id}`} className="text-sm text-muted">← Rang-lista</Link>
          <h2 className="font-display text-3xl font-extrabold uppercase leading-none">{team.name}</h2>
          {owner && <p className="text-sm text-muted">{owner}</p>}
        </div>
        <div className="text-right">
          <div className="font-display text-4xl font-extrabold text-accent">{score ? fmtPts(score.points) : "–"}</div>
          <div className="font-display text-xs uppercase tracking-[0.2em] text-muted">poena u kolu</div>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {rounds.map(([rid, r]) => (
          <Link
            key={rid}
            href={`/liga/${id}/timovi/${teamId}?kolo=${rid}`}
            className={`shrink-0 rounded-full px-4 py-1.5 font-display text-sm font-bold uppercase tracking-wider ${
              rid === selId ? "bg-accent text-white" : "border border-line text-muted"
            }`}
          >
            {r.number}. {labels.round.toLowerCase()}
          </Link>
        ))}
      </div>

      <Scene
        scene={scene}
        accent={league.accent}
        header={`${sel.number}. ${labels.round.toLowerCase()} · ${sel.name}`}
        coach={
          (league.coach_enabled && lineup.coach) || league.prediction_enabled ? (
            <>
              <div className="flex flex-wrap items-end justify-center gap-4">
                {league.prediction_enabled && (
                  <PredictionPaper
                    caption={score ? (Number(score.prediction_points) > 0 ? `+${fmtPts(score.prediction_points)} poena` : "0 poena") : "čeka se obračun"}
                  >
                    <p className="mt-1 text-center font-display text-3xl font-extrabold">{pred ? fmtPts(pred.value) : "–"}</p>
                  </PredictionPaper>
                )}
                {league.coach_enabled && lineup.coach && (
                  <SeatView player={byId.get(lineup.coach) ?? null} coach pts={league.coach_points_mode === "average" ? "prosek" : pts(lineup.coach)} />
                )}
              </div>
              <CoachFurniture scene={scene} />
            </>
          ) : undefined
        }
        startersLabel={`${labels.starters} · 100% poena`}
        benchLabel={`${labels.bench} · ${Math.round(league.bench_multiplier * 100)}% poena`}
        starters={lineup.starters.map((pid) => (
          <SeatView key={pid} player={byId.get(pid) ?? null} pts={pts(pid)} captain={pid === lineup.captain} />
        ))}
        bench={lineup.bench.map((pid) => <SeatView key={pid} player={byId.get(pid) ?? null} pts={pts(pid)} dim />)}
      />
    </div>
  );
}

export default function Page(props: PageProps<"/liga/[id]/timovi/[teamId]">) {
  return (
    <Suspense fallback={<Loading />}>
      <OtherTeam {...props} />
    </Suspense>
  );
}
