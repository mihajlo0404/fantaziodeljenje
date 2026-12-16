"use client";

import { useState, useSyncExternalStore } from "react";
import { TIERS, diveFor, match, type Answer, type Dive, type Points, type Question } from "@/lib/mg-bre";
import { btnCls, inputCls } from "@/components/ui";

const MAX_TRIES = 3;

type QState = { tries: string[]; hit: Answer | null };
type Saved = Record<string, QState>;

const belgradeDate = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Belgrade" }).format(new Date());
const noop = () => () => {};

const TIER_CLS: Record<Points, string> = {
  10: "border-line bg-surface-2 text-foreground",
  30: "border-good/50 bg-good/15 text-good",
  60: "border-accent/60 bg-accent/15 text-accent",
  85: "border-yellow-400/60 bg-yellow-400/15 text-yellow-300",
};

function Tier({ points }: { points: Points }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-display text-sm font-bold uppercase tracking-wide ${TIER_CLS[points]}`}>
      +{points} · {TIERS[points]}
    </span>
  );
}

export function MgBre() {
  // datum se zna tek u pregledaču (server ne zna tvoj dan), pa se igra crta tek tada
  const today = useSyncExternalStore(noop, belgradeDate, () => null);
  if (!today) return null;
  const dive = diveFor(today);
  if (!dive) return <p className="text-muted">Još nema pitanja. Navrati sutra.</p>;
  return <Game key={dive.date} dive={dive} today={today} />;
}

function Game({ dive, today }: { dive: Dive; today: string }) {
  const storeKey = `mgbre:${dive.date}`;
  const [saved, setSaved] = useState<Saved>(() => {
    try {
      return JSON.parse(localStorage.getItem(storeKey) ?? "{}") as Saved;
    } catch {
      return {};
    }
  });

  const update = (id: string, s: QState) => {
    const next = { ...saved, [id]: s };
    setSaved(next);
    localStorage.setItem(storeKey, JSON.stringify(next));
  };

  const total = dive.questions.reduce((sum, q) => sum + (saved[q.id]?.hit?.points ?? 0), 0);
  const max = dive.questions.reduce((sum, q) => sum + Math.max(...q.answers.map((a) => a.points)), 0);
  const done = dive.questions.filter((q) => isDone(saved[q.id])).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-line bg-surface/90 p-4 shadow-lg shadow-black/20">
        <div>
          <div className="font-display text-[11px] font-semibold uppercase tracking-[0.15em] text-muted">
            {dive.date === today ? "Današnja pitanja" : `Pitanja od ${dive.date.split("-").reverse().join(".")}.`} · {done}/{dive.questions.length}
          </div>
          <div className="font-display text-4xl font-extrabold leading-none">
            {total} <span className="text-lg text-muted">/ {max}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {([10, 30, 60, 85] as Points[]).map((p) => (
            <Tier key={p} points={p} />
          ))}
        </div>
      </div>

      <ol className="space-y-3">
        {dive.questions.map((q, i) => (
          <QuestionCard key={q.id} n={i + 1} q={q} state={saved[q.id] ?? { tries: [], hit: null }} onChange={(s) => update(q.id, s)} />
        ))}
      </ol>

      <p className="text-xs text-muted">
        Ređi odgovor nosi više poena. Imaš {MAX_TRIES} pokušaja po pitanju; odgovori se čuvaju na ovom uređaju.
      </p>
    </div>
  );
}

const isDone = (s?: QState) => Boolean(s && (s.hit || s.tries.length >= MAX_TRIES));

function QuestionCard({ n, q, state, onChange }: { n: number; q: Question; state: QState; onChange: (s: QState) => void }) {
  const [text, setText] = useState("");
  const done = isDone(state);
  const missed = state.hit ? state.tries.slice(0, -1) : state.tries;

  const submit = () => {
    const value = text.trim();
    if (!value || done) return;
    onChange({ tries: [...state.tries, value], hit: match(q, value) });
    setText("");
  };

  return (
    <li className="rounded-2xl border border-line bg-surface/90 p-4 shadow-lg shadow-black/20">
      <div className="flex items-start gap-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-2 font-display text-lg font-bold text-muted">{n}</span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl font-bold leading-tight">{q.text}</h2>
          {q.hint && <p className="text-sm text-muted">{q.hint}</p>}
        </div>
      </div>

      <div className="mt-3 pl-11">
        {state.hit ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{state.hit.label}</span>
            <Tier points={state.hit.points} />
          </div>
        ) : done ? (
          <p className="text-sm text-bad">Nema poena za ovo pitanje.</p>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
            className="flex gap-2"
          >
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              className={inputCls}
              placeholder="Tvoj odgovor"
              autoComplete="off"
              enterKeyHint="send"
            />
            <button className={`${btnCls} shrink-0 px-4`} disabled={!text.trim()}>
              Pošalji
            </button>
          </form>
        )}

        {missed.length > 0 && (
          <p className="mt-2 text-sm text-muted">
            Nije na listi: {missed.map((t) => `„${t}"`).join(", ")}
            {!done && ` · još ${MAX_TRIES - state.tries.length}`}
          </p>
        )}

        {done && <Reveal q={q} />}
      </div>
    </li>
  );
}

/** Posle pitanja: po nekoliko priznatih odgovora iz svakog nivoa. */
function Reveal({ q }: { q: Question }) {
  return (
    <details className="mt-2 text-sm">
      <summary className="cursor-pointer text-muted hover:text-foreground">Ostali priznati odgovori ({q.answers.length})</summary>
      <ul className="mt-2 space-y-1">
        {([10, 30, 60, 85] as Points[]).map((p) => {
          const list = q.answers.filter((a) => a.points === p);
          if (!list.length) return null;
          return (
            <li key={p} className="flex gap-2">
              <span className="w-10 shrink-0 font-display font-bold text-muted">+{p}</span>
              <span>{list.map((a) => a.label).join(", ")}</span>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
