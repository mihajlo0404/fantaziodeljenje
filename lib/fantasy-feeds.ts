import { cacheLife } from "next/cache";

/*
 * Javni podaci spoljnih fantazi igara. Bez prijave i bez lozinki:
 *  - FPL i NBA Fantasy: javni podaci o kolu i o timu po ID-u tima
 *  - F1: raspored i tabela vozača (api.jolpi.ca)
 *  - Evroliga: raspored kola i tabela (api-live.euroleague.net)
 * Svaka funkcija vraća null ako izvor ne odgovori, pa stranica i dalje radi.
 */

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (fantazi-liga)", Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/* ---------------- FPL i NBA Fantasy (ista platforma) ---------------- */

type Platform = "fpl" | "nba";
const BASE: Record<Platform, string> = {
  fpl: "https://fantasy.premierleague.com/api",
  nba: "https://nbafantasy.nba.com/api",
};
/** NBA Fantasy čuva poene ×10 (85,0 → 850) */
const SCALE: Record<Platform, number> = { fpl: 1, nba: 10 };

export type EventInfo = {
  current: { id: number; name: string; average: number | null; highest: number | null } | null;
  next: { id: number; name: string; deadline: string } | null;
  totalPlayers: number | null;
};

export async function getEventInfo(game: Platform): Promise<EventInfo | null> {
  "use cache";
  cacheLife("minutes");
  type Ev = {
    id: number;
    name: string;
    deadline_time: string;
    is_current: boolean;
    is_next: boolean;
    average_entry_score: number | null;
    highest_score: number | null;
  };
  const data = await getJson<{ events: Ev[]; total_players?: number }>(`${BASE[game]}/bootstrap-static/`);
  if (!data) return null;
  const s = SCALE[game];
  const cur = data.events.find((e) => e.is_current);
  const nxt = data.events.find((e) => e.is_next);
  return {
    current: cur
      ? {
          id: cur.id,
          name: cur.name,
          average: cur.average_entry_score != null ? cur.average_entry_score / s : null,
          highest: cur.highest_score != null ? cur.highest_score / s : null,
        }
      : null,
    next: nxt ? { id: nxt.id, name: nxt.name, deadline: nxt.deadline_time } : null,
    totalPlayers: data.total_players ?? null,
  };
}

export type EntryInfo = {
  name: string;
  manager: string;
  points: number;
  rank: number | null;
  eventPoints: number;
  eventRank: number | null;
  currentEvent: number | null;
  /** poslednjih do 10 kola: [kolo, poeni] */
  history: { event: number; points: number }[];
};

export async function getEntry(game: Platform, id: string): Promise<EntryInfo | null> {
  "use cache";
  cacheLife("minutes");
  if (!/^\d{1,12}$/.test(id)) return null;
  type Entry = {
    name: string;
    player_first_name: string;
    player_last_name: string;
    summary_overall_points: number | null;
    summary_overall_rank: number | null;
    summary_event_points: number | null;
    summary_event_rank: number | null;
    current_event: number | null;
  };
  type Hist = { current: { event: number; points: number; event_transfers_cost: number }[] };
  const [entry, hist] = await Promise.all([
    getJson<Entry>(`${BASE[game]}/entry/${id}/`),
    getJson<Hist>(`${BASE[game]}/entry/${id}/history/`),
  ]);
  if (!entry || !entry.name) return null;
  const s = SCALE[game];
  return {
    name: entry.name,
    manager: `${entry.player_first_name} ${entry.player_last_name}`.trim(),
    points: (entry.summary_overall_points ?? 0) / s,
    rank: entry.summary_overall_rank,
    eventPoints: (entry.summary_event_points ?? 0) / s,
    eventRank: entry.summary_event_rank,
    currentEvent: entry.current_event,
    history: (hist?.current ?? []).slice(-10).map((h) => ({ event: h.event, points: h.points / s })),
  };
}

/* ---------------- Formula 1 ---------------- */

export type F1Info = {
  season: string;
  next: { name: string; country: string; round: string; deadline: string; raceStart: string; sprint: boolean } | null;
  standings: { pos: number; code: string; name: string; team: string; points: number }[];
};

