/**
 * The learned ensemble. Coefficients in brain-weights.json are multinomial logistic regressions
 * fitted on 2021-22 to 2024-25 and scored on 2025-26 onwards, which they never saw.
 * Changing any input here means the weights have to be refitted.
 */
import W from "./brain-weights.json";
import type { Three } from "./sim";

export type TeamLog = {
  date: number;
  /** shots on target, shots and corners: for and against */
  sf: number; sa: number; tf: number; ta: number; cf: number; ca: number;
  gf: number; ga: number;
};

const DAY = 86_400_000;

/** A team's recent shot dominance, finishing luck and workload as of a date. */
export function sideState(log: TeamLog[], at: number) {
  const last = log.slice(-12);
  let w = 0, sf = 0, sa = 0, tf = 0, ta = 0, cf = 0, ca = 0, gf = 0, ga = 0;
  last.forEach((x, i) => {
    const q = Math.pow(0.9, last.length - 1 - i);
    w += q;
    sf += q * x.sf; sa += q * x.sa; tf += q * x.tf; ta += q * x.ta;
    cf += q * x.cf; ca += q * x.ca; gf += q * x.gf; ga += q * x.ga;
  });
  return {
    sot: (sf + 8) / (sf + sa + 16),
    shots: (tf + 20) / (tf + ta + 40),
    corners: (cf + 10) / (cf + ca + 20),
    /** goal difference above what the shots on target would suggest, per match */
    luck: w ? (gf - ga - 0.31 * (sf - sa)) / w : 0,
    rest: Math.min(14, log.length ? (at - log[log.length - 1].date) / DAY : 10),
    busy: log.filter((x) => at - x.date <= 15 * DAY).length,
  };
}

/** Home minus away: [on target share, shot share, corner share, luck, rest (weeks), matches in 15 days]. */
export function matchContext(home: TeamLog[], away: TeamLog[], at: number): number[] {
  const h = sideState(home, at);
  const a = sideState(away, at);
  return [h.sot - a.sot, h.shots - a.shots, h.corners - a.corners, h.luck - a.luck, (h.rest - a.rest) / 7, h.busy - a.busy];
}

function softmax(rows: number[][], x: number[]): number[] {
  const s = rows.map((w) => x.reduce((t, v, i) => t + w[i + 1] * v, w[0]));
  const max = Math.max(...s);
  const e = s.map((v) => Math.exp(v - max));
  const z = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / z);
}

const three = ([H, D, A]: number[]): Three => ({ H, D, A });
const logits = (p: Three) => [Math.log(p.H / p.A), Math.log(p.D / Math.sqrt(p.H * p.A))];
const logit = (p: number) => Math.log(p / (1 - p));

/** Territory engine: who has been taking the shots and corners. */
export const territoryProbs = (context: number[], tier: number) => three(softmax(W.territory, [...context.slice(0, 3), tier]));

export type Inputs = { goals: Three; shots: Three; elo: Three; pi: Three; form: Three; venue: Three; market?: Three };
export type Extra = { context: number[]; tier: number; goalsTotal: number; shotsTotal: number };

export function ensemble(e: Inputs, x: Extra): Three {
  const engines = [e.goals, e.shots, e.elo, e.pi, e.form, e.venue].flatMap(logits);
  if (e.market) return three(softmax(W.priced, [...logits(e.market), ...engines]));
  return three(softmax(W.noPrice, [...engines, ...x.context, x.tier, x.goalsTotal, x.shotsTotal]));
}

/** Chance of over 2.5 goals. */
export function overChance(goalsOver: number, shotsOver: number, x: Extra, marketOver?: number): number {
  const base = [logit(goalsOver), logit(shotsOver), x.goalsTotal, x.shotsTotal, x.tier];
  return marketOver === undefined ? softmax(W.over, base)[1] : softmax(W.overPriced, [logit(marketOver), ...base])[1];
}

export const INFLUENCE = W.influence;
