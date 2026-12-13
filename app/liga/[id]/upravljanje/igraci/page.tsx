import { Suspense } from "react";
import { Card, Flash, Loading, btnCls, btnGhostCls, inputCls } from "@/components/ui";
import { formKey, requireLeagueAdmin, type Player } from "@/lib/data";
import { bulkCreatePlayers, createPlayer, deletePlayer, suggestPrices, updatePlayer } from "../actions";

function PlayerRow({ p, leagueId }: { p: Player; leagueId: string }) {
  return (
    <li className="py-2">
      <form key={formKey(p)} action={updatePlayer} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="league_id" value={leagueId} />
        <input type="hidden" name="id" value={p.id} />
        <input name="name" defaultValue={p.name} required className={`${inputCls} min-w-40 flex-[2]`} />
        <input name="subtitle" defaultValue={p.subtitle} placeholder="Opis (opciono)" className={`${inputCls} min-w-28 flex-1`} />
        <input name="price" type="number" step="0.01" min="0.01" defaultValue={p.price} required className={`${inputCls} w-24`} />
        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" name="active" defaultChecked={p.active} className="accent-[#ff6b00]" /> aktivan
        </label>
        <button className={btnGhostCls}>Sačuvaj</button>
        <button formAction={deletePlayer} className={`${btnGhostCls} text-bad`}>Obriši</button>
      </form>
    </li>
  );
}

async function PlayersAdmin({ params, searchParams }: PageProps<"/liga/[id]/upravljanje/igraci">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { supabase, labels, league, theme } = await requireLeagueAdmin(id);
  const { data } = await supabase.from("players").select("*").eq("league_id", id).order("name");
  const players = (data ?? []) as Player[];
  const students = players.filter((p) => p.role === "student");
  const coaches = players.filter((p) => p.role === "coach");
  const needed = league.starters_count + league.bench_count;

  return (
    <div className="space-y-4">
      <Flash error={sp.greska} ok={sp.ok} />

      {students.length < needed && (
        <p className="rounded-xl border border-accent-2/40 bg-accent-2/10 px-4 py-3 text-sm text-accent-2">
          Za jedan tim treba bar {needed} ({labels.players.toLowerCase()}){league.coach_enabled ? ` i 1 ${labels.coach.toLowerCase()}` : ""}.
          Dodaj ih još {needed - students.length}. Što više igrača, to su timovi raznovrsniji.
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Dodaj jednog">
          <form action={createPlayer} className="space-y-2">
            <input type="hidden" name="league_id" value={id} />
            <div className="flex flex-wrap gap-2">
              <input name="name" required placeholder="Ime i prezime" className={`${inputCls} min-w-44 flex-1`} />
              <select name="role" className={`${inputCls} w-40`}>
                <option value="student">{labels.player}</option>
                {league.coach_enabled && <option value="coach">{labels.coach}</option>}
              </select>
            </div>
            <div className="flex flex-wrap gap-2">
              <input name="subtitle" placeholder="Opis (npr. pozicija, odeljenje)" className={`${inputCls} min-w-44 flex-1`} />
              <input name="price" type="number" step="0.01" min="0.01" required defaultValue={theme.suggestedPrice} className={`${inputCls} w-28`} />
              <button className={btnCls}>Dodaj</button>
            </div>
          </form>
        </Card>

        <Card title="Dodaj više odjednom">
          <form action={bulkCreatePlayers} className="space-y-2">
            <input type="hidden" name="league_id" value={id} />
            <textarea
              name="lines"
              rows={4}
              required
              placeholder={"Jedan po redu:\nMarko Petrović\nAna Jovanović; 10.5\nLuka Nikolić; 8; Bek"}
              className={`${inputCls} font-mono`}
            />
            <div className="flex flex-wrap items-center gap-2">
              <select name="role" className={`${inputCls} w-40`}>
                <option value="student">{labels.players}</option>
                {league.coach_enabled && <option value="coach">{labels.coaches}</option>}
              </select>
              <label className="flex items-center gap-2 text-sm text-muted">
                cena
                <input name="default_price" type="number" step="0.01" min="0.01" defaultValue={theme.suggestedPrice} className={`${inputCls} w-24`} />
              </label>
              <button className={btnCls}>Dodaj sve</button>
            </div>
            <p className="text-xs text-muted">Format: ime; cena; opis – cena i opis su opcioni.</p>
          </form>
        </Card>
      </div>

      <Card title="Cene iz proseka">
        <form action={suggestPrices} className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="league_id" value={id} />
          <p className="flex-1 text-sm text-muted">
            Sajt postavlja cenu svakom igraču iz njegovog proseka rezultata: fantazi poeni ÷ {Number(league.price_k)}, od {Number(league.cheap_price)} do {Number(league.top_price)} kredita (najslabiji ~{Number(league.cheap_result)} → {Number(league.cheap_price)}, najbolji ~{Number(league.top_result)} → {Number(league.top_price)}).
            Igrači bez rezultata ostaju na svojoj ceni.
          </p>
          <button className={btnGhostCls} data-tip="Prepisuje cene igrača koji imaju rezultate">Predloži cene</button>
        </form>
      </Card>

      <Card title={`${labels.players} (${students.length})`}>
        {students.length === 0 ? (
          <p className="text-sm text-muted">Još nema nikoga.</p>
        ) : (
          <ul className="divide-y divide-line">{students.map((p) => <PlayerRow key={p.id} p={p} leagueId={id} />)}</ul>
        )}
      </Card>
      {league.coach_enabled && (
        <Card title={`${labels.coaches} (${coaches.length})`}>
          {coaches.length === 0 ? (
            <p className="text-sm text-muted">Dodaj bar jednog – svaki tim mora da ima {labels.coach.toLowerCase()}.</p>
          ) : (
            <ul className="divide-y divide-line">{coaches.map((p) => <PlayerRow key={p.id} p={p} leagueId={id} />)}</ul>
          )}
        </Card>
      )}
      <p className="text-xs text-muted">
        Cene se automatski menjaju posle svakog obračunatog kola; ovde ih možeš i ručno ispraviti. Neaktivni se ne mogu kupiti.
      </p>
    </div>
  );
}

export default function Page(props: PageProps<"/liga/[id]/upravljanje/igraci">) {
  return (
    <Suspense fallback={<Loading />}>
      <PlayersAdmin {...props} />
    </Suspense>
  );
}
