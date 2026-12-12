"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { gameById } from "@/lib/fantasies";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const back = (q: string, msg: string) => redirect(`/fantazi?${q}=${encodeURIComponent(msg)}`);

/** Dodaje igru na listu ili je sklanja ako je već tu. */
export async function toggleFantasy(fd: FormData) {
  const game = gameById(str(fd, "game"));
  if (!game) back("greska", "Nepoznata igra");
  const supabase = await createClient();
  const { data: existing } = await supabase.from("external_fantasies").select("game").eq("game", game!.id).maybeSingle();
  const { error } = existing
    ? await supabase.from("external_fantasies").delete().eq("game", game!.id)
    : await supabase.from("external_fantasies").insert({ game: game!.id });
  if (error) back("greska", error.message);
  revalidatePath("/fantazi");
  revalidatePath("/");
}

export async function saveFantasy(fd: FormData) {
  const game = gameById(str(fd, "game"));
  if (!game) back("greska", "Nepoznata igra");

  const teamName = str(fd, "team_name").slice(0, 60);
  const externalId = str(fd, "external_id").replace(/\D/g, "");
  if (externalId.length > 12) back("greska", "ID tima je predugačak");

  const num = (k: string) => {
    const v = str(fd, k).replace(/\s|\./g, "").replace(",", ".");
    return v === "" ? null : Number(v);
  };
  const points = num("points");
  const rank = num("rank");
  if (points != null && !Number.isFinite(points)) back("greska", "Poeni moraju biti broj");
  if (rank != null && (!Number.isInteger(rank) || rank < 1)) back("greska", "Plasman mora biti ceo broj veći od 0");

  const supabase = await createClient();
  const { error } = await supabase
    .from("external_fantasies")
    .update({
      team_name: teamName,
      external_id: game!.idData ? externalId : "",
      points,
      rank,
      updated_at: new Date().toISOString(),
    })
    .eq("game", game!.id);
  if (error) back("greska", error.message);
  revalidatePath("/fantazi");
  revalidatePath("/");
  back("ok", `${game!.name}: sačuvano`);
}
