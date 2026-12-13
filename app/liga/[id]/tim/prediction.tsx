"use client";

import { useState, useTransition } from "react";
import { savePrediction } from "./actions";

export type PredictionProps = {
  leagueId: string;
  roundId: number | null;
  initial: number | null;
  min: number;
  max: number;
  maxPoints: number;
  window: number;
};

/** Papir sa procenom na katedri (izgled "dnevnika"). */
export function PredictionPaper({ children, caption }: { children: React.ReactNode; caption?: React.ReactNode }) {
  return (
    <div className="prediction-paper relative w-56 rounded-md px-4 pb-3 pt-2.5 text-[#1b2333] sm:w-64">
      <p className="text-center font-display text-[11px] font-bold uppercase tracking-[0.25em] text-[#c74400]">Procena proseka</p>
      {children}
      {caption && <p className="mt-1.5 text-center text-[11px] leading-tight text-[#1b2333]/70">{caption}</p>}
    </div>
  );
}

/** Upis procene na katedri: tačno = najviše poena, što dalje ispod to manje, preceniš → 0. */
export function KatedraPrediction({ leagueId, roundId, initial, min, max, maxPoints, window }: PredictionProps) {
  const [value, setValue] = useState(initial == null ? "" : String(initial));
  const [saved, setSaved] = useState<number | null>(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const num = value.trim() === "" ? null : Number(value.replace(",", "."));
  const invalid = num != null && (Number.isNaN(num) || num < min || num > max);
  const dirty = num !== saved;

  function save() {
    if (roundId == null || invalid || !dirty) return;
    setMsg(null);
    startTransition(async () => {
      const res = await savePrediction({ leagueId, roundId, value: num });
      if (res.ok) setSaved(num);
      setMsg(res.ok ? { ok: true, text: num == null ? "Obrisano" : "Sačuvano ✓" } : { ok: false, text: res.error });
    });
  }

  const caption = invalid ? (
    <span className="font-semibold text-[#d61f33]">Broj od {min} do {max}</span>
  ) : msg ? (
    <span className={`font-semibold ${msg.ok ? "text-[#138a4b]" : "text-[#d61f33]"}`}>{msg.text}</span>
  ) : roundId == null ? (
    "Nema otvorenog kola"
  ) : (
    <span title={`Tačno = ${maxPoints}. Ispod proseka za d: ${maxPoints} × (1 − d/${window})². Iznad proseka = 0.`}>
      Tačno = {maxPoints} · bliže = više · {window} ispod = 0 · više od proseka = 0
    </span>
  );

  return (
    <PredictionPaper caption={caption}>
      <div className="mt-1 flex items-center gap-2">
        <input
          inputMode="decimal"
          value={value}
          disabled={roundId == null}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && save()}
          placeholder="?"
          aria-label="Procena proseka"
          className={`min-w-0 flex-1 border-b-2 bg-transparent text-center font-display text-3xl font-extrabold text-[#1b2333] outline-none placeholder:text-[#1b2333]/30 ${
            invalid ? "border-[#d61f33]" : "border-[#1b2333]/30 focus:border-[#ff6b00]"
          }`}
        />
        <button
          type="button"
          onClick={save}
          disabled={pending || invalid || !dirty || roundId == null}
          data-tip="Sačuvaj procenu (Enter)"
          className="shrink-0 rounded-md bg-[#ff6b00] px-3 py-2 font-display text-xs font-bold uppercase tracking-wider text-white shadow hover:brightness-110 disabled:opacity-35"
        >
          {pending ? "…" : "Upiši"}
        </button>
      </div>
    </PredictionPaper>
  );
}
