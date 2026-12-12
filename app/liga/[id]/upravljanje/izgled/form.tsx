"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { CoachFurniture, Scene } from "@/components/scene";
import { SeatView } from "@/components/seat";
import { LABEL_FIELDS, SCENES, SCENE_NAMES, THEMES, type Labels, type SceneKind } from "@/lib/themes";
import { updateLook } from "../actions";

const ACCENTS = ["#ff6b00", "#ffae1a", "#e11d48", "#7c3aed", "#2563eb", "#0d9488", "#16a34a"];
const input =
  "w-full rounded-lg border border-line bg-background/70 px-3 py-2 text-sm outline-none placeholder:text-muted/70 focus:border-accent focus:ring-2 focus:ring-accent/30";

const DEMO = [
  { id: "d1", name: "Ana Jovanović", price: 9.5 },
  { id: "d2", name: "Luka Nikolić", price: 8.0 },
  { id: "d3", name: "Mina Ilić", price: 10.5 },
  { id: "d4", name: "Stefan Đorđević", price: 7.5 },
];

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button
      disabled={pending}
      className="rounded-xl bg-accent px-6 py-3 font-display text-lg font-extrabold uppercase tracking-wider text-white shadow-lg shadow-accent/25 hover:brightness-110 disabled:opacity-50"
    >
      {pending ? "Čuvanje…" : "Sačuvaj izgled"}
    </button>
  );
}

export function LookForm({
  leagueId,
  themeId: initialTheme,
  scene: initialScene,
  accent: initialAccent,
  labels: initialLabels,
}: {
  leagueId: string;
  themeId: string;
  scene: SceneKind;
  accent: string;
  labels: Labels;
}) {
  const [themeId, setThemeId] = useState(initialTheme);
  const [scene, setScene] = useState<SceneKind>(initialScene);
  const [accent, setAccent] = useState(initialAccent);
  const [labels, setLabels] = useState<Labels>(initialLabels);
  const theme = THEMES.find((t) => t.id === themeId) ?? THEMES[0];

  function pickTheme(id: string) {
    const t = THEMES.find((x) => x.id === id)!;
    setThemeId(id);
    setScene(t.scene);
    setLabels(t.labels);
  }

  return (
    <form action={updateLook} className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_420px]">
      <input type="hidden" name="league_id" value={leagueId} />
      <input type="hidden" name="theme" value={themeId} />
      <input type="hidden" name="scene" value={scene} />
      <input type="hidden" name="accent" value={accent} />

      <div className="space-y-5">
        <section className="rounded-2xl border border-line bg-surface/90 p-4 sm:p-5">
          <h2 className="mb-3 font-display text-xl font-bold uppercase tracking-wide">Aktivnost</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
            {THEMES.map((t) => (
              <button
                type="button"
                key={t.id}
                onClick={() => pickTheme(t.id)}
                className={`rounded-xl border px-3 py-2.5 text-left text-sm ${
                  t.id === themeId ? "border-accent bg-accent/10" : "border-line hover:border-accent/50"
                }`}
              >
                <span className="mr-1" aria-hidden>{t.icon}</span>
                <span className="font-display font-bold uppercase">{t.name}</span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">Promena aktivnosti postavlja njene nazive i scenu (pravila bodovanja ostaju ista).</p>
        </section>

        <section className="rounded-2xl border border-line bg-surface/90 p-4 sm:p-5">
          <h2 className="mb-3 font-display text-xl font-bold uppercase tracking-wide">Scena i boja</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {SCENES.map((s) => (
              <button
                type="button"
                key={s}
                onClick={() => setScene(s)}
                className={`flex items-center gap-2 rounded-xl border p-2 text-left text-sm ${
                  s === scene ? "border-accent bg-accent/10" : "border-line hover:border-accent/50"
                }`}
              >
                <span className={`scene scene-${s} h-8 w-12 shrink-0 rounded-md! border!`} />
                {SCENE_NAMES[s]}
              </button>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="mr-1 text-sm font-medium">Boja lige</span>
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
            <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} className="h-8 w-10 cursor-pointer rounded bg-transparent" aria-label="Izaberi boju" />
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-surface/90 p-4 sm:p-5">
          <h2 className="font-display text-xl font-bold uppercase tracking-wide">Tvoji nazivi</h2>
          <p className="mb-3 text-xs text-muted">Napiši kako se kod vas šta zove – ovo vide svi u ligi.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {LABEL_FIELDS.map((f) => (
              <label key={f.key} className="block text-sm">
                <span className="text-muted">{f.title}</span>
                <input
                  name={`label_${f.key}`}
                  value={labels[f.key]}
                  onChange={(e) => setLabels({ ...labels, [f.key]: e.target.value })}
                  placeholder={theme.labels[f.key]}
                  maxLength={40}
                  className={`${input} mt-1`}
                />
              </label>
            ))}
          </div>
        </section>
        <Submit />
      </div>

      <aside className="self-start lg:sticky lg:top-20">
        <p className="mb-2 font-display text-xs font-bold uppercase tracking-[0.2em] text-muted">Pregled</p>
        <Scene
          scene={scene}
          accent={accent}
          header={`1. ${labels.round.toLowerCase()} · ${labels.event}`}
          coach={
            <>
              <SeatView player={{ id: "c", name: labels.coach, price: 6 }} coach pts="prosek" />
              <CoachFurniture scene={scene} />
            </>
          }
          startersLabel={`${labels.starters} · 100%`}
          benchLabel={`${labels.bench} · 50%`}
          starters={DEMO.slice(0, 2).map((p, i) => <SeatView key={p.id} player={p} pts={80 - i * 12} captain={i === 0} />)}
          bench={DEMO.slice(2).map((p) => <SeatView key={p.id} player={p} pts={55} dim />)}
        />
      </aside>
    </form>
  );
}
