// Bodovanje kao u Evroliga Fantazi – ista matematika kao u bazi (0014_price_anchors.sql).
//
// 1) rezultat → fantazi poeni (FP): izlomljena linija kroz 4 tačke
//      najgori rezultat      → fp_min (−5)
//      cheap_result (55)     → FP koji drži cenu cheap_price (4):  1.1 × 4  = 4.4
//      top_result   (90)     → FP koji drži cenu top_price  (17):  1.1 × 17 = 18.7
//      najbolji rezultat     → fp_max (30)
//    Zato se najčešći rezultati (60–90) najviše razlikuju u kreditima.
// 2) promena cene posle kola:       (FP − pomeraj − k × cena) / delilac   (Evroliga: 0, 1.1, 25)
// 3) procena proseka na katedri:    iznad proseka = 0, inače predMax − (prosek − procena) (može u minus)

export type ScoringRules = {
  points_min: number;
  points_max: number;
  fp_min: number;
  fp_max: number;
  cheap_result: number;
  top_result: number;
  cheap_price: number;
  top_price: number;
  price_offset: number;
  price_k: number;
  price_divisor: number;
  coach_price_offset: number;
  coach_price_k: number;
  coach_price_divisor: number;
  price_min: number;
  prediction_max: number;
};

type FpRules = Pick<
  ScoringRules,
  "points_min" | "points_max" | "fp_min" | "fp_max" | "cheap_result" | "top_result" | "cheap_price" | "top_price" | "price_offset" | "price_k"
>;

/** Ciljevi kao u Evroliga Fantazi. */
export const FP_LOW = -5; // najgori rezultat (može u minus)
export const FP_HIGH = 30; // najbolji rezultat
export const PRICE_LOW = 4; // najjeftiniji
export const PRICE_HIGH = 17; // najskuplji na početku
export const CHEAP_SHARE = 0.55; // najjeftiniji obično imaju ~55% (50–60)
export const TOP_SHARE = 0.9; // najbolji obično imaju ~90%
export const PREDICTION_MAX = 25;

const round1 = (n: number) => Math.round(n * 10) / 10;
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

export const defaultCheap = (min: number, max: number) => round1(min + CHEAP_SHARE * (max - min));
export const defaultTop = (min: number, max: number) => round1(min + TOP_SHARE * (max - min));

/** Tačke izlomljene linije [rezultat, FP]; null ako su tačke u pogrešnom redosledu (tada ravna linija). */
export function fpKnots(r: FpRules): [number, number][] | null {
  const fc = r.price_offset + r.price_k * r.cheap_price;
  const ft = r.price_offset + r.price_k * r.top_price;
  const ok = r.points_min < r.cheap_result && r.cheap_result < r.top_result && r.top_result < r.points_max;
  return ok
    ? [
        [r.points_min, r.fp_min],
        [r.cheap_result, fc],
        [r.top_result, ft],
        [r.points_max, r.fp_max],
      ]
    : null;
}

/** Rezultat → fantazi poeni. */
export function fantasyPoints(raw: number, r: FpRules) {
  if (r.points_max <= r.points_min) return raw;
  const k = fpKnots(r) ?? [
    [r.points_min, r.fp_min],
    [r.points_max, r.fp_max],
  ];
  // segment u kome je rezultat (ispod najmanjeg / iznad najvećeg: produžetak krajnjeg segmenta)
  let i = 0;
  while (i < k.length - 2 && raw > k[i + 1][0]) i++;
  const [x0, y0] = k[i];
  const [x1, y1] = k[i + 1];
  return round1(y0 + ((y1 - y0) * (raw - x0)) / (x1 - x0));
}

/** Koliki rezultat donosi zadate fantazi poene (obrnuto od fantasyPoints). */
export function rawFor(fp: number, r: FpRules) {
  const k = fpKnots(r) ?? [
    [r.points_min, r.fp_min],
    [r.points_max, r.fp_max],
  ];
  let i = 0;
  while (i < k.length - 2 && fp > k[i + 1][1]) i++;
  const [x0, y0] = k[i];
  const [x1, y1] = k[i + 1];
  return y1 === y0 ? x0 : round1(x0 + ((x1 - x0) * (fp - y0)) / (y1 - y0));
}

/** Promena cene igrača posle kola, zaokruženo na 0.1 (kao u bazi). */
export function priceChange(fp: number, price: number, r: Pick<ScoringRules, "price_offset" | "price_k" | "price_divisor">) {
  return Math.floor(((fp - r.price_offset - r.price_k * price) / r.price_divisor) * 10 + 0.5) / 10;
}

/** Koliko FP treba da cena ostane ista. */
export const breakEven = (price: number, r: Pick<ScoringRules, "price_offset" | "price_k">) => round1(r.price_offset + r.price_k * price);

/** Poeni sa katedre za procenu proseka. */
export function predictionPoints(pred: number, avg: number, r: Pick<ScoringRules, "prediction_max">) {
  const a = round1(avg);
  if (pred > a) return 0;
  return round1(r.prediction_max - (a - pred));
}

/**
 * Sajt sam smišlja pravila iz raspona rezultata:
 * najjeftiniji (4 kredita) obično imaju `cheap`, najbolji (17 kredita) obično imaju `top`.
 * FP od −5 do 30, cene po Evroliga formuli, katedra najviše 25.
 */
export function autoRules(min: number, max: number, cheap = defaultCheap(min, max), top = defaultTop(min, max)) {
  const span = max - min;
  const c = clamp(cheap, min + span * 0.05, max - span * 0.1);
  const t = clamp(top, c + span * 0.05, max - span * 0.02);
  return {
    points_min: min,
    points_max: max,
    fp_min: FP_LOW,
    fp_max: FP_HIGH,
    cheap_result: round1(c),
    top_result: round1(t),
    cheap_price: PRICE_LOW,
    top_price: PRICE_HIGH,
    price_offset: 0,
    price_k: 1.1,
    price_divisor: 25,
    coach_price_offset: 0,
    coach_price_k: 1,
    coach_price_divisor: 40,
    price_min: PRICE_LOW,
    prediction_max: PREDICTION_MAX,
  } satisfies ScoringRules;
}

/** Rezultat je već fantazi poen (npr. indeks korisnosti u košarci): 1:1. */
export function identityRules(min: number, max: number) {
  const r = autoRules(min, max);
  return {
    ...r,
    fp_min: min,
    fp_max: max,
    cheap_result: round1(r.price_k * PRICE_LOW),
    top_result: round1(r.price_k * PRICE_HIGH),
  } satisfies ScoringRules;
}

/** Rezultat se računa 1:1 kao FP (košarka). */
export const isIdentity = (r: Pick<ScoringRules, "points_min" | "points_max" | "fp_min" | "fp_max">) =>
  r.fp_min === r.points_min && r.fp_max === r.points_max;

/** Početna cena za igrača koji obično ima `raw` rezultat: FP ÷ 1.1, između 4 i 17 (na pola kredita). */
export function suggestPrice(raw: number, r: ScoringRules) {
  const fp = fantasyPoints(raw, r);
  const lo = Math.max(r.price_min, r.cheap_price || PRICE_LOW);
  const hi = r.top_price || PRICE_HIGH;
  return clamp(Math.round(((fp - r.price_offset) / (r.price_k || 1.1)) * 2) / 2, lo, hi);
}

export const signed = (n: number, digits = 1) => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(n).toFixed(digits)}`;
