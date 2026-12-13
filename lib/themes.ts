import { autoRules, identityRules, type ScoringRules } from "./scoring";

// Teme (aktivnosti). Svaka tema daje nazive, scenu i početna pravila.
// Liga može da prepiše bilo koji naziv (leagues.labels) i scenu (leagues.scene).

export const SCENES = [
  "classroom",
  "court",
  "pitch",
  "office",
  "arena",
  "stage",
  "kitchen",
  "track",
  "chess",
] as const;
export type SceneKind = (typeof SCENES)[number];

export const SCENE_NAMES: Record<SceneKind, string> = {
  classroom: "Učionica",
  court: "Košarkaški teren",
  pitch: "Fudbalski teren",
  office: "Kancelarija",
  arena: "Esport arena",
  stage: "Bina",
  kitchen: "Kuhinja",
  track: "Atletska staza",
  chess: "Šahovska sala",
};

export type Labels = {
  player: string; // jednina
  players: string; // množina
  coach: string;
  coaches: string;
  starters: string; // zona startera
  bench: string; // zona rezervi
  coachSpot: string; // mesto trenera
  period: string; // npr. Tromesečje
  round: string; // npr. Kolo
  event: string; // npr. Kontrolni
  absent: string; // npr. Odsutan
  result: string; // šta se boduje
};

export const LABEL_FIELDS: { key: keyof Labels; title: string }[] = [
  { key: "player", title: "Igrač (jednina)" },
  { key: "players", title: "Igrači (množina)" },
  { key: "coach", title: "Trener (jednina)" },
  { key: "coaches", title: "Treneri (množina)" },
  { key: "starters", title: "Zona startera" },
  { key: "bench", title: "Zona rezervi" },
  { key: "coachSpot", title: "Mesto trenera" },
  { key: "period", title: "Period (npr. tromesečje)" },
  { key: "round", title: "Kolo" },
  { key: "event", title: "Događaj (npr. kontrolni)" },
  { key: "absent", title: "Odsutan" },
  { key: "result", title: "Šta se boduje" },
];

export type ThemeDefaults = ScoringRules & {
  budget: number;
  starters_count: number;
  bench_count: number;
  prediction_enabled: boolean;
  coach_enabled: boolean;
};

export type Theme = {
  id: string;
  name: string;
  icon: string; // emoji
  tagline: string;
  scene: SceneKind;
  labels: Labels;
  defaults: ThemeDefaults;
  suggestedPrice: number;
};

/**
 * Pravila za raspon rezultata (vidi lib/scoring.ts): rezultat se pretvara u fantazi poene
 * od −5 do 30, a cene se menjaju po Evroliga formuli (FP − 1.1 × cena) / 25.
 */
const rules = (min: number, max: number, extra: Partial<ThemeDefaults> = {}): ThemeDefaults => ({
  ...autoRules(min, max),
  budget: 60,
  starters_count: 4,
  bench_count: 2,
  prediction_enabled: false,
  coach_enabled: true,
  ...extra,
});

const base = rules(0, 100);

