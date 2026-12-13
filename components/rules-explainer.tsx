import {
  breakEven,
  fantasyPoints,
  isIdentity,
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
  const samples = [...new Set([at(0), at(0.3), r.cheap_result, at(0.6), at(0.7), at(0.8), r.top_result, at(1)])].sort((a, b) => a - b);
  const zero = rawFor(0, r);
  const identity = isIdentity(r);
  const prices = [r.cheap_price, 7, 10, 13, r.top_price];
  const good = r.top_result;
  const avg = at(0.75);
  const bad = at(0.5);
  const fpTone = (fp: number) => (fp < 0 ? "text-bad" : fp >= 20 ? "text-good" : "");
  const chgTone = (c: number) => (c > 0 ? "text-good" : c < 0 ? "text-bad" : "text-muted");

  const span10 = span / 100; // koraci razlike u odnosu na raspon (na 0–100: 0, 1, 5, 10, 20, 30, 40)
  const dists = [0, 1, 5, 10, 20, 30, 40].map((k) => Math.round(k * span10 * 10) / 10);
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
                Uneti rezultat ({f1(r.points_min)}–{f1(r.points_max)}) se pretvara u fantazi poene kao u Evroliga Fantazi: najgori{" "}
                {f1(r.fp_min)}, najbolji {f1(r.fp_max)}. Najslabiji igrači (obično ~{f1(r.cheap_result)}) koštaju {f1(r.cheap_price)} kredita,
                najbolji (obično ~{f1(r.top_result)}) {f1(r.top_price)} – zato se rezultati između njih najviše razlikuju u kreditima.
                Savršen rezultat donosi veliki bonus, a sve ispod ~{f1(zero)} ide u minus.
              </>
            )}
          </p>
          {!identity && (
            <div className="mt-2 grid grid-cols-4 gap-1.5 sm:grid-cols-8">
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
            <strong className="text-foreground">Poeni = {f1(r.prediction_max)} − (prosek − procena)</strong>. Pogodiš tačno = {f1(r.prediction_max)} poena;
            svaki poen ispod proseka je jedan poen manje, pa daleko niska procena ide i u minus. Ako preceniš (više od proseka) – 0.
            Zato se rizik isplati: hrabra procena blizu proseka donosi najviše.
          </p>
          <div className="mt-2 grid grid-cols-4 gap-1.5 sm:grid-cols-8">
            {dists.map((d) => {
              const pts = predictionPoints(refAvg - d, refAvg, r);
              return (
                <div key={d} className="rounded-lg border border-line bg-background/50 px-2 py-1.5 text-center">
                  <div className="text-xs text-muted">{d === 0 ? "tačno" : `−${f1(d)}`}</div>
                  <div className={`font-display text-lg font-bold leading-tight ${pts < 0 ? "text-bad" : ""}`}>{f1(pts)}</div>
                </div>
              );
            })}
            <div className="rounded-lg border border-bad/40 bg-bad/10 px-2 py-1.5 text-center">
              <div className="text-xs text-muted">iznad</div>
              <div className="font-display text-lg font-bold leading-tight text-bad">0</div>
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
