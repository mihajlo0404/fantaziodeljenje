import Link from "next/link";
import { Suspense } from "react";
import { Card, Flash, Loading, btnCls, inputCls } from "@/components/ui";
import { getSession } from "@/lib/data";
import { getTheme } from "@/lib/themes";
import { joinLeague } from "../../lige/actions";

async function Invite({ params, searchParams }: PageProps<"/pridruzi/[code]">) {
  const [{ code }, sp] = await Promise.all([params, searchParams]);
  const { supabase } = await getSession();
  const { data } = await supabase.rpc("league_preview", { p_code: decodeURIComponent(code) });
  const league = (data ?? [])[0] as
    | { id: string; name: string; description: string; theme: string; member_count: number; already_member: boolean }
    | undefined;

  if (!league) {
    return (
      <Card>
        <p className="py-6 text-center text-muted">
          Liga sa ovim kodom ne postoji. Proveri link ili <Link href="/pridruzi" className="text-accent">unesi kod ručno</Link>.
        </p>
      </Card>
    );
  }
  const theme = getTheme(league.theme);

  return (
    <>
      <Flash error={sp.greska} />
      <div className="hero-glow relative overflow-hidden rounded-3xl border border-line p-6 text-center sm:p-8">
        <div className="text-5xl" aria-hidden>{theme.icon}</div>
        <p className="mt-2 font-display text-sm font-semibold uppercase tracking-[0.25em] text-accent">Poziv u ligu</p>
        <h1 className="font-display text-4xl font-extrabold uppercase leading-none sm:text-5xl">{league.name}</h1>
        {league.description && <p className="mt-2 text-muted">{league.description}</p>}
        <p className="mt-2 text-sm text-muted">
          {theme.name} · {Number(league.member_count)} {Number(league.member_count) === 1 ? "član" : "članova"}
        </p>
      </div>

      <Card className="mt-4">
        {league.already_member ? (
          <Link href={`/liga/${league.id}`} className={`${btnCls} w-full`}>Već si u ligi – otvori je →</Link>
        ) : (
          <form action={joinLeague} className="space-y-3">
            <input type="hidden" name="code" value={decodeURIComponent(code)} />
            <input type="hidden" name="back" value={`/pridruzi/${code}`} />
            <input name="team_name" maxLength={40} placeholder="Naziv tvog tima (opciono)" className={inputCls} />
            <button className={`${btnCls} w-full py-3 text-lg`}>Uđi u ligu →</button>
          </form>
        )}
      </Card>
    </>
  );
}

export default function Page(props: PageProps<"/pridruzi/[code]">) {
  return (
    <div className="mx-auto max-w-lg">
      <Suspense fallback={<Loading />}>
        <Invite {...props} />
      </Suspense>
    </div>
  );
}
