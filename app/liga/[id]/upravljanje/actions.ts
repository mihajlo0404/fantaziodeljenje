"use server";

// Sve akcije rade kao ulogovani korisnik; RLS u bazi dozvoljava izmene samo vlasniku/adminima lige.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LABEL_FIELDS, SCENES, getTheme } from "@/lib/themes";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const num = (fd: FormData, k: string) => Number(str(fd, k).replace(",", "."));
const lid = (fd: FormData) => str(fd, "league_id");

function finish(fd: FormData, sub: string, error?: { message: string } | null, okMsg = "Sačuvano"): never {
  const base = `/liga/${lid(fd)}`;
  revalidatePath(base, "layout");
  if (error) redirect(`${base}${sub}?greska=${encodeURIComponent(error.message)}`);
  redirect(`${base}${sub}?ok=${encodeURIComponent(okMsg)}`);
}

// ---------- Liga: opšte, pravila, izgled ----------
const NUMERIC = [
  "starters_count",
  "bench_count",
  "budget",
  "captain_multiplier",
  "bench_multiplier",
  "prediction_multiplier",
  "transfers_per_round",
  "points_min",
  "points_max",
  "price_offset",
  "coach_price_offset",
  "price_k",
  "price_divisor",
  "coach_price_k",
  "coach_price_divisor",
  "absent_price_change",
  "price_min",
] as const;

export async function updateLeague(fd: FormData) {
  const supabase = await createClient();
  const values: Record<string, unknown> = {
    name: str(fd, "name"),
    description: str(fd, "description"),
    is_public: fd.get("is_public") === "on",
    reveal_lineups: fd.get("reveal_lineups") === "on",
    coach_enabled: fd.get("coach_enabled") === "on",
    prediction_enabled: fd.get("prediction_enabled") === "on",
    coach_points_mode: str(fd, "coach_points_mode") === "manual" ? "manual" : "average",
  };
  for (const f of NUMERIC) {
    const v = num(fd, f);
    if (!Number.isFinite(v)) finish(fd, "/upravljanje", { message: `Neispravna vrednost: ${f}` });
    values[f] = v;
  }
  const { error } = await supabase.from("leagues").update(values).eq("id", lid(fd));
  finish(fd, "/upravljanje", error);
}

export async function updateLook(fd: FormData) {
  const supabase = await createClient();
  const theme = getTheme(str(fd, "theme"));
  const scene = str(fd, "scene");
  const accent = str(fd, "accent");
  const labels: Record<string, string> = {};
  for (const f of LABEL_FIELDS) {
    const v = str(fd, `label_${f.key}`);
    if (v && v !== theme.labels[f.key]) labels[f.key] = v.slice(0, 40);
  }
  const { error } = await supabase
    .from("leagues")
    .update({
      theme: theme.id,
      scene: (SCENES as readonly string[]).includes(scene) && scene !== theme.scene ? scene : null,
      accent: /^#[0-9a-fA-F]{6}$/.test(accent) ? accent : null,
      labels,
    })
    .eq("id", lid(fd));
  finish(fd, "/upravljanje/izgled", error);
}

export async function applyThemeDefaults(fd: FormData) {
  const supabase = await createClient();
  const theme = getTheme(str(fd, "theme"));
  const { error } = await supabase.from("leagues").update({ ...theme.defaults }).eq("id", lid(fd));
  finish(fd, "/upravljanje", error, `Pravila postavljena na podrazumevana za temu „${theme.name}“`);
}

export async function newInviteCode(fd: FormData) {
  const supabase = await createClient();
  const code = Array.from(crypto.getRandomValues(new Uint8Array(4)))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
  const { error } = await supabase.from("leagues").update({ invite_code: code }).eq("id", lid(fd));
  finish(fd, "/upravljanje/clanovi", error, "Napravljen je novi kod – stari više ne važi");
}

export async function deleteLeague(fd: FormData) {
  const supabase = await createClient();
  if (str(fd, "confirm") !== "OBRIŠI") finish(fd, "/upravljanje", { message: "Upiši OBRIŠI da potvrdiš brisanje" });
  const { data, error } = await supabase.from("leagues").delete().eq("id", lid(fd)).select("id");
  if (error || !data?.length) finish(fd, "/upravljanje", error ?? { message: "Samo vlasnik može da obriše ligu" });
  revalidatePath("/", "layout");
  redirect(`/?ok=${encodeURIComponent("Liga je obrisana")}`);
}

// ---------- Igrači i treneri ----------
export async function createPlayer(fd: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("players").insert({
    league_id: lid(fd),
    name: str(fd, "name"),
    subtitle: str(fd, "subtitle"),
    role: str(fd, "role") === "coach" ? "coach" : "student",
    price: num(fd, "price"),
  });
  finish(fd, "/upravljanje/igraci", error, "Dodato");
}

