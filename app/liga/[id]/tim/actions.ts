"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type SaveResult = { ok: true } | { ok: false; error: string };

export async function saveLineup(input: {
  leagueId: string;
  roundId: number;
  starters: string[];
  bench: string[];
  coachId: string | null;
  captainId: string | null;
}): Promise<SaveResult> {
  const supabase = await createClient();
  // Sva pravila (rok, budžet, izmene, trener, liga) proverava baza u save_lineup.
  const { error } = await supabase.rpc("save_lineup", {
    p_round_id: input.roundId,
    p_starters: input.starters,
    p_bench: input.bench,
    p_coach_id: input.coachId,
    p_captain_id: input.captainId,
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath(`/liga/${input.leagueId}`, "layout");
  return { ok: true };
}

export async function savePrediction(input: { leagueId: string; roundId: number; value: number | null }): Promise<SaveResult> {
  const supabase = await createClient();
  // rok, opseg i članstvo proverava baza u save_prediction
  const { error } = await supabase.rpc("save_prediction", { p_round_id: input.roundId, p_value: input.value });
  if (error) return { ok: false, error: error.message };
  revalidatePath(`/liga/${input.leagueId}/tim`);
  return { ok: true };
}

export async function renameTeam(formData: FormData) {
  const leagueId = String(formData.get("league_id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const path = `/liga/${leagueId}/tim`;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!name || !user) redirect(`${path}?greska=${encodeURIComponent("Unesite naziv tima")}`);
  const { error } = await supabase.from("fantasy_teams").update({ name }).eq("league_id", leagueId).eq("user_id", user.id);
  if (error) redirect(`${path}?greska=${encodeURIComponent(error.message)}`);
  revalidatePath(`/liga/${leagueId}`, "layout");
  redirect(`${path}?ok=${encodeURIComponent("Naziv tima je sačuvan")}`);
}

export async function leaveLeague(formData: FormData) {
  const leagueId = String(formData.get("league_id") ?? "");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/prijava");
  const { error } = await supabase.from("league_members").delete().eq("league_id", leagueId).eq("user_id", user.id);
  if (error) redirect(`/liga/${leagueId}/tim?greska=${encodeURIComponent(error.message)}`);
  revalidatePath("/", "layout");
  redirect(`/?ok=${encodeURIComponent("Napustio si ligu")}`);
}
