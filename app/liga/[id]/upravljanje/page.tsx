import { Suspense } from "react";
import { Card, Flash, Loading, btnCls, btnGhostCls, inputCls } from "@/components/ui";
import { RulesExplainer } from "@/components/rules-explainer";
import { formKey, leagueRules, requireLeagueAdmin } from "@/lib/data";
import { applyThemeDefaults, autoSetupRules, deleteLeague, updateLeague } from "./actions";

type Field = { key: string; label: string; hint?: string; step: string };

async function Settings({ params, searchParams }: PageProps<"/liga/[id]/upravljanje">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { league, labels, role, theme } = await requireLeagueAdmin(id);
  const l = league as unknown as Record<string, number | string | boolean>;

  const team: Field[] = [
    { key: "starters_count", label: `Broj: ${labels.starters.toLowerCase()}`, step: "1" },
    { key: "bench_count", label: `Broj: ${labels.bench.toLowerCase()}`, step: "1" },
    { key: "budget", label: "Početni krediti", hint: "promena dodaje/oduzima razliku slobodnim kreditima svih timova", step: "0.01" },
    { key: "transfers_per_round", label: "Izmena po kolu", hint: `${labels.coach.toLowerCase()} se ne računa`, step: "1" },
  ];
  const scoring: Field[] = [
    { key: "points_min", label: "Najmanje poena", hint: labels.result, step: "0.1" },
    { key: "points_max", label: "Najviše poena", step: "0.1" },
    { key: "captain_multiplier", label: "Kapiten ×", hint: "2 = duplo", step: "0.01" },
    { key: "bench_multiplier", label: `${labels.bench} ×`, hint: "0.5 = pola poena, 0 = ništa", step: "0.01" },
  ];
  const rules = leagueRules(league);
  const fpFields: Field[] = [
    { key: "fp_min", label: "FP za najgori rezultat", hint: "Evroliga: oko −5 (može u minus)", step: "0.1" },
    { key: "fp_max", label: "FP za najbolji rezultat", hint: "Evroliga: oko 30", step: "0.1" },
    { key: "cheap_result", label: "Najjeftiniji obično imaju", hint: "taj rezultat drži najnižu cenu", step: "0.1" },
    { key: "top_result", label: "Najbolji obično imaju", hint: "taj rezultat drži najvišu cenu", step: "0.1" },
    { key: "cheap_price", label: "Najniža cena (krediti)", hint: "npr. 4", step: "0.1" },
    { key: "top_price", label: "Najviša početna cena", hint: "npr. 17", step: "0.1" },
  ];
  const prices: Field[] = [
    { key: "price_offset", label: `${labels.player}: pomeraj`, hint: "Evroliga: 0", step: "0.01" },
    { key: "price_k", label: `${labels.player}: k`, hint: "cenu drži k × cena FP (Evroliga 1.1)", step: "0.001" },
    { key: "price_divisor", label: `${labels.player}: delilac`, hint: "veći = sporije menjanje (Evroliga 25)", step: "0.01" },
    { key: "absent_price_change", label: `Cena kad je „${labels.absent.toLowerCase()}“`, hint: "npr. -0.1", step: "0.01" },
    { key: "coach_price_offset", label: `${labels.coach}: pomeraj`, step: "0.01" },
    { key: "coach_price_k", label: `${labels.coach}: k`, step: "0.001" },
    { key: "coach_price_divisor", label: `${labels.coach}: delilac`, step: "0.01" },
    { key: "price_min", label: "Minimalna cena", step: "0.01" },
  ];


  const fields = (fs: Field[]) => (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {fs.map((f) => (
        <label key={f.key} className="block text-sm">
          <span className="font-medium">{f.label}</span>
          <input name={f.key} type="number" step={f.step} defaultValue={Number(l[f.key])} required className={`${inputCls} mt-1`} />
          {f.hint && <span className="mt-1 block text-xs text-muted">{f.hint}</span>}
        </label>
      ))}
    </div>
  );

  return (
    <div className="space-y-5">
      <Flash error={sp.greska} ok={sp.ok} />
      <form key={formKey(league)} action={updateLeague} className="space-y-5">
        <input type="hidden" name="league_id" value={id} />

        <Card title="Liga">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="font-medium">Naziv</span>
              <input name="name" defaultValue={league.name} required minLength={2} maxLength={60} className={`${inputCls} mt-1`} />
            </label>
            <label className="block text-sm">
              <span className="font-medium">Opis</span>
              <input name="description" defaultValue={league.description} maxLength={140} className={`${inputCls} mt-1`} />
            </label>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Toggle name="is_public" checked={league.is_public} title="Javna liga" hint="Vidljiva svima, ulazak bez koda." />
            <Toggle name="reveal_lineups" checked={league.reveal_lineups} title="Prikaži tuđe timove posle roka" hint="Članovi vide sastave drugih timova kad kolo počne." />
          </div>
        </Card>

        <Card title="Tim">
          {fields(team)}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Toggle name="coach_enabled" checked={league.coach_enabled} title={`Tim ima: ${labels.coach.toLowerCase()}`} hint={`Mesto: ${labels.coachSpot.toLowerCase()}`} />
            <label className="block text-sm">
              <span className="font-medium">Kako {labels.coach.toLowerCase()} dobija poene</span>
              <select name="coach_points_mode" defaultValue={league.coach_points_mode} className={`${inputCls} mt-1`}>
                <option value="average">Prosek svih koji su učestvovali</option>
                <option value="manual">Svoj rezultat (unosiš ga kao i ostalima)</option>
              </select>
            </label>
          </div>
        </Card>

        <Card title="Bodovanje">
          {fields(scoring)}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Toggle
              name="prediction_enabled"
              checked={league.prediction_enabled}
              title="Prognoza proseka"
              hint="Pred svako kolo tim proceni prosek. Poeni = 25 − (prosek − procena), može i u minus; ako preceni – 0."
            />
            <div className="grid gap-3">
              <label className="block text-sm">
                <span className="font-medium">Katedra: najviše</span>
                <input name="prediction_max" type="number" step="0.1" min="0" defaultValue={rules.prediction_max} required className={`${inputCls} mt-1`} />
                <span className="mt-1 block text-xs text-muted">poena za tačnu procenu; poeni = ovo − (prosek − procena)</span>
              </label>
            </div>
          </div>
        </Card>
        <Card title="Fantazi poeni i cene">
          <p className="mb-3 text-sm text-muted">
            Rezultat se pretvara u fantazi poene (FP) izlomljenom linijom: najgori rezultat → „FP za najgori“, rezultat najjeftinijih →
            k × najniža cena, rezultat najboljih → k × najviša cena, najbolji rezultat → „FP za najbolji“. Između tačaka ravno.
            Posle kola cena se menja za (FP − pomeraj − k × cena) ÷ delilac, zaokruženo na 0.1.
          </p>
          {fields(fpFields)}
          <div className="mt-4">{fields(prices)}</div>
        </Card>

        <button className={`${btnCls} w-full sm:w-auto`} data-tip="Čuva sva polja iznad">Sačuvaj pravila</button>
      </form>

      <Card title="Kako se boduje – primeri">
        <RulesExplainer rules={rules} showPrediction={league.prediction_enabled} />
      </Card>

      <Card title="Neka sajt sam podesi">
        <form key={formKey(rules)} action={autoSetupRules} className="space-y-3">
          <input type="hidden" name="league_id" value={id} />
          <p className="text-sm text-muted">
            Upiši raspon rezultata, koliko obično imaju najslabiji (njihova cena je 4) i koliko najbolji (cena 17) – sajt računa
            fantazi poene (−5 do 30), cene po Evroliga formuli (1.1 × cena, delilac 25) i katedru (25).
          </p>
          <div className="grid gap-3 sm:grid-cols-5">
            <label className="block text-sm">
              <span className="font-medium">Najmanje</span>
              <input name="points_min" type="number" step="0.1" defaultValue={rules.points_min} required className={`${inputCls} mt-1`} />
            </label>
            <label className="block text-sm">
              <span className="font-medium">Najviše</span>
              <input name="points_max" type="number" step="0.1" defaultValue={rules.points_max} required className={`${inputCls} mt-1`} />
            </label>
            <label className="block text-sm">
              <span className="font-medium">Najjeftiniji (4)</span>
              <input name="cheap_result" type="number" step="0.1" defaultValue={rules.cheap_result} required className={`${inputCls} mt-1`} />
            </label>
            <label className="block text-sm">
              <span className="font-medium">Najbolji (17)</span>
              <input name="top_result" type="number" step="0.1" defaultValue={rules.top_result} required className={`${inputCls} mt-1`} />
            </label>
            <div className="flex items-end">
              <button className={`${btnCls} w-full`} data-tip="Prepisuje FP, cene i katedru">Podesi automatski</button>
            </div>
          </div>
        </form>
      </Card>

      <Card title="Brzo podešavanje">
        <form action={applyThemeDefaults} className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="league_id" value={id} />
          <input type="hidden" name="theme" value={theme.id} />
          <p className="flex-1 text-sm text-muted">Vrati sva pravila na preporučena za temu „{theme.name}“ {theme.icon}.</p>
          <button className={btnGhostCls}>Vrati preporučeno</button>
        </form>
      </Card>

      {role === "owner" && (
        <Card title="Opasna zona" className="border-bad/40">
          <form action={deleteLeague} className="flex flex-wrap items-center gap-3">
            <input type="hidden" name="league_id" value={id} />
            <p className="w-full text-sm text-muted">Brisanje lige trajno briše sve igrače, kola, timove i poene.</p>
            <input name="confirm" placeholder="Upiši OBRIŠI" className={`${inputCls} max-w-48`} />
            <button className={`${btnGhostCls} border-bad/60 text-bad`}>Obriši ligu</button>
          </form>
        </Card>
      )}
    </div>
  );
}

function Toggle({ name, checked, title, hint }: { name: string; checked: boolean; title: string; hint: string }) {
  return (
    <label className="flex items-start gap-3 rounded-xl border border-line bg-background/40 p-3 text-sm">
      <input type="checkbox" name={name} defaultChecked={checked} className="mt-1 h-4 w-4 accent-[#ff6b00]" />
      <span>
        <span className="font-medium">{title}</span>
        <span className="block text-xs text-muted">{hint}</span>
      </span>
    </label>
  );
}

export default function Page(props: PageProps<"/liga/[id]/upravljanje">) {
  return (
    <Suspense fallback={<Loading />}>
      <Settings {...props} />
    </Suspense>
  );
}
