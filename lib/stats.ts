import type { Supabase } from "@/lib/data";

/** Prosek poena i popularnost (% timova u poslednjem kolu kome je prošao rok). */
export type PlayerStat = { avg: number | null; games: number; pct: number | null };

export async function getPlayerStats(supabase: Supabase, leagueId: string) {
  const { data } = await supabase.rpc("player_stats", { p_league: leagueId });
  const out: Record<string, PlayerStat> = {};
  for (const r of (data ?? []) as { player_id: string; avg_points: number | null; games: number; picked: number; teams: number }[]) {
    out[r.player_id] = {
      avg: r.avg_points == null ? null : Number(r.avg_points),
      games: r.games,
      pct: r.teams > 0 ? Math.round((r.picked / r.teams) * 100) : null,
    };
  }
  return out;
}

export type SortKey = "price" | "avg" | "pop" | "last" | "name";
export type SortDir = "asc" | "desc";

export const SORT_LABELS: Record<SortKey, string> = {
  price: "Cena",
  avg: "Prosek poena",
  pop: "Popularnost",
  last: "Poslednji poeni",
  name: "Ime",
};

/** Sortira po izabranom ključu; igrači bez podatka (npr. još nisu igrali) uvek idu na kraj. */
export function sortPlayers<T extends { id: string; name: string; price: number }>(
  list: T[],
  key: SortKey,
  dir: SortDir,
  stats: Record<string, PlayerStat>,
  last: Record<string, number | string | undefined> = {},
) {
  const val = (p: T): number | null => {
    if (key === "price") return Number(p.price);
    if (key === "avg") return stats[p.id]?.avg ?? null;
    if (key === "pop") return stats[p.id]?.pct ?? null;
    if (key === "last") {
      const v = last[p.id];
      return typeof v === "number" ? v : null;
    }
    return null;
  };
  const sign = dir === "asc" ? 1 : -1;
  return [...list].sort((a, b) => {
    if (key === "name") return sign * a.name.localeCompare(b.name, "sr");
    const x = val(a), y = val(b);
    if (x == null && y == null) return a.name.localeCompare(b.name, "sr");
    if (x == null) return 1;
    if (y == null) return -1;
    return x === y ? a.name.localeCompare(b.name, "sr") : sign * (x - y);
  });
}
