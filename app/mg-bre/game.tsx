"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { TIERS, diveFor, match, type Answer, type Dive, type Points, type Question } from "@/lib/mg-bre";
import { btnCls, inputCls } from "@/components/ui";

const MAX_TRIES = 3;
const LIMIT_MS = 25_000;

type QState = {
  tries: string[];
  hit: Answer | null;
  /** kad je pitanje otvoreno (ms); vreme teče i ako osvežiš stranicu */
  startedAt?: number;
  timedOut?: boolean;
};
type Saved = Record<string, QState>;

const EMPTY: QState = { tries: [], hit: null };
const belgradeDate = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Belgrade" }).format(new Date());
const noop = () => () => {};
const isDone = (s?: QState) => Boolean(s && (s.hit || s.timedOut || s.tries.length >= MAX_TRIES));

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

function load(key: string): Saved {
  let saved: Saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(key) ?? "{}") as Saved;
  } catch {}
  // pitanje kome je vreme isteklo dok stranica nije bila otvorena
  const now = Date.now();
  for (const s of Object.values(saved)) {
    if (!isDone(s) && s.startedAt && now - s.startedAt >= LIMIT_MS) s.timedOut = true;
  }
  return saved;
}

function Game({ dive, today }: { dive: Dive; today: string }) {
  const storeKey = `mgbre:${dive.date}`;
  const [saved, setSaved] = useState<Saved>(() => load(storeKey));

  const update = (id: string, s: QState) => {
    setSaved((prev) => {
      const next = { ...prev, [id]: s };
      localStorage.setItem(storeKey, JSON.stringify(next));
      return next;
    });
  };

  const qs = dive.questions;
  const total = qs.reduce((sum, q) => sum + (saved[q.id]?.hit?.points ?? 0), 0);
  const max = qs.reduce((sum, q) => sum + Math.max(...q.answers.map((a) => a.points)), 0);
  const idx = qs.findIndex((q) => !isDone(saved[q.id]));
  const current = idx >= 0 ? qs[idx] : null;
  const finished = qs.filter((q) => isDone(saved[q.id]));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-line bg-surface/90 p-4 shadow-lg shadow-black/20">
        <div>
          <div className="font-display text-[11px] font-semibold uppercase tracking-[0.15em] text-muted">
            {dive.date === today ? "Današnja pitanja" : `Pitanja od ${dive.date.split("-").reverse().join(".")}.`} ·{" "}
            {finished.length}/{qs.length}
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

      {current ? (
        <Active
          key={current.id}
          n={idx + 1}
          count={qs.length}
          q={current}
          state={saved[current.id] ?? EMPTY}
          onChange={(s) => update(current.id, s)}
        />
      ) : (
        <div className="rounded-2xl border border-accent/50 bg-accent/10 p-4">
          <p className="font-display text-xl font-bold uppercase">Gotovo za danas: {total} poena. Nova pitanja sutra.</p>
          <p className="text-sm text-muted">Ispod su svi priznati odgovori za svako pitanje; tvoj je označen.</p>
        </div>
      )}

      {finished.length > 0 && (
        <ol className="space-y-2">
          {qs.map((q, i) =>
            isDone(saved[q.id]) ? <Result key={q.id} n={i + 1} q={q} state={saved[q.id]} all={!current} /> : null,
          )}
        </ol>
      )}

      <p className="text-xs text-muted">
        Pitanja idu jedno za drugim. Za svako imaš {LIMIT_MS / 1000} sekundi i {MAX_TRIES} pokušaja. Ređi odgovor nosi više
        poena. Odgovori se čuvaju na ovom uređaju.
      </p>
    </div>
  );
}

