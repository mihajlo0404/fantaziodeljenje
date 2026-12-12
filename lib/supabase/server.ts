import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";

/** Supabase klijent za Server Components i Server Actions (radi kao ulogovani korisnik, poštuje RLS). */
export async function createClient() {
  const cookieStore = await cookies();
  // Supabase interno čita Date.now() (istek sesije). Sa Partial Prefetching-om cookies()
  // se razreši i tokom pre-renderovanja, pa auth deo mora da ide tek u stvarnom zahtevu.
  await io();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Poziv iz Server Componenta: cookies se ne mogu upisati,
            // sesiju osvežava proxy.ts.
          }
        },
      },
    },
  );
}
