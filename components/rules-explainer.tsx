import {
  breakEven,
  fantasyPoints,
  predictionPoints,
  priceChange,
  rawFor,
  signed,
  type ScoringRules,
} from "@/lib/scoring";

const f1 = (n: number) => String(Math.round(n * 10) / 10);

/** Objašnjenje bodovanja na primerima: rezultat → fantazi poeni, ± kredita, katedra. */
export function RulesExplainer({
  rules: r,
  showPrediction = true,
  showFp = true,
}: {
  rules: ScoringRules;
  showPrediction?: boolean;
  showFp?: boolean;
}) {
  const span = r.points_max - r.points_min;
  if (!(span > 0)) return <p className="text-sm text-bad">Najviše poena mora biti veće od najmanje.</p>;
  const at = (p: number) => Math.round((r.points_min + p * span) * 10) / 10;
  const samples = [0, 0.3, 0.5, 0.65, 0.8, 0.9, 1].map(at);
  const zero = rawFor(0, r);
  const identity = r.fp_curve === 1 && r.fp_min === r.points_min && r.fp_max === r.points_max;
  const prices = [4, 7, 10, 13, 16];
  const good = at(0.9);
  const avg = at(0.65);
  const bad = at(0.35);
  const fpTone = (fp: number) => (fp < 0 ? "text-bad" : fp >= 20 ? "text-good" : "");
  const chgTone = (c: number) => (c > 0 ? "text-good" : c < 0 ? "text-bad" : "text-muted");

  const dists = [0, 0.04, 0.1, 0.2, 0.4, 0.6, 0.8].map((k) => Math.round(r.prediction_window * k * 10) / 10);
  const refAvg = at(0.65);

  return (
    <div className="space-y-5 text-sm">
      {showFp && (
        <section>
          <h3 className="font-display text-base font-bold uppercase tracking-wide text-accent">1. Rezultat → fantazi poeni</h3>
          <p className="mt-1 text-muted">
            {identity ? (
              <>Rezultat se računa 1:1 kao fantazi poeni (kao indeks korisnosti u Evroligi).</>
            ) : (
              <>
                Uneti rezultat ({f1(r.points_min)}–{f1(r.points_max)}) se „sabija“ u fantazi poene kao u Evroliga Fantazi:
                najgori {f1(r.fp_min)}, najbolji {f1(r.fp_max)}. Vrh se više isplati od sredine, a sve ispod ~{f1(zero)} ide u minus.
              </>
            )}
          </p>
          {!identity && (
            <div className="mt-2 grid grid-cols-4 gap-1.5 sm:grid-cols-7">
              {samples.map((raw) => {
                const fp = fantasyPoints(raw, r);
                return (
                  <div key={raw} className="rounded-lg border border-line bg-background/50 px-2 py-1.5 text-center">
                    <div className="text-xs text-muted">{f1(raw)}</div>
                    <div className={`font-display text-lg font-bold leading-tight ${fpTone(fp)}`}>{signed(fp).replace("±", "")}</div>
                    <div className="text-[10px] uppercase tracking-wider text-muted">FP</div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      <section>
        <h3 className="font-display text-base font-bold uppercase tracking-wide text-accent">2. Cena: plus/minus kredita</h3>
        <p className="mt-1 text-muted">
          Posle kola: <strong className="text-foreground">promena = (FP{r.price_offset ? ` − ${f1(r.price_offset)}` : ""} − {f1(r.price_k)} × cena) ÷ {f1(r.price_divisor)}</strong>.
          Igrač „drži“ cenu kad donese oko {f1(r.price_k)} × svoju cenu fantazi poena. Više od toga – cena raste, manje – pada (najniže {f1(r.price_min)}).
        </p>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[460px] text-center">
            <thead>
              <tr className="border-b border-line font-display text-[11px] uppercase tracking-[0.12em] text-muted">
                <th className="py-1.5 text-left">Cena</th>
                <th>Drži cenu</th>
                <th>Odličan ({f1(good)})</th>
                <th>Prosečan ({f1(avg)})</th>
                <th>Loš ({f1(bad)})</th>
              </tr>
            </thead>
            <tbody>
              {prices.map((p) => {
                const be = breakEven(p, r);
                return (
                  <tr key={p} className="border-b border-line/50 last:border-0">
                    <td className="py-1.5 text-left font-display text-base font-bold">{p}</td>
                    <td className="text-muted">
                      {f1(be)} FP{!identity && <span className="block text-[11px]">≈ rezultat {f1(Math.min(r.points_max, rawFor(be, r)))}</span>}
                    </td>
                    {[good, avg, bad].map((raw) => {
                      const c = priceChange(fantasyPoints(raw, r), p, r);
                      return (
                        <td key={raw} className={`font-semibold ${chgTone(c)}`}>
                          {signed(c)}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {showPrediction && (
        <section>
          <h3 className="font-display text-base font-bold uppercase tracking-wide text-accent">3. Procena proseka (katedra)</h3>
          <p className="mt-1 text-muted">
            Što si bliži pravom proseku, to je veći koeficijent. Pogodiš tačno = <strong className="text-foreground">{f1(r.prediction_max)} poena</strong>.
            Ako proceniš <em>niže</em> od proseka dobijaš manje, a posle {f1(r.prediction_window)} ispod – ništa. Ako preceniš (više od proseka) – 0.
            Zato se rizik isplati: hrabra procena blizu proseka donosi najviše.
          </p>
          <div className="mt-2 grid grid-cols-4 gap-1.5 sm:grid-cols-8">
            {dists.map((d) => {
              const pts = predictionPoints(refAvg - d, refAvg, r);
              const coef = r.prediction_max > 0 ? pts / r.prediction_max : 0;
              return (
                <div key={d} className="rounded-lg border border-line bg-background/50 px-2 py-1.5 text-center">
                  <div className="text-xs text-muted">{d === 0 ? "tačno" : `−${f1(d)}`}</div>
                  <div className="font-display text-lg font-bold leading-tight">{f1(pts)}</div>
                  <div className="text-[10px] text-muted">×{coef.toFixed(2)}</div>
                </div>
              );
            })}
            <div className="rounded-lg border border-bad/40 bg-bad/10 px-2 py-1.5 text-center">
              <div className="text-xs text-muted">iznad</div>
              <div className="font-display text-lg font-bold leading-tight text-bad">0</div>
              <div className="text-[10px] text-muted">×0</div>
            </div>
          </div>
          <p className="mt-1 text-xs text-muted">
            Primer: prosek {f1(refAvg)} → procena {f1(refAvg)} = {f1(predictionPoints(refAvg, refAvg, r))}, procena {f1(refAvg - dists[3])} ={" "}
            {f1(predictionPoints(refAvg - dists[3], refAvg, r))}, procena {f1(refAvg + 0.5)} = 0.
          </p>
        </section>
      )}
    </div>
  );
}