export async function getF1(): Promise<F1Info | null> {
  "use cache";
  cacheLife("hours");
  type Session = { date: string; time?: string };
  type Race = {
    season: string;
    round: string;
    raceName: string;
    date: string;
    time?: string;
    Circuit: { Location: { country: string } };
    Qualifying?: Session;
    Sprint?: Session;
    SprintQualifying?: Session;
    SprintShootout?: Session;
  };
  type Standing = {
    position: string;
    points: string;
    Driver: { code?: string; givenName: string; familyName: string };
    Constructors: { name: string }[];
  };
  const [next, st] = await Promise.all([
    getJson<{ MRData: { RaceTable: { season: string; Races: Race[] } } }>("https://api.jolpi.ca/ergast/f1/current/next.json"),
    getJson<{ MRData: { StandingsTable: { season: string; StandingsLists: { DriverStandings: Standing[] }[] } } }>(
      "https://api.jolpi.ca/ergast/f1/current/driverStandings.json?limit=5",
    ),
  ]);
  if (!next && !st) return null;
  const iso = (s?: Session) => (s ? `${s.date}T${s.time ?? "00:00:00Z"}` : null);
  const race = next?.MRData.RaceTable.Races[0];
  const list = st?.MRData.StandingsTable.StandingsLists[0]?.DriverStandings ?? [];
  // rok za izmene u F1 Fantasy je početak (sprint) kvalifikacija
  const lock = race ? iso(race.SprintQualifying ?? race.SprintShootout ?? race.Qualifying) ?? iso(race) : null;
  return {
    season: st?.MRData.StandingsTable.season ?? next?.MRData.RaceTable.season ?? "",
    next:
      race && lock
        ? {
            name: race.raceName,
            country: race.Circuit.Location.country,
            round: race.round,
            deadline: lock,
            raceStart: iso(race)!,
            sprint: Boolean(race.Sprint),
          }
        : null,
    standings: list.slice(0, 5).map((d) => ({
      pos: Number(d.position),
      code: d.Driver.code ?? d.Driver.familyName.slice(0, 3).toUpperCase(),
      name: `${d.Driver.givenName} ${d.Driver.familyName}`,
      team: d.Constructors[0]?.name ?? "",
      points: Number(d.points),
    })),
  };
}

/* ---------------- Evroliga ---------------- */

export type ELGame = { home: string; away: string; homeScore: number; awayScore: number; played: boolean; start: string };
export type ELInfo = {
  round: number;
  roundName: string;
  dates: string;
  games: ELGame[];
  /** početak sledećeg kola koje još nije počelo (rok za izmene) */
  nextStart: { round: number; start: string } | null;
  standings: { pos: number; club: string; w: number; l: number }[];
};

export async function getEuroleague(): Promise<ELInfo | null> {
  "use cache";
  cacheLife("minutes");
  const now = new Date();
  const year = now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  const base = `https://api-live.euroleague.net/v2/competitions/E/seasons/E${year}`;

  type R = { round: number; name: string; minGameStartDate: string; maxGameStartDate: string; datesFormmated: string };
  const rounds = await getJson<{ data: R[] }>(`${base}/rounds`);
  if (!rounds?.data?.length) return null;
  const sorted = [...rounds.data].sort((a, b) => a.round - b.round);
  const t = now.getTime();
  // tekuće kolo (u toku) ili prvo sledeće; ako je sezona gotova, poslednje
  const current =
    sorted.find((r) => new Date(r.maxGameStartDate + "Z").getTime() >= t) ?? sorted[sorted.length - 1];
  const standingsRound = Math.max(1, current.round - (new Date(current.minGameStartDate + "Z").getTime() > t ? 1 : 0));

  type Club = { club: { abbreviatedName: string }; score: number };
  type G = { local: Club; road: Club; played: boolean; utcDate: string };
  type S = { club: { abbreviatedName: string }; data: { position: number; gamesWon: number; gamesLost: number } };
  const following = sorted.find((r) => r.round > current.round);
  const [games, standings, nextGames] = await Promise.all([
    getJson<{ data: G[] }>(`${base}/games?roundNumber=${current.round}`),
    getJson<{ standings: S[] }[]>(`${base}/rounds/${standingsRound}/standings`),
    following ? getJson<{ data: G[] }>(`${base}/games?roundNumber=${following.round}`) : Promise.resolve(null),
  ]);
  const firstUnplayed = (gs: G[] | undefined) =>
    (gs ?? []).filter((g) => !g.played).map((g) => g.utcDate).sort()[0] ?? null;
  const curStart = firstUnplayed(games?.data);
  const nxtStart = firstUnplayed(nextGames?.data);

  return {
    round: current.round,
    roundName: current.name,
    dates: current.datesFormmated,
    games: (games?.data ?? [])
      .map((g) => ({
        home: g.local.club.abbreviatedName,
        away: g.road.club.abbreviatedName,
        homeScore: g.local.score,
        awayScore: g.road.score,
        played: g.played,
        start: g.utcDate,
      }))
      .sort((a, b) => a.start.localeCompare(b.start)),
    nextStart: curStart
      ? { round: current.round, start: curStart }
      : nxtStart && following
        ? { round: following.round, start: nxtStart }
        : null,
    standings: (standings?.[0]?.standings ?? []).slice(0, 8).map((s) => ({
      pos: s.data.position,
      club: s.club.abbreviatedName,
      w: s.data.gamesWon,
      l: s.data.gamesLost,
    })),
  };
}
