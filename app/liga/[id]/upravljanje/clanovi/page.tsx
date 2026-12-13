import { Suspense } from "react";
import { CopyInvite } from "@/components/copy-invite";
import { Card, Flash, Loading, btnGhostCls, inputCls } from "@/components/ui";
import { formKey, requireLeagueAdmin } from "@/lib/data";
import { newInviteCode, removeMember, updateMember } from "../actions";

async function Members({ params, searchParams }: PageProps<"/liga/[id]/upravljanje/clanovi">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { supabase, league, user } = await requireLeagueAdmin(id);

  const [{ data: members }, { data: teams }] = await Promise.all([
    supabase.from("league_members").select("user_id, role, joined_at, profiles(display_name)").eq("league_id", id).order("joined_at"),
    supabase.from("fantasy_teams").select("user_id, name, bank").eq("league_id", id),
  ]);
  const teamBy = new Map((teams ?? []).map((t) => [t.user_id, t]));
  const rows = (members ?? []).map((m) => ({
    user_id: m.user_id,
    role: m.role as "owner" | "admin" | "member",
    name: (m.profiles as unknown as { display_name: string } | null)?.display_name ?? "",
    team: teamBy.get(m.user_id),
  }));

  return (
    <div className="space-y-4">
      <Flash error={sp.greska} ok={sp.ok} />
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <Card title={`Članovi (${rows.length})`}>
          <ul className="divide-y divide-line">
            {rows.map((r) => (
              <li key={r.user_id} className="py-2.5">
                <form key={formKey(r.role, r.team?.name)} action={updateMember} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="league_id" value={id} />
                  <input type="hidden" name="user_id" value={r.user_id} />
                  <span className="w-36 truncate font-semibold">
                    {r.name}
                    {r.user_id === user.id && <span className="ml-1 text-xs text-muted">(ti)</span>}
                  </span>
                  <input name="team_name" defaultValue={r.team?.name ?? ""} placeholder="Naziv tima" className={`${inputCls} min-w-36 flex-1`} />
                  {r.role === "owner" ? (
                    <span className="w-28 text-center font-display text-sm font-bold uppercase text-accent">Vlasnik</span>
                  ) : (
                    <select name="role" defaultValue={r.role} className={`${inputCls} w-28`}>
                      <option value="member">Član</option>
                      <option value="admin">Admin</option>
                    </select>
                  )}
                  <button className={btnGhostCls}>Sačuvaj</button>
                  {r.role !== "owner" && r.user_id !== user.id && (
                    <button formAction={removeMember} className={`${btnGhostCls} text-bad`}>Izbaci</button>
                  )}
                </form>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">Admini mogu da menjaju pravila, igrače, kola i rezultate. Izbacivanje briše tim tog člana.</p>
        </Card>

        <div className="space-y-4">
          <Card title="Pozivni kod">
            <CopyInvite code={league.invite_code} />
            <form action={newInviteCode} className="mt-3">
              <input type="hidden" name="league_id" value={id} />
              <button className={`${btnGhostCls} w-full`}>Napravi novi kod</button>
            </form>
            <p className="mt-2 text-xs text-muted">Novi kod poništava stari – korisno ako je link procureo.</p>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function Page(props: PageProps<"/liga/[id]/upravljanje/clanovi">) {
  return (
    <Suspense fallback={<Loading />}>
      <Members {...props} />
    </Suspense>
  );
}
