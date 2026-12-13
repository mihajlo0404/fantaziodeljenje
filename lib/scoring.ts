// Bodovanje kao u Evroliga Fantazi – ista matematika kao u bazi (0012_fantasy_points.sql).
//
// 1) rezultat → fantazi poeni (FP):  FP = fpMin + (fpMax − fpMin) × x^curve,  x = (rezultat − min) / (max − min)
// 2) promena cene posle kola:       (FP − pomeraj − k × cena) / delilac   (Evroliga: 0, 1.1, 25)
// 3) procena proseka na katedri:    tačno = predMax, d ispod proseka = predMax × (1 − d / prozor)², iznad = 0

export type ScoringRules = {
  points_min: number;
  points_max: number;
  fp_min: number;
  fp_max: number;
  fp_curve: number;
  price_offset: number;
  price_k: number;
  price_divisor: number;
  coach_price_offset: number;
  coach_price_k: number;
  coach_price_divisor: number;
  price_min: number;
  prediction_max: number;
  prediction_window: number;
};

/** Ciljevi kao u Evroliga Fantazi. */
export const FP_LOW = -5; // najgori rezultat (može u minus)
export const FP_HIGH = 30; // najbolji rezultat
export const FP_TYPICAL = 11; // tipičan rezultat ≈ 1.1 × cena 10 → prosečna cena ostaje oko 10
export const PRICE_LOW = 4;
export const PRICE_HIGH = 16;
export const PREDICTION_MAX = 25;

const round1 = (n: number) => Math.round(n * 10) / 10;
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

/** Uobičajen (prosečan) rezultat kad niko ništa ne kaže: 65% raspona. */
export const defaultTypical = (min: number, max: number) => round1(min + 0.65 * (max - min));

/** Rezultat → fantazi poeni. */
export function fantasyPoints(raw: number, r: Pick<ScoringRules, "points_min" | "points_max" | "fp_min" | "fp_max" | "fp_curve">) {
  const span = r.points_max - r.points_min;
  if (span <= 0) return raw;
  const x = (raw - r.points_min) / span;
  const fspan = r.fp_max - r.fp_min;
  return round1(x < 0 ? r.fp_min + fspan * x : r.fp_min + fspan * Math.pow(x, r.fp_curve));
}

/** Koliki rezultat donosi zadate fantazi poene (obrnuto od fantasyPoints). */
export function rawFor(fp: number, r: Pick<ScoringRules, "points_min" | "points_max" | "fp_min" | "fp_max" | "fp_curve">) {
  const fspan = r.fp_max - r.fp_min;
  if (fspan <= 0) return r.points_min;
  const y = (fp - r.fp_min) / fspan;
  const x = y <= 0 ? y : Math.pow(y, 1 / r.fp_curve);
  return round1(r.points_min + x * (r.points_max - r.points_min));
}

/** Promena cene igrača posle kola, zaokruženo na 0.1 (kao u bazi). */
export function priceChange(fp: number, price: number, r: Pick<ScoringRules, "price_offset" | "price_k" | "price_divisor">) {
  return Math.floor(((fp - r.price_offset - r.price_k * price) / r.price_divisor) * 10 + 0.5) / 10;
}

/** Koliko FP treba da cena ostane ista. */
export const breakEven = (price: number, r: Pick<ScoringRules, "price_offset" | "price_k">) => round1(r.price_offset + r.price_k * price);

/** Poeni sa katedre za procenu proseka. */
export function predictionPoints(pred: number, avg: number, r: Pick<ScoringRules, "prediction_max" | "prediction_window">) {
  const a = round1(avg);
  if (pred > a || r.prediction_window <= 0) return 0;
  const q = Math.max(0, 1 - (a - pred) / r.prediction_window);
  return round1(r.prediction_max * q * q);
}

/**
 * Sajt sam smišlja pravila iz raspona rezultata (i uobičajenog rezultata):
 * najgori → −5 FP, uobičajen → 11 FP (drži cenu 10), najbolji → 30 FP;
 * cene po Evroliga formuli, od 4 naviše; katedra najviše 25.
 */
export function autoRules(min: number, max: number, typical = defaultTypical(min, max)) {
  const span = max - min;
  const xt = clamp(span > 0 ? (typical - min) / span : 0.65, 0.2, 0.9);
  const curve = clamp(Math.log((FP_TYPICAL - FP_LOW) / (FP_HIGH - FP_LOW)) / Math.log(xt), 0.4, 6);
  return {
    points_min: min,
    points_max: max,
    fp_min: FP_LOW,
    fp_max: FP_HIGH,
    fp_curve: Math.round(curve * 100) / 100,
    price_offset: 0,
    price_k: 1.1,
    price_divisor: 25,
    coach_price_offset: 0,
    coach_price_k: 1,
    coach_price_divisor: 40,
    price_min: PRICE_LOW,
    prediction_max: PREDICTION_MAX,
    prediction_window: Math.max(0.1, Math.round(0.25 * span * 100) / 100),
  } satisfies ScoringRules;
}

/** Početna cena za igrača koji obično ima `raw` rezultat: FP ÷ 1.1, između 4 i 16. */
export function suggestPrice(raw: number, r: ScoringRules) {
  const fp = fantasyPoints(raw, r);
  return clamp(Math.round(((fp - r.price_offset) / (r.price_k || 1.1)) * 2) / 2, Math.max(r.price_min, PRICE_LOW), PRICE_HIGH);
}

export const signed = (n: number, digits = 1) => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(n).toFixed(digits)}`;
