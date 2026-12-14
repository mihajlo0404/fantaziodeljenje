import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { leagueLabels, leagueScene, getTheme } from "@/lib/themes";

export type Supabase = Awaited<ReturnType<typeof createClient>>;

export type League = {
  id: string;
  name: string;
  description: string;
  theme: string;
  scene: string | null;
  labels: Record<string, string>;
  accent: string | null;
  owner_id: string | null;
  invite_code: string;
  is_public: boolean;
  reveal_lineups: boolean;
  starters_count: number;
  bench_count: number;
  coach_enabled: boolean;
  coach_points_mode: "average" | "manual";
  prediction_enabled: boolean;
  prediction_multiplier: number;
  budget: number;
  captain_multiplier: number;
  bench_multiplier: number;
  transfers_per_round: number;
  points_min: number;
  points_max: number;
  price_offset: number;
  coach_price_offset: number;
  price_k: number;
  price_divisor: number;
  coach_price_k: number;
  coach_price_divisor: number;
  absent_price_change: number;
  price_min: number;
  fp_min: number;
  fp_max: number;
  cheap_result: number;
  top_result: number;
  cheap_price: number;
  top_price: number;
  prediction_max: number;
  created_at: string;
};

export type Player = {
  id: string;
  league_id: string;
  name: string;
  subtitle: string;
  role: "student" | "coach";
  price: number;
  active: boolean;
};

export type Round = {
  id: number;
  league_id: string;
  term_id: number | null;
  number: number;
  name: string;
  deadline: string;
  status: "upcoming" | "scored";
};

export type Role = "owner" | "admin" | "member";

/** Trenutni korisnik + profil. Proxy već garantuje da je korisnik ulogovan. */
export async function getSession() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/prijava");

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, display_name, is_admin")
    .eq("id", user.id)
    .single();

  return {
    supabase,
    user,
    profile: profile ?? { id: user.id, display_name: "", is_admin: false },
  };
}

/** Liga + uloga trenutnog korisnika. Ne-članovi idu na stranicu za ulazak. */
export async function getLeagueContext(leagueId: string) {
  const session = await getSession();
  const { supabase, user, profile } = session;

  const [{ data: league }, { data: member }, { data: team }] = await Promise.all([
    supabase.from("leagues").select("*").eq("id", leagueId).maybeSingle(),
    supabase.from("league_members").select("role").eq("league_id", leagueId).eq("user_id", user.id).maybeSingle(),
    supabase.from("fantasy_teams").select("id, name, bank").eq("league_id", leagueId).eq("user_id", user.id).maybeSingle(),
  ]);
  if (!league) notFound();
  if (!member && !profile.is_admin) redirect(`/pridruzi/${league.id}`);

  const l = league as League;
  const role = (member?.role ?? "admin") as Role;
  return {
    ...session,
    league: l,
    role,
    isAdmin: role === "owner" || role === "admin" || Boolean(profile.is_admin),
    team: team as { id: string; name: string; bank: number | null } | null,
    labels: leagueLabels(l),
    scene: leagueScene(l),
    theme: getTheme(l.theme),
  };
}

/** Tekuće kolo lige: prvo neobračunato kolo kome rok još nije prošao. */
export async function getCurrentRound(supabase: Supabase, leagueId: string) {
  const { data: id } = await supabase.rpc("current_round_id", { p_league: leagueId });
  if (!id) return null;
  const { data } = await supabase.from("rounds").select("*").eq("id", id).single();
  return data as Round | null;
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleString("sr-Latn-RS", {
    timeZone: "Europe/Belgrade",
    day: "numeric",
    month: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Da li je trenutak prošao (van render funkcija, zbog React pravila čistoće). */
export function isPast(iso: string) {
  return new Date(iso).getTime() <= Date.now();
}

export function fmtPrice(n: number) {
  return Number(n).toFixed(2);
}

/** Pravila bodovanja lige kao brojevi (Supabase numeric stiže kao string). */
export function leagueRules(l: League) {
  return {
    points_min: Number(l.points_min),
    points_max: Number(l.points_max),
    fp_min: Number(l.fp_min),
    fp_max: Number(l.fp_max),
    cheap_result: Number(l.cheap_result),
    top_result: Number(l.top_result),
    cheap_price: Number(l.cheap_price),
    top_price: Number(l.top_price),
    price_offset: Number(l.price_offset),
    price_k: Number(l.price_k),
    price_divisor: Number(l.price_divisor),
    coach_price_offset: Number(l.coach_price_offset),
    coach_price_k: Number(l.coach_price_k),
    coach_price_divisor: Number(l.coach_price_divisor),
    price_min: Number(l.price_min),
    prediction_max: Number(l.prediction_max),
  };
}

export function fmtPts(n: number | string) {
  const v = Number(n);
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

/**
 * Ključ za formu sa podacima iz baze. Stranice ostaju sačuvane (skrivene) između navigacija, pa polja
 * sa defaultValue zadrže stare brojeve i posle čuvanja; novi ključ kad se podaci promene ponovo pravi formu.
 */
export const formKey = (...values: unknown[]) => JSON.stringify(values);

export const leagueHref = (id: string, sub = "") => `/liga/${id}${sub}`;

/** Kontekst lige za stranice upravljanja – samo vlasnik i admini lige. */
export async function requireLeagueAdmin(leagueId: string) {
  const ctx = await getLeagueContext(leagueId);
  if (!ctx.isAdmin) redirect(`/liga/${leagueId}`);
  return ctx;
}
