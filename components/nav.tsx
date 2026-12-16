import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/(auth)/actions";
import { initials } from "./seat";
import { NavLinks } from "./nav-links";
import { MobileMenu } from "./mobile-menu";

export async function Nav() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase.from("profiles").select("display_name").eq("id", user.id).single();
  const name = profile?.display_name ?? "";

  return (
    // na telefonu: sklopljen iza ☰, otvara se kao lista ispod logoa
    <MobileMenu>
      <div className="flex flex-col lg:flex-row">
        <NavLinks />
      </div>
      <form
        action={signOut}
        className="mt-1 flex items-center justify-between gap-3 border-t border-line pt-2 lg:ml-auto lg:mt-0 lg:justify-start lg:border-0 lg:py-2"
      >
        <span className="flex items-center gap-2 text-sm text-muted">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-surface-2 font-display text-xs font-bold text-foreground ring-2 ring-accent/60">
            {initials(name || "?")}
          </span>
          {name}
        </span>
        <button className="px-2 py-2 font-display text-sm font-semibold uppercase tracking-wider text-muted hover:text-foreground lg:px-0">
          Odjava
        </button>
      </form>
    </MobileMenu>
  );
}