/** Više igrača odjednom: jedan po redu, "Ime Prezime; cena; opis" (cena i opis opcioni). */
export async function bulkCreatePlayers(fd: FormData) {
  const supabase = await createClient();
  const role = str(fd, "role") === "coach" ? "coach" : "student";
  const defPrice = num(fd, "default_price") || 9;
  const rows = str(fd, "lines")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 200)
    .map((line) => {
      const [name, price, subtitle] = line.split(/[;\t]/).map((x) => x.trim());
      const p = Number((price ?? "").replace(",", "."));
      return { league_id: lid(fd), name, role, subtitle: subtitle ?? "", price: Number.isFinite(p) && p > 0 ? p : defPrice };
    })
    .filter((r) => r.name);
  if (!rows.length) finish(fd, "/upravljanje/igraci", { message: "Nema nijednog imena" });
  const { error } = await supabase.from("players").insert(rows);
  finish(fd, "/upravljanje/igraci", error, `Dodato: ${rows.length}`);
}

export async function updatePlayer(fd: FormData) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("players")
    .update({ name: str(fd, "name"), subtitle: str(fd, "subtitle"), price: num(fd, "price"), active: fd.get("active") === "on" })
    .eq("id", str(fd, "id"))
    .eq("league_id", lid(fd));
  finish(fd, "/upravljanje/igraci", error);
}

export async function deletePlayer(fd: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("players").delete().eq("id", str(fd, "id")).eq("league_id", lid(fd));
  finish(
    fd,
    "/upravljanje/igraci",
    error ? { message: "Igrač je već bio u nečijem timu – umesto brisanja ga deaktiviraj." } : null,
    "Obrisano",
  );
}

// ---------- Periodi ----------
export async function createTerm(fd: FormData) {
  const supabase = await createClient();
  const { count } = await supabase.from("terms").select("*", { count: "exact", head: true }).eq("league_id", lid(fd));
  const { error } = await supabase.from("terms").insert({ league_id: lid(fd), name: str(fd, "name"), sort_order: (count ?? 0) + 1 });
  finish(fd, "/upravljanje/kola", error, "Period dodat");
}

export async function updateTerm(fd: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("terms").update({ name: str(fd, "name") }).eq("id", num(fd, "id")).eq("league_id", lid(fd));
  finish(fd, "/upravljanje/kola", error);
}

// ---------- Kola ----------
export async function createRound(fd: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("rounds").insert({
    league_id: lid(fd),
    term_id: num(fd, "term_id"),
    number: num(fd, "number"),
    name: str(fd, "name"),
    deadline: str(fd, "deadline"),
  });
  finish(fd, "/upravljanje/kola", error, "Kolo dodato");
}

export async function updateRound(fd: FormData) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("rounds")
    .update({ name: str(fd, "name"), deadline: str(fd, "deadline"), term_id: num(fd, "term_id") })
    .eq("id", num(fd, "id"))
    .eq("league_id", lid(fd));
  finish(fd, "/upravljanje/kola", error);
}

export async function deleteRound(fd: FormData) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("rounds")
    .delete()
    .eq("id", num(fd, "id"))
    .eq("league_id", lid(fd))
    .eq("status", "upcoming")
    .select("id");
  finish(fd, "/upravljanje/kola", error ?? (data?.length ? null : { message: "Obračunato kolo se ne može obrisati" }), "Kolo obrisano");
}

// ---------- Rezultati ----------
export async function saveResults(fd: FormData) {
  const roundId = num(fd, "round_id");
  const sub = `/upravljanje/kola/${roundId}`;
  const supabase = await createClient();
  const ids = fd.getAll("player_id").map(String);

  const rows = [];
  for (const id of ids) {
    const raw = str(fd, `points_${id}`).replace(",", ".");
    const absent = fd.get(`absent_${id}`) === "on" || raw === "";
    const points = absent ? 0 : Math.round(Number(raw) * 10) / 10;
    if (!absent && !Number.isFinite(points)) finish(fd, sub, { message: "Neispravan broj poena" });
    rows.push({ round_id: roundId, player_id: id, points, absent });
  }
  const { error } = await supabase.from("round_results").upsert(rows);
  finish(fd, sub, error, "Rezultati sačuvani");
}

export async function scoreRound(fd: FormData) {
  const roundId = num(fd, "round_id");
  const supabase = await createClient();
  const { error } = await supabase.rpc("score_round", { p_round_id: roundId });
  finish(fd, `/upravljanje/kola/${roundId}`, error, "Kolo je obračunato – poeni i cene su ažurirani");
}

// ---------- Članovi ----------
export async function updateMember(fd: FormData) {
  const supabase = await createClient();
  const userId = str(fd, "user_id");
  const role = str(fd, "role");
  if (role === "admin" || role === "member") {
    const { error } = await supabase.from("league_members").update({ role }).eq("league_id", lid(fd)).eq("user_id", userId);
    if (error) finish(fd, "/upravljanje/clanovi", error);
  }
  const teamName = str(fd, "team_name");
  if (teamName) {
    const { error } = await supabase.from("fantasy_teams").update({ name: teamName }).eq("league_id", lid(fd)).eq("user_id", userId);
    if (error) finish(fd, "/upravljanje/clanovi", error);
  }
  finish(fd, "/upravljanje/clanovi");
}

export async function removeMember(fd: FormData) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("league_members")
    .delete()
    .eq("league_id", lid(fd))
    .eq("user_id", str(fd, "user_id"))
    .select("user_id");
  finish(fd, "/upravljanje/clanovi", error ?? (data?.length ? null : { message: "Član nije uklonjen" }), "Član je uklonjen iz lige");
}
