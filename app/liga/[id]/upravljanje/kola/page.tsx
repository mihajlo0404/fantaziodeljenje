import Link from "next/link";
import { Suspense } from "react";
import { DateTimeInput } from "@/components/datetime-input";
import { Card, Flash, Loading, btnCls, btnGhostCls, inputCls } from "@/components/ui";
import { formKey, formatDate, isPast, requireLeagueAdmin, type Round } from "@/lib/data";
import { createRound, createTerm, deleteRound, updateRound, updateTerm } from "../actions";

function TermSelect({ terms, value }: { terms: { id: number; name: string }[]; value?: number }) {
  return (
    <select name="term_id" defaultValue={value} required className={`${inputCls} w-44`}>
      {terms.map((t) => (
        <option key={t.id} value={t.id}>{t.name}</option>
      ))}
    </select>
  );
}

async function RoundsAdmin({ params, searchParams }: PageProps<"/liga/[id]/upravljanje/kola">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { supabase, labels } = await requireLeagueAdmin(id);
  const [{ data: terms }, { data: roundsData }] = await Promise.all([
    supabase.from("terms").select("*").eq("league_id", id).order("sort_order"),
    supabase.from("rounds").select("*").eq("league_id", id).order("number"),
  ]);
  const rounds = (roundsData ?? []) as Round[];
  const nextNumber = (rounds.at(-1)?.number ?? 0) + 1;
  const round = labels.round.toLowerCase();

  return (
    <div className="space-y-4">
      <Flash error={sp.greska} ok={sp.ok} />

      <Card title={`Novo ${round} (${labels.event.toLowerCase()})`}>
        {(terms ?? []).length === 0 ? (
          <p className="text-sm text-muted">Prvo dodaj period ispod.</p>
        ) : (
          <form key={formKey(nextNumber, terms)} action={createRound} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="league_id" value={id} />
            <label className="text-sm">
              <span className="block text-xs text-muted">Br.</span>
              <input name="number" type="number" min="1" defaultValue={nextNumber} required className={`${inputCls} w-20`} />
            </label>
            <label className="min-w-48 flex-1 text-sm">
              <span className="block text-xs text-muted">Naziv</span>
              <input name="name" required defaultValue={`${labels.event} ${nextNumber}`} className={inputCls} />
            </label>
            <label className="text-sm">
              <span className="block text-xs text-muted">{labels.period}</span>
              <TermSelect terms={terms ?? []} value={terms?.at(-1)?.id} />
            </label>
            <label className="text-sm">
              <span className="block text-xs text-muted">Rok za izmene timova</span>
              <DateTimeInput name="deadline" className={`${inputCls} w-52`} />
            </label>
            <button className={btnCls}>Dodaj</button>
          </form>
        )}
        <p className="mt-3 text-xs text-muted">
          Do roka menadžeri slažu i menjaju timove. Posle roka uneseš rezultate i klikneš „Obračunaj“.
        </p>
      </Card>

      <Card title="Raspored">
        {rounds.length === 0 ? (
          <p className="text-sm text-muted">Još nema nijednog kola.</p>
        ) : (
          <ul className="divide-y divide-line">
            {rounds.map((r) => {
              const locked = isPast(r.deadline);
              return (
                <li key={r.id} className="py-3">
                  <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-display text-lg font-bold uppercase">{r.number}. {round}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        r.status === "scored" ? "bg-good/15 text-good" : locked ? "bg-accent-2/15 text-accent-2" : "bg-sky-500/15 text-sky-300"
                      }`}
                    >
                      {r.status === "scored" ? "obračunato" : locked ? "rok prošao – unesi rezultate" : "otvoreno"}
                    </span>
                    <span className="text-muted">rok {formatDate(r.deadline)}</span>
                    <Link href={`/liga/${id}/upravljanje/kola/${r.id}`} className="ml-auto font-display font-bold uppercase text-accent">
                      Rezultati →
                    </Link>
                  </div>
                  <form key={formKey(r, terms)} action={updateRound} className="flex flex-wrap gap-2">
                    <input type="hidden" name="league_id" value={id} />
                    <input type="hidden" name="id" value={r.id} />
                    <input name="name" defaultValue={r.name} required className={`${inputCls} min-w-48 flex-1`} />
                    <TermSelect terms={terms ?? []} value={r.term_id} />
                    <DateTimeInput name="deadline" defaultIso={r.deadline} className={`${inputCls} w-52`} />
                    <button className={btnGhostCls}>Sačuvaj</button>
                    {r.status === "upcoming" && (
                      <button formAction={deleteRound} className={`${btnGhostCls} text-bad`}>Obriši</button>
                    )}
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card title={`Periodi (${labels.period.toLowerCase()})`}>
        <p className="mb-3 text-xs text-muted">{labels.coach} se može promeniti samo u prvom kolu svakog perioda.</p>
        <ul className="mb-3 space-y-2">
          {(terms ?? []).map((t) => (
            <li key={t.id}>
              <form key={formKey(t)} action={updateTerm} className="flex gap-2">
                <input type="hidden" name="league_id" value={id} />
                <input type="hidden" name="id" value={t.id} />
                <input name="name" defaultValue={t.name} required className={inputCls} />
                <button className={btnGhostCls}>Sačuvaj</button>
              </form>
            </li>
          ))}
        </ul>
        <form action={createTerm} className="flex gap-2">
          <input type="hidden" name="league_id" value={id} />
          <input name="name" required placeholder={`npr. 2. ${labels.period.toLowerCase()}`} className={inputCls} />
          <button className={btnCls}>Dodaj</button>
        </form>
      </Card>
    </div>
  );
}

export default function Page(props: PageProps<"/liga/[id]/upravljanje/kola">) {
  return (
    <Suspense fallback={<Loading />}>
      <RoundsAdmin {...props} />
    </Suspense>
  );
}
