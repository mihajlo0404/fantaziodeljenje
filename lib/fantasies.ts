/** Spoljne fantazi igre koje korisnik može da doda na stranicu „Sve fantazi". */

export type GameId = "fpl" | "ucl" | "f1" | "nba" | "euroleague";

export type Game = {
  id: GameId;
  name: string;
  short: string;
  sport: string;
  url: string;
  /** boje oznake: [pozadina, tekst/akcent] */
  colors: [string, string];
  blurb: string;
  /** igra ima javne podatke po ID-u tima */
  idData?: { label: string; help: string };
};

export const GAMES: Game[] = [
  {
    id: "fpl",
    name: "Fantasy Premier League",
    short: "PL",
    sport: "Fudbal · Premijer liga",
    url: "https://fantasy.premierleague.com/",
    colors: ["#37003c", "#00ff87"],
    blurb: "15 igrača, 100 miliona, kolo po kolo Premijer lige.",
    idData: {
      label: "ID tima",
      help: "Na sajtu FPL otvori Points: broj u adresi posle /entry/ je tvoj ID.",
    },
  },
  {
    id: "nba",
    name: "NBA Fantasy",
    short: "NBA",
    sport: "Košarka · NBA",
    url: "https://nbafantasy.nba.com/",
    colors: ["#1d428a", "#ff4d5e"],
    blurb: "Dnevne izmene, 10 igrača, 5 u igri svakog dana.",
    idData: {
      label: "ID tima",
      help: "Na sajtu NBA Fantasy otvori Points: broj u adresi posle /entry/ je tvoj ID.",
    },
  },
  {
    id: "euroleague",
    name: "Evroliga Fantazi",
    short: "EL",
    sport: "Košarka · Evroliga",
    url: "https://euroleaguefantasy.euroleaguebasketball.net/",
    colors: ["#2b1a0a", "#ff7a1a"],
    blurb: "EuroLeague Fantasy Challenge: tim od 10 igrača, kolo po kolo.",
  },
  {
    id: "f1",
    name: "F1 Fantasy",
    short: "F1",
    sport: "Formula 1",
    url: "https://fantasy.formula1.com/",
    colors: ["#15151e", "#ff2a1f"],
    blurb: "5 vozača i 2 konstruktora, budžet 100 miliona, trka po trka.",
  },
  {
    id: "ucl",
    name: "UCL Fantasy",
    short: "UCL",
    sport: "Fudbal · Liga šampiona",
    url: "https://gaming.uefa.com/en/uclfantasy",
    colors: ["#0b1e5b", "#3fd0ff"],
    blurb: "Fantazi Lige šampiona: 15 igrača, izmene pred svako kolo.",
  },
];

export const gameById = (id: string) => GAMES.find((g) => g.id === id);

export type ExternalFantasy = {
  game: GameId;
  team_name: string;
  external_id: string;
  points: number | null;
  rank: number | null;
  updated_at: string;
};
