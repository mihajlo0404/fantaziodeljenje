"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getTheme } from "@/lib/themes";
import { autoRules, defaultTypical, suggestPrice } from "@/lib/scoring";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const fail = (path: string, msg: string) => redirect(`${path}?greska=${encodeURIComponent(msg)}`);

const SAMPLE_NAMES = [
  "Marko Petrović", "Ana Jovanović", "Luka Nikolić", "Mina Ilić", "Stefan Đorđević",
  "Sara Marković", "Nikola Stojanović", "Jelena Pavlović", "Filip Popović", "Teodora Kostić",
];

export async function createLeague(fd: FormData) {
  const name = str(fd, "name");
  const theme = getTheme(str(fd, "theme"));
  if (name.length < 2) fail("/lige/nova", "Naziv lige mora imati bar 2 karaktera");

  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("create_league", {
    p_name: name,
    p_theme: theme.id,
    p_team_name: str(fd, "team_name"),
    p_period_name: `1. ${theme.labels.period.toLowerCase()}`,
  });
  if (error || !id) fail("/lige/nova", error?.message ?? "Liga nije napravljena");

  // raspon rezultata → sajt sam smišlja fantazi poene, cene i katedru
  const d = theme.defaults;
  const num = (k: string) => Number(str(fd, k).replace(",", "."));
  let lo = num("points_min"), hi = num("points_max");
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo) [lo, hi] = [d.points_min, d.points_max];
  let typical = num("typical");
  if (!Number.isFinite(typical) || typical <= lo || typical >= hi) typical = defaultTypical(lo, hi);
  const identity = d.fp_curve === 1 && d.fp_min === d.points_min && d.fp_max === d.points_max;
  const rules = identity ? { ...autoRules(lo, hi, typical), fp_min: lo, fp_max: hi, fp_curve: 1 } : autoRules(lo, hi, typical);

  const accent = str(fd, "accent");
  const { error: e2 } = await supabase
    .from("leagues")
    .update({
      ...theme.defaults,
      ...rules,
      description: str(fd, "description"),
      is_public: fd.get("is_public") === "on",
      accent: /^#[0-9a-fA-F]{6}$/.test(accent) ? accent : null,
    })
    .eq("id", id);
  if (e2) fail("/lige/nova", e2.message);

  // primer igrača + prvo kolo, da liga odmah može da se igra
  if (fd.get("sample") === "on") {
    // primeri od slabijih do najboljih: cena iz uobičajenog rezultata (FP ÷ 1.1, 4–16)
    const shares = [0.42, 0.5, 0.56, 0.6, 0.64, 0.67, 0.7, 0.74, 0.78, 0.84];
    await supabase.from("players").insert([
      ...SAMPLE_NAMES.map((n, i) => ({
        league_id: id,
        name: n,
        role: "student" as const,
        price: suggestPrice(lo + shares[(i * 7) % shares.length] * (hi - lo), rules),
      })),
      { league_id: id, name: `${theme.labels.coach} Milena`, role: "coach" as const, price: 10 },
      { league_id: id, name: `${theme.labels.coach} Dragan`, role: "coach" as const, price: 9 },
    ]);
    const { data: term } = await supabase.from("terms").select("id").eq("league_id", id).limit(1).single();
    if (term) {
      const deadline = new Date();
      deadline.setDate(deadline.getDate() + 7);
      deadline.setHours(20, 0, 0, 0);
      await supabase.from("rounds").insert({
        league_id: id,
        term_id: term.id,
        number: 1,
        name: `${theme.labels.event} 1`,
        deadline: deadline.toISOString(),
      });
    }
    redirect(`/liga/${id}?ok=${encodeURIComponent("Liga je spremna! Pozovi prijatelje i sastavi tim.")}`);
  }

  redirect(`/liga/${id}/upravljanje/igraci?ok=${encodeURIComponent("Liga je napravljena! Sada dodaj igrače.")}`);
}

export async function joinLeague(fd: FormData) {
  const code = str(fd, "code");
  const back = str(fd, "back") || "/pridruzi";
  if (!code) fail(back, "Unesite kod lige");
  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("join_league", { p_code: code, p_team_name: str(fd, "team_name") });
  if (error || !id) fail(back, error?.message ?? "Ulazak nije uspeo");
  redirect(`/liga/${id}/tim?ok=${encodeURIComponent("Dobrodošao u ligu! Sastavi svoj tim.")}`);
}