export const THEMES: Theme[] = [
  {
    id: "classroom",
    name: "Učionica",
    icon: "📚",
    tagline: "Odeljenje, kontrolni i nastavnik za katedrom",
    scene: "classroom",
    labels: {
      player: "Učenik", players: "Učenici", coach: "Nastavnik", coaches: "Nastavnici",
      starters: "Klupe ispred", bench: "Zadnja klupa", coachSpot: "Katedra",
      period: "Tromesečje", round: "Kolo", event: "Kontrolni", absent: "Odsutan",
      result: "Rezultat kontrolnog",
    },
    defaults: { ...base, prediction_enabled: true, coach_enabled: false },
    suggestedPrice: 10,
  },
  {
    id: "basketball",
    name: "Košarka",
    icon: "🏀",
    tagline: "Rekreativna ekipa, liga u kraju ili školski tim",
    scene: "court",
    labels: {
      player: "Igrač", players: "Igrači", coach: "Trener", coaches: "Treneri",
      starters: "Na terenu", bench: "Klupa", coachSpot: "Trenerska zona",
      period: "Deo sezone", round: "Kolo", event: "Utakmica", absent: "Nije igrao",
      result: "Indeks korisnosti",
    },
    // indeks korisnosti je već „fantazi poen“: 1:1, bez pretvaranja
    defaults: rules(-20, 60, { ...identityRules(-20, 60), budget: 105, starters_count: 5, bench_count: 4 }),
    suggestedPrice: 10,
  },
  {
    id: "football",
    name: "Fudbal",
    icon: "⚽",
    tagline: "Mali fudbal sa društvom ili školski turnir",
    scene: "pitch",
    labels: {
      player: "Igrač", players: "Igrači", coach: "Trener", coaches: "Treneri",
      starters: "Na terenu", bench: "Rezerve", coachSpot: "Tehnička zona",
      period: "Polusezona", round: "Kolo", event: "Utakmica", absent: "Nije igrao",
      result: "Ocena igrača (1–10)",
    },
    defaults: rules(0, 10),
    suggestedPrice: 10,
  },
  {
    id: "office",
    name: "Kancelarija",
    icon: "💼",
    tagline: "Kolege, šef i nedeljni učinak",
    scene: "office",
    labels: {
      player: "Kolega", players: "Kolege", coach: "Šef", coaches: "Šefovi",
      starters: "Radni stolovi", bench: "Pripravnici", coachSpot: "Šefov sto",
      period: "Kvartal", round: "Nedelja", event: "Radna nedelja", absent: "Na odmoru",
      result: "Učinak (0–100)",
    },
    defaults: base,
    suggestedPrice: 10,
  },
  {
    id: "esports",
    name: "Esport",
    icon: "🎮",
    tagline: "Gejming ekipa, turniri i rejting po meču",
    scene: "arena",
    labels: {
      player: "Igrač", players: "Igrači", coach: "Trener", coaches: "Treneri",
      starters: "Glavna postava", bench: "Rezerve", coachSpot: "Analitičarski sto",
      period: "Split", round: "Kolo", event: "Meč", absent: "Nije igrao",
      result: "Rejting meča (0–30)",
    },
    defaults: rules(0, 30),
    suggestedPrice: 10,
  },
  {
    id: "music",
    name: "Muzika",
    icon: "🎤",
    tagline: "Bend, hor ili muzička sekcija",
    scene: "stage",
    labels: {
      player: "Muzičar", players: "Muzičari", coach: "Dirigent", coaches: "Dirigenti",
      starters: "Prvi red", bench: "Drugi red", coachSpot: "Dirigentski pult",
      period: "Sezona", round: "Nastup", event: "Nastup", absent: "Nije nastupio",
      result: "Ocena nastupa (0–100)",
    },
    defaults: base,
    suggestedPrice: 10,
  },
  {
    id: "cooking",
    name: "Kuhinja",
    icon: "🍳",
    tagline: "Kulinarski izazovi i ocene žirija",
    scene: "kitchen",
    labels: {
      player: "Kuvar", players: "Kuvari", coach: "Šef kuhinje", coaches: "Šefovi kuhinje",
      starters: "Glavni pult", bench: "Pomoćni pult", coachSpot: "Šefov pult",
      period: "Sezona", round: "Izazov", event: "Izazov", absent: "Nije kuvao",
      result: "Ocena žirija (0–50)",
    },
    defaults: rules(0, 50),
    suggestedPrice: 10,
  },
  {
    id: "running",
    name: "Atletika",
    icon: "🏃",
    tagline: "Trkački klub, kros ili sportski dan",
    scene: "track",
    labels: {
      player: "Trkač", players: "Trkači", coach: "Trener", coaches: "Treneri",
      starters: "Na stazi", bench: "Rezerve", coachSpot: "Tribina",
      period: "Sezona", round: "Kolo", event: "Trka", absent: "Nije trčao",
      result: "Bodovi trke (0–100)",
    },
    defaults: base,
    suggestedPrice: 10,
  },
  {
    id: "chess",
    name: "Šah",
    icon: "♟️",
    tagline: "Šahovska sekcija i turnirska kola",
    scene: "chess",
    labels: {
      player: "Šahista", players: "Šahisti", coach: "Selektor", coaches: "Selektori",
      starters: "Prve table", bench: "Rezervne table", coachSpot: "Sudijski sto",
      period: "Turnir", round: "Kolo", event: "Kolo turnira", absent: "Nije igrao",
      result: "Poeni (0, 1 ili 3)",
    },
    defaults: rules(0, 3),
    suggestedPrice: 10,
  },
  {
    id: "custom",
    name: "Svoja tema",
    icon: "✨",
    tagline: "Izmisli sve: nazive, scenu i bodovanje",
    scene: "arena",
    labels: {
      player: "Takmičar", players: "Takmičari", coach: "Mentor", coaches: "Mentori",
      starters: "Prvi tim", bench: "Rezerve", coachSpot: "Mentorsko mesto",
      period: "Sezona", round: "Kolo", event: "Izazov", absent: "Nije učestvovao",
      result: "Poeni",
    },
    defaults: base,
    suggestedPrice: 10,
  },
];

export function getTheme(id: string | null | undefined): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

type LeagueLike = { theme: string; scene?: string | null; labels?: unknown };

export function leagueLabels(league: LeagueLike): Labels {
  const theme = getTheme(league.theme);
  const custom = (league.labels && typeof league.labels === "object" ? league.labels : {}) as Partial<Labels>;
  const out = { ...theme.labels };
  for (const f of LABEL_FIELDS) {
    const v = custom[f.key];
    if (typeof v === "string" && v.trim()) out[f.key] = v.trim();
  }
  return out;
}

export function leagueScene(league: LeagueLike): SceneKind {
  const s = league.scene as SceneKind | null | undefined;
  return s && (SCENES as readonly string[]).includes(s) ? s : getTheme(league.theme).scene;
}
