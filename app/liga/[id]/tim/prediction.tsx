"use client";

import { useState, useTransition } from "react";
import { savePrediction } from "./actions";

/** Prognoza proseka za tekuće kolo: pogodiš ili potceniš → toliko poena, preceniš → 0. */
export function PredictionCard({
  leagueId,
  roundId,
  initial,
  min,
  max,
  multiplier,
  resultLabel,
}: {
  leagueId: string;
  roundId: number | null;
  initial: number | null;
  min: number;
  max: number;
  multiplier: number;
  resultLabel: string;
}) {
  const [value, setValue] = useState(initial == null ? "" : String(initial));
  const [saved, setSaved] = useState<number | null>(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const num = value.trim() === "" ? null : Number(value.replace(",", "."));
  const invalid = num != null && (Number.isNaN(num) || num < min || num > max);
  const dirty = num !== saved;

  function save() {
    if (roundId == null || invalid) return;
    setMsg(null);
    startTransition(async () => {
      const res = await savePrediction({ leagueId, roundId, value: num });
      if (res.ok) setSaved(num);
      setMsg(res.ok ? { ok: true, text: num == null ? "Prognoza obrisana." : "Prognoza sačuvana!" } : { ok: false, text: res.error });
    });
  }

  return (
    <div className="hero-glow stripe-bg relative overflow-hidden rounded-2xl border border-accent/40 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-[200px] flex-1">
          <p className="font-display text-xs font-semibold uppercase tracking-[0.25em] text-accent">Prognoza proseka</p>
          <p className="mt-1 text-sm text-foreground/85">
            Koliki će biti prosek ({resultLabel.toLowerCase()})? Ako je prosek <b>veći ili jednak</b> tvojoj prognozi, dobijaš{" "}
            {multiplier === 1 ? "toliko poena" : `prognoza × ${multiplier} poena`}. Ako preceniš – <b className="text-bad">0</b>.
          </p>
        </div>
        {roundId == null ? (
          <p className="text-sm text-muted">Nema otvorenog kola.</p>
        ) : (
          <div className="flex items-center gap-2">
            <input
              inputMode="decimal"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && save()}
              placeholder={`${min}–${max}`}
              aria-label="Prognoza proseka"
              className={`w-28 rounded-xl border bg-background/80 px-3 py-2 text-center font-display text-2xl font-bold outline-none focus:border-accent ${
                invalid ? "border-bad" : "border-line"
              }`}
            />
            <button
              onClick={save}
              disabled={pending || invalid || !dirty}
              className="rounded-xl bg-accent px-4 py-3 font-display text-sm font-bold uppercase tracking-wider text-white shadow-lg shadow-accent/30 hover:brightness-110 disabled:opacity-40"
            >
              {pending ? "…" : "Sačuvaj"}
            </button>
          </div>
        )}
      </div>
      {(msg || invalid) && (
        <p className={`mt-2 text-sm ${invalid || !msg?.ok ? "text-bad" : "text-good"}`}>
          {invalid ? `Unesi broj između ${min} i ${max}.` : msg?.text}
        </p>
      )}
      {!msg && !invalid && saved != null && !dirty && roundId != null && (
        <p className="mt-2 text-xs text-muted">Tvoja prognoza za ovo kolo: <b className="text-accent-2">{saved}</b> – možeš je menjati do roka.</p>
      )}
    </div>
  );
}
