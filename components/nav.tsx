import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/(auth)/actions";
import { initials } from "./seat";
import { NavLinks } from "./nav-links";

export async function Nav() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase.from("profiles").select("display_name").eq("id", user.id).single();
  const name = profile?.display_name ?? "";

  return (
    <nav className="flex flex-1 flex-wrap items-center gap-x-1">
      <NavLinks />
      <form action={signOut} className="ml-auto flex items-center gap-3 py-2">
        <span className="hidden items-center gap-2 text-sm text-muted sm:flex">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-surface-2 font-display text-xs font-bold text-foreground ring-2 ring-accent/60">
            {initials(name || "?")}
          </span>
          {name}
        </span>
        <button className="font-display text-sm font-semibold uppercase tracking-wider text-muted hover:text-foreground">
          Odjava
        </button>
      </form>
    </nav>
  );
}