/** Pitanje koje je na redu: prvo dugme za početak, pa 25 s za odgovor. */
function Active({
  n,
  count,
  q,
  state,
  onChange,
}: {
  n: number;
  count: number;
  q: Question;
  state: QState;
  onChange: (s: QState) => void;
}) {
  const [text, setText] = useState("");
  const [left, setLeft] = useState(LIMIT_MS);
  const started = state.startedAt != null;

  useEffect(() => {
    if (state.startedAt == null) return;
    const startedAt = state.startedAt;
    const tick = () => {
      const rest = LIMIT_MS - (Date.now() - startedAt);
      setLeft(Math.max(0, rest));
      if (rest <= 0) onChange({ ...state, timedOut: true });
    };
    tick();
    const t = setInterval(tick, 200);
    return () => clearInterval(t);
    // onChange se pravi u svakom renderu; tajmer zavisi samo od stanja pitanja
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  if (!started) {
    return (
      <div className="rounded-2xl border border-line bg-surface/90 p-5 text-center shadow-lg shadow-black/20">
        <div className="font-display text-sm font-semibold uppercase tracking-[0.15em] text-muted">
          Pitanje {n} od {count}
        </div>
        <p className="mt-1 text-sm text-muted">Kad klikneš, imaš {LIMIT_MS / 1000} sekundi.</p>
        <button className={`${btnCls} mt-3`} onClick={() => onChange({ ...state, startedAt: Date.now() })} autoFocus>
          {n === 1 ? "Počni" : "Sledeće pitanje"}
        </button>
      </div>
    );
  }

  const secs = Math.ceil(left / 1000);
  const submit = () => {
    const value = text.trim();
    if (!value || left <= 0) return;
    onChange({ ...state, tries: [...state.tries, value], hit: match(q, value) });
    setText("");
  };

  return (
    <div className="rounded-2xl border border-accent/60 bg-surface/90 p-4 shadow-lg shadow-black/20">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="font-display text-[11px] font-semibold uppercase tracking-[0.15em] text-muted">
            Pitanje {n} od {count}
          </div>
          <h2 className="font-display text-2xl font-bold leading-tight">{q.text}</h2>
          {q.hint && <p className="text-sm text-muted">{q.hint}</p>}
        </div>
        <div
          className={`grid h-14 w-14 shrink-0 place-items-center rounded-full border-2 font-display text-2xl font-extrabold ${
            secs <= 5 ? "border-bad text-bad" : "border-line text-foreground"
          }`}
          aria-label={`Još ${secs} sekundi`}
        >
          {secs}
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="mt-3 flex gap-2"
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          className={inputCls}
          placeholder="Tvoj odgovor"
          autoComplete="off"
          autoFocus
          enterKeyHint="send"
        />
        <button className={`${btnCls} shrink-0 px-4`} disabled={!text.trim()}>
          Pošalji
        </button>
      </form>

      {state.tries.length > 0 && (
        <p className="mt-2 text-sm text-muted">
          Nije na listi: {state.tries.map((t) => `„${t}"`).join(", ")} · još {MAX_TRIES - state.tries.length}
        </p>
      )}
    </div>
  );
}

/** Završeno pitanje: odgovor, poeni i priznati odgovori (posle cele igre odmah otvoreni). */
function Result({ n, q, state, all }: { n: number; q: Question; state: QState; all: boolean }) {
  const missed = state.hit ? state.tries.slice(0, -1) : state.tries;
  return (
    <li className="rounded-2xl border border-line bg-surface/90 p-4">
      <div className="flex items-start gap-3">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-surface-2 font-display font-bold text-muted">{n}</span>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-lg font-bold leading-tight">{q.text}</h3>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {state.hit ? (
              <>
                <span className="font-semibold">{state.hit.label}</span>
                <Tier points={state.hit.points} />
              </>
            ) : (
              <span className="text-sm text-bad">{state.timedOut ? "Isteklo vreme" : "Nema pogotka"} · 0 poena</span>
            )}
          </div>
          {missed.length > 0 && (
            <p className="mt-1 text-sm text-muted">Nije na listi: {missed.map((t) => `„${t}"`).join(", ")}</p>
          )}
          {all ? (
            <div className="mt-3 border-t border-line pt-3">
              <div className="mb-1 font-display text-[11px] font-semibold uppercase tracking-[0.15em] text-muted">
                Svi priznati odgovori ({q.answers.length})
              </div>
              <AnswerList q={q} hit={state.hit} />
            </div>
          ) : (
            <details className="mt-2 text-sm">
              <summary className="cursor-pointer text-muted hover:text-foreground">
                Svi priznati odgovori ({q.answers.length})
              </summary>
              <div className="mt-2">
                <AnswerList q={q} hit={state.hit} />
              </div>
            </details>
          )}
        </div>
      </div>
    </li>
  );
}

/** Svi priznati odgovori, po nivoima; tvoj je označen. */
function AnswerList({ q, hit }: { q: Question; hit: Answer | null }) {
  return (
    <ul className="space-y-1.5 text-sm">
      {([10, 30, 60, 85] as Points[]).map((p) => {
        const list = q.answers.filter((a) => a.points === p);
        if (!list.length) return null;
        return (
          <li key={p} className="flex gap-2">
            <span className="w-10 shrink-0 font-display font-bold text-muted">+{p}</span>
            <span className="min-w-0">
              {list.map((a, i) => (
                <span key={a.label}>
                  {i > 0 && ", "}
                  {hit?.label === a.label ? (
                    <mark className="rounded bg-accent/25 px-1 font-semibold text-foreground">{a.label}</mark>
                  ) : (
                    a.label
                  )}
                </span>
              ))}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
