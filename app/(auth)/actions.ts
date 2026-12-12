"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** Dozvoljeni su samo lokalni putevi (zaštita od preusmeravanja na tuđe sajtove). */
const safeNext = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "");
  return s.startsWith("/") && !s.startsWith("//") ? s : "/";
};

const back = (path: string, msg: string, next: string) =>
  redirect(`${path}?greska=${encodeURIComponent(msg)}${next !== "/" ? `&next=${encodeURIComponent(next)}` : ""}`);

export async function signIn(formData: FormData) {
  const next = safeNext(formData.get("next"));
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
  });
  if (error) back("/prijava", "Pogrešan email ili lozinka", next);
  redirect(next);
}

export async function signUp(formData: FormData) {
  const next = safeNext(formData.get("next"));
  const displayName = String(formData.get("display_name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!displayName) back("/registracija", "Unesite ime", next);
  if (password.length < 6) back("/registracija", "Lozinka mora imati bar 6 karaktera", next);

  // Link za potvrdu vodi na adresu sa koje je rađena registracija (Vercel, a ne localhost).
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  const origin = h.get("origin") ?? (host ? `${proto}://${host}` : "");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: displayName },
      emailRedirectTo: origin ? `${origin}/auth/potvrda?next=${encodeURIComponent(next)}` : undefined,
    },
  });
  if (error) back("/registracija", error.message, next);

  // Ako je u Supabase uključena potvrda emaila, sesija još ne postoji.
  if (!data.session) {
    redirect(`/prijava?ok=${encodeURIComponent("Proverite email i potvrdite nalog, pa se prijavite.")}`);
  }
  redirect(next);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/prijava");
}
