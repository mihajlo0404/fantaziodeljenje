import Link from "next/link";
import { Suspense } from "react";
import { avatarColor, initials } from "@/components/seat";
import { Card, Loading } from "@/components/ui";
import { fmtPrice, fmtPts, getLeagueContext, type Player, type Round } from "@/lib/data";
import { SORT_LABELS, getPlayerStats, sortPlayers, type SortDir, type SortKey } from "@/lib/stats";

const KEYS: SortKey[] = ["price", "avg", "pop", "last", "name"];

async function Players({ params, searchParams }: PageProps<"/liga/[id]/igraci">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const sort: SortKey = KEYS.includes(sp.sort as SortKey) ? (sp.sort as SortKey) : "avg";
  const dir: SortDir = sp.dir === "asc" ? "asc" : sp.dir === "desc" ? "desc" : sort === "name" ? "asc" : "desc";
  const { supabase, labels, league } = await getLeagueContext(id);

  const [{ data: players }, { data: rounds }, stats] = await Promise.all([
    supabase.from("players").select("*").eq("league_id", id).eq("active", true).order("name"),
    supabase.from("rounds").select("*").eq("league_id", id).eq("status", "scored").order("number"),
    getPlayerStats(supabase, id),
  ]);
  const scored = (rounds ?? []) as Round[];
  const roundIds = scored.map((r) => r.id);
  const [{ data: results }, { data: prices }] = roundIds.length
    ? await Promise.all([
        supabase.from("round_results").select("round_id, player_id, points, fp, absent").in("round_id", roundIds),
        supabase.from("player_prices").select("player_id, round_id, price_before, price_after").in("round_id", roundIds),
      ])
    : [{ data: [] }, { data: [] }];

  const last = scored.at(-1);
  const res = new Map((results ?? []).map((r) => [`${r.round_id}:${r.player_id}`, r]));
  const totals = new Map<string, number>();
  for (const r of results ?? []) totals.set(r.player_id, (totals.get(r.player_id) ?? 0) + Number(r.fp ?? r.points));
  const lastChange = new Map(
    (prices ?? []).filter((p) => p.round_id === last?.id).map((p) => [p.player_id, Number(p.price_after) - Number(p.price_before)]),
  );

  const all = (players ?? []) as Player[];
  const lastPts: Record<string, number> = {};
  for (const r of results ?? []) if (r.round_id === last?.id && !r.absent) lastPts[r.player_id] = Number(r.fp ?? r.points);
  const students = sortPlayers(all.filter((p) => p.role === "student"), sort, dir, stats, lastPts);

  // klik na zaglavlje: isti ključ → obrni smer, novi ključ → podrazumevani smer
  const href = (k: SortKey) => {
    const d: SortDir = k === sort ? (dir === "asc" ? "desc" : "asc") : k === "name" ? "asc" : "desc";
    return `/liga/${id}/igraci?sort=${k}&dir=${d}`;
  };
  const th = (k: SortKey, right = true) => (
    <th key={k} className={`py-2 pr-4 ${right ? "text-right" : ""}`}>
      <Link href={href(k)} scroll={false} className={`whitespace-nowrap hover:text-foreground ${k === sort ? "text-accent" : ""}`}>
        {k === "last" ? "Posl." : k === "avg" ? "Prosek" : SORT_LABELS[k]}
        {k === sort ? (dir === "asc" ? " ↑" : " ↓") : ""}
      </Link>
    </th>
  );
  const pct = (pid: string) => (stats[pid]?.pct != null ? `${stats[pid]!.pct}%` : "–");
  const coaches = all.filter((p) => p.role === "coach");

  const change = (pid: string) => {
    const c = lastChange.get(pid);
    if (c == null || Math.abs(c) < 0.001) return null;
    return (
      <span className={`ml-1 text-xs font-semibold ${c > 0 ? "text-good" : "text-bad"}`}>
        {c > 0 ? "▲" : "▼"}
        {Math.abs(c).toFixed(2)}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      <Card title={labels.players}>
        {students.length === 0 ? (
          <p className="py-4 text-sm text-muted">Liga još nema igrača.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left font-display text-xs uppercase tracking-[0.15em] text-muted">
                  {th("name", false)}
                  {th("price")}
                  {th("avg")}
                  {th("pop")}
                  <th className="py-2 pr-4 text-right">Ukupno</th>
                  {scored.map((r) => (
                    <th key={r.id} className="px-2 py-2 text-right" title={r.name}>K{r.number}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {students.map((p) => (
                  <tr key={p.id} className="border-b border-line/60 last:border-0">
                    <td className="py-2 pr-4">
                      <div className="flex items-center gap-2">
                        <span
                          className="grid h-8 w-8 shrink-0 place-items-center rounded-full font-display text-sm font-bold text-white"
                          style={{ background: avatarColor(p.id) }}
                        >
                          {initials(p.name)}
                        </span>
                        <div className="min-w-0">
                          <div className="whitespace-nowrap font-semibold">{p.name}</div>
                          {p.subtitle && <div className="text-xs text-muted">{p.subtitle}</div>}
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap py-2 pr-4 text-right font-display text-base font-bold">
                      {fmtPrice(p.price)}
                      {change(p.id)}
                    </td>
                    <td className="py-2 pr-4 text-right font-display text-base font-bold">
                      {stats[p.id]?.avg != null ? fmtPts(stats[p.id]!.avg!) : "–"}
                    </td>
                    <td className="py-2 pr-4 text-right">
                      <div className="ml-auto flex w-16 flex-col items-end gap-0.5">
                        <span className="text-xs font-semibold">{pct(p.id)}</span>
                        <span className="h-1 w-full overflow-hidden rounded bg-line">
                          <span className="block h-full bg-accent" style={{ width: `${stats[p.id]?.pct ?? 0}%` }} />
                        </span>
                      </div>
                    </td>
                    <td className="py-2 pr-4 text-right font-display text-base font-bold text-accent">{fmtPts(totals.get(p.id) ?? 0)}</td>
                    {scored.map((r) => {
                      const x = res.get(`${r.id}:${p.id}`);
                      return (
                        <td key={r.id} className="px-2 py-2 text-right" title={x && !x.absent ? `rezultat ${fmtPts(x.points)} → ${fmtPts(x.fp ?? x.points)} FP` : undefined}>
                          {!x ? "–" : x.absent ? <span className="text-muted">ods.</span> : fmtPts(x.fp ?? x.points)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {league.coach_enabled && (
        <Card title={labels.coaches}>
          <ul className="divide-y divide-line text-sm">
            {coaches.map((c) => (
              <li key={c.id} className="flex items-center justify-between py-2">
                <span className="font-semibold">{c.name}{c.subtitle && <span className="ml-2 text-xs font-normal text-muted">{c.subtitle}</span>}</span>
                <span className="flex items-center gap-4">
                  <span className="text-xs text-muted">{pct(c.id)} timova</span>
                  <span className="font-display text-base font-bold">
                    {fmtPrice(c.price)}
                    {change(c.id)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">
            {league.coach_points_mode === "average"
              ? `${labels.coach} dobija prosek poena svih koji su učestvovali.`
              : `${labels.coach} dobija svoj rezultat koji unosi admin lige.`}
          </p>
        </Card>
      )}
    </div>
  );
}

export default function Page(props: PageProps<"/liga/[id]/igraci">) {
  return (
    <Suspense fallback={<Loading />}>
      <Players {...props} />
    </Suspense>
  );
}
