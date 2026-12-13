"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { RulesExplainer } from "@/components/rules-explainer";
import { autoRules, defaultCheap, defaultTop, identityRules, isIdentity } from "@/lib/scoring";
import { SCENE_NAMES, THEMES, type Theme } from "@/lib/themes";
import { createLeague } from "../actions";

const ACCENTS = ["#ff6b00", "#ffae1a", "#e11d48", "#7c3aed", "#2563eb", "#0d9488", "#16a34a"];

const input =
  "w-full rounded-lg border border-line bg-background/70 px-3 py-2.5 text-sm outline-none placeholder:text-muted/70 focus:border-accent focus:ring-2 focus:ring-accent/30";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button
      disabled={pending}
      className="w-full rounded-xl bg-accent px-6 py-3.5 font-display text-xl font-extrabold uppercase tracking-wider text-white shadow-xl shadow-accent/30 hover:brightness-110 disabled:opacity-50"
    >
      {pending ? "Pravim ligu…" : "Napravi ligu →"}
    </button>
  );
}

export function CreateLeagueForm() {
  const [themeId, setThemeId] = useState(THEMES[0].id);
  const [accent, setAccent] = useState(ACCENTS[0]);
  const theme = THEMES.find((t) => t.id === themeId)!;
  const d = theme.defaults;

  return (
    <form action={createLeague} className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <input type="hidden" name="theme" value={themeId} />
      <input type="hidden" name="accent" value={accent} />

      <section>
        <h2 className="mb-3 font-display text-xl font-bold uppercase tracking-wide">1. Aktivnost</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {THEMES.map((t) => {
            const active = t.id === themeId;
            return (
              <button
                type="button"
                key={t.id}
                onClick={() => setThemeId(t.id)}
                className={`relative rounded-2xl border p-4 text-left transition ${
                  active
                    ? "border-accent bg-accent/10 shadow-lg shadow-accent/15"
                    : "border-line bg-surface/80 hover:border-accent/50"
                }`}
              >
                <span className="text-3xl" aria-hidden>{t.icon}</span>
                <div className="mt-2 font-display text-lg font-extrabold uppercase leading-tight">{t.name}</div>
                <div className="mt-0.5 text-xs text-muted">{t.tagline}</div>
                {active && (
                  <span className="absolute right-3 top-3 grid h-6 w-6 place-items-center rounded-full bg-accent text-xs font-bold text-white">✓</span>
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-4 rounded-2xl border border-line bg-surface/70 p-4 text-sm">
          <p className="font-display text-xs font-bold uppercase tracking-[0.2em] text-accent">Kako izgleda „{theme.name}“</p>
          <div className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
            <p><span className="text-muted">Scena:</span> {SCENE_NAMES[theme.scene]}</p>
            <p><span className="text-muted">Igrači:</span> {theme.labels.players}</p>
            <p>
              <span className="text-muted">{d.coach_enabled ? "Trener:" : `${theme.labels.coachSpot}:`}</span>{" "}
              {d.coach_enabled ? `${theme.labels.coach} (${theme.labels.coachSpot.toLowerCase()})` : "procena proseka"}
            </p>
            <p><span className="text-muted">Tim:</span> {d.starters_count} – {theme.labels.starters.toLowerCase()}, {d.bench_count} – {theme.labels.bench.toLowerCase()}</p>
            <p><span className="text-muted">Boduje se:</span> {theme.labels.result}</p>
            <p><span className="text-muted">Budžet:</span> {d.budget} kredita</p>
          </div>
          <p className="mt-2 text-xs text-muted">Nazive, scenu i sva pravila menjaš kasnije u „Upravljanje“.</p>
        </div>

        <ScoringSetup key={theme.id} theme={theme} />
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold uppercase tracking-wide">2. Liga</h2>
        <div className="space-y-3 rounded-2xl border border-line bg-surface/90 p-4">
          <label className="block text-sm">
            <span className="font-medium">Naziv lige</span>
            <input name="name" required minLength={2} maxLength={60} placeholder={`npr. ${theme.name} – naša ekipa`} className={`${input} mt-1`} />
          </label>
          <label className="block text-sm">
            <span className="font-medium">Opis (opciono)</span>
            <input name="description" maxLength={140} placeholder="Ko igra, šta se boduje…" className={`${input} mt-1`} />
          </label>
          <label className="block text-sm">
            <span className="font-medium">Naziv tvog tima</span>
            <input name="team_name" maxLength={40} placeholder="npr. Zadnja klupa FC" className={`${input} mt-1`} />
          </label>
          <div className="text-sm">
            <span className="font-medium">Boja lige</span>
            <div className="mt-1.5 flex gap-2">
              {ACCENTS.map((c) => (
                <button
                  type="button"
                  key={c}
                  onClick={() => setAccent(c)}
                  className={`h-8 w-8 rounded-full ring-offset-2 ring-offset-surface ${accent === c ? "ring-2 ring-white" : ""}`}
                  style={{ background: c }}
                  aria-label={`Boja ${c}`}
                />
              ))}
            </div>
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="sample" defaultChecked className="mt-1 accent-[#ff6b00]" />
            <span>
              Dodaj primer igrača i prvo kolo
              <span className="block text-xs text-muted">Da odmah vidiš kako radi – kasnije ih menjaš ili brišeš.</span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="is_public" className="mt-1 accent-[#ff6b00]" />
            <span>
              Javna liga
              <span className="block text-xs text-muted">Svi je vide i mogu da uđu bez koda.</span>
            </span>
          </label>
        </div>
        <Submit />
      </section>
    </form>
  );
}

/** Raspon rezultata → sajt sam smišlja fantazi poene, cene i katedru (uživo objašnjenje). */
function ScoringSetup({ theme }: { theme: Theme }) {
  const d = theme.defaults;
  const identity = isIdentity(d);
  const [min, setMin] = useState(String(d.points_min));
  const [max, setMax] = useState(String(d.points_max));
  const [cheap, setCheap] = useState(String(defaultCheap(d.points_min, d.points_max)));
  const [top, setTop] = useState(String(defaultTop(d.points_min, d.points_max)));
  const n = (v: string) => Number(v.replace(",", "."));
  const [lo, hi, ch, tp] = [n(min), n(max), n(cheap), n(top)];
  const ok = [lo, hi, ch, tp].every(Number.isFinite) && hi > lo && (identity || (lo < ch && ch < tp && tp < hi));
  const rules = ok ? (identity ? identityRules(lo, hi) : autoRules(lo, hi, ch, tp)) : null;

  return (
    <div className="mt-4 rounded-2xl border border-line bg-surface/70 p-4">
      <p className="font-display text-xs font-bold uppercase tracking-[0.2em] text-accent">Bodovanje – sajt sam računa pravila</p>
      <p className="mt-1 text-sm text-muted">
        Upiši u kom rasponu će biti rezultati koje unosiš ({theme.labels.result.toLowerCase()}), koliko obično imaju najslabiji
        i koliko najbolji. Sajt to pretvara u fantazi poene od −5 do 30 i cene od 4 do 17 kredita, kao u Evroliga Fantazi –
        tako da se krediti najviše razlikuju baš tamo gde su rezultati najčešći.
      </p>
      <input type="hidden" name="points_min" value={min} />
      <input type="hidden" name="points_max" value={max} />
      <input type="hidden" name="cheap_result" value={cheap} />
      <input type="hidden" name="top_result" value={top} />
      <div className={`mt-3 grid gap-3 ${identity ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-4"}`}>
        <label className="block text-sm">
          <span className="font-medium">Najmanje</span>
          <input value={min} onChange={(e) => setMin(e.target.value)} inputMode="decimal" className={`${input} mt-1`} />
        </label>
        <label className="block text-sm">
          <span className="font-medium">Najviše</span>
          <input value={max} onChange={(e) => setMax(e.target.value)} inputMode="decimal" className={`${input} mt-1`} />
        </label>
        {!identity && (
          <>
            <label className="block text-sm" title="Koliko u proseku imaju najslabiji – oni koštaju 4 kredita">
              <span className="font-medium">Najslabiji (4 kr.)</span>
              <input value={cheap} onChange={(e) => setCheap(e.target.value)} inputMode="decimal" className={`${input} mt-1`} />
            </label>
            <label className="block text-sm" title="Koliko u proseku imaju najbolji – oni koštaju 17 kredita">
              <span className="font-medium">Najbolji (17 kr.)</span>
              <input value={top} onChange={(e) => setTop(e.target.value)} inputMode="decimal" className={`${input} mt-1`} />
            </label>
          </>
        )}
      </div>
      <div className="mt-4">
        {rules ? (
          <RulesExplainer rules={rules} showPrediction={d.prediction_enabled} />
        ) : (
          <p className="text-sm text-bad">Mora važiti: najmanje &lt; najslabiji &lt; najbolji &lt; najviše.</p>
        )}
      </div>
    </div>
  );
}
