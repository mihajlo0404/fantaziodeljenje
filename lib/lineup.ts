export type Lineup = {
  starters: string[];
  bench: string[];
  coach: string | null;
  captain: string | null;
};

export function toLineup(rows: { player_id: string; slot: string; bench_order: number | null; is_captain: boolean }[]): Lineup {
  return {
    starters: rows.filter((r) => r.slot === "starter").map((r) => r.player_id),
    bench: rows
      .filter((r) => r.slot === "bench")
      .sort((a, b) => (a.bench_order ?? 0) - (b.bench_order ?? 0))
      .map((r) => r.player_id),
    coach: rows.find((r) => r.slot === "coach")?.player_id ?? null,
    captain: rows.find((r) => r.is_captain)?.player_id ?? null,
  };
}
