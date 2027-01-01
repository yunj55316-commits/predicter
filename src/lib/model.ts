import type { matches, OddsMap } from "@/db/schema";
import { LEAGUE_MAP } from "./leagues";

export type Match = typeof matches.$inferSelect;

export type Probs = { H: number; D: number; A: number; O: number; U: number; btts: number };
export type Market = "H" | "D" | "A" | "O" | "U";

export const MARKET_LABEL: Record<Market, string> = {
  H: "Home win",
  D: "Draw",
  A: "Away win",
  O: "Over 2.5 goals",
  U: "Under 2.5 goals",
};

export const BOOKS: [string, string][] = [
  ["B365", "Bet365"],
  ["BFD", "Betfred"],
  ["BV", "BetVictor"],
  ["BW", "bwin"],
  ["PP", "Paddy Power"],
  ["SKB", "Sky Bet"],
  ["BFE", "Betfair Exch."],
];

const ODDS_SUFFIX: Record<Market, string> = { H: "H", D: "D", A: "A", O: ">2.5", U: "<2.5" };

export const oddsFor = (o: OddsMap, book: string, m: Market): number | undefined => o[book + ODDS_SUFFIX[m]];

export function bestPrice(o: OddsMap, m: Market): number | undefined {
  const all = ["Max", ...BOOKS.map((b) => b[0]).filter((b) => b !== "BFE")]
    .map((b) => oddsFor(o, b, m))
    .filter((x): x is number => !!x);
  return all.length ? Math.max(...all) : undefined;
}

/**
 * Shin's method: removes the bookmaker margin while allowing for long shots being priced
 * shorter than they should be. It scored better than simple scaling on 26,000 past matches.
 */
function shin(inv: number[]): number[] {
  const book = inv.reduce((a, b) => a + b, 0);
  const at = (z: number) => inv.map((q) => (Math.sqrt(z * z + (4 * (1 - z) * q * q) / book) - z) / (2 * (1 - z)));
  let lo = 0, hi = 0.3;
  for (let i = 0; i < 40; i++) {
    const z = (lo + hi) / 2;
    if (at(z).reduce((a, b) => a + b, 0) > 1) lo = z;
    else hi = z;
  }
  const p = at(lo);
  const total = p.reduce((a, b) => a + b, 0);
  return p.map((x) => x / total);
}

/** Bookmaker consensus with the margin removed. */
export function marketProbs(o: OddsMap): Partial<Probs> {
  const out: Partial<Probs> = {};
  const devig = (ms: Market[]) => {
    const prices = ms.map((m) => oddsFor(o, "Avg", m) ?? oddsFor(o, "B365", m));
    if (prices.some((p) => !p)) return;
    const fair = shin(prices.map((p) => 1 / p!));
    ms.forEach((m, i) => (out[m] = fair[i]));
  };
  devig(["H", "D", "A"]);
  devig(["O", "U"]);
  return out;
}

export const MODEL_WEIGHT = 0.25;

export function blend(model: Probs, market: Partial<Probs>): Probs {
  const mix = (k: Market) =>
    market[k] === undefined ? model[k] : MODEL_WEIGHT * model[k] + (1 - MODEL_WEIGHT) * market[k]!;
  return { H: mix("H"), D: mix("D"), A: mix("A"), O: mix("O"), U: mix("U"), btts: model.btts };
}

export type Strength = { att: number; def: number; n: number };
export type LeagueFit = { homeAvg: number; awayAvg: number; teams: Map<string, Strength> };

const DAY = 86_400_000;
export const countryOf = (league: string) => LEAGUE_MAP[league]?.country ?? league;

/** Where each team played in the previous season, used as a prior for promoted / relegated sides. */
export function previousTiers(all: Match[], currentSeason: string): Map<string, number> {
  const map = new Map<string, number>();
  const previous = all.reduce((p, m) => (m.season < currentSeason && m.season > p ? m.season : p), "");
  for (const m of all) {
    // only the season immediately before the current one says which division a side came from
    if (m.season !== previous) continue;
    const tier = LEAGUE_MAP[m.league].tier;
    map.set(`${countryOf(m.league)}|${m.home}`, tier);
    map.set(`${countryOf(m.league)}|${m.away}`, tier);
  }
  return map;
}

/** Time-weighted attack / defence strengths (iterative Maher fit, goals blended with xG). */
export function fitLeague(
  league: string,
  history: Match[],
  asOf: number,
  prevTier: Map<string, number>,
  extraTeams: string[] = [],
): LeagueFit {
  // goals per shot on target in this league, to put shots on the same scale as goals
  let goals = 0, sot = 0;
  for (const m of history)
    if (m.hst != null && m.ast != null) {
      goals += m.hg + m.ag;
      sot += m.hst + m.ast;
    }
  const rate = sot ? goals / sot : 0.31;
  // goals are noisy, so blend them with shots on target and (where published) xG
  const strength = (g: number, xg: number | null, st: number | null) => {
    const xw = xg != null ? 0.4 : 0;
    return (0.5 - xw) * g + xw * (xg ?? 0) + 0.5 * (st != null ? st * rate : g);
  };
  const rows = history.map((m) => {
    const days = Math.max(0, (asOf - Date.parse(m.date)) / DAY);
    return {
      h: m.home,
      a: m.away,
      w: Math.pow(0.5, days / 300),
      hg: strength(m.hg, m.hxg, m.hst),
      ag: strength(m.ag, m.axg, m.ast),
    };
  });
  const W = rows.reduce((s, r) => s + r.w, 0);
  const homeAvg = W > 5 ? rows.reduce((s, r) => s + r.w * r.hg, 0) / W : 1.45;
  const awayAvg = W > 5 ? rows.reduce((s, r) => s + r.w * r.ag, 0) / W : 1.15;

  const names = [...new Set([...rows.flatMap((r) => [r.h, r.a]), ...extraTeams])];
  const tier = LEAGUE_MAP[league].tier;
  const prior = (t: string) => {
    const p = prevTier.get(`${countryOf(league)}|${t}`);
    if (p === tier) return { att: 1, def: 1 };
    if (p !== undefined && p < tier) return { att: 1.2, def: 0.82 };
    return { att: 0.84, def: 1.16 };
  };
  const teams = new Map<string, Strength>(names.map((t) => [t, { ...prior(t), n: 0 }]));
  for (const r of rows) {
    teams.get(r.h)!.n++;
    teams.get(r.a)!.n++;
  }

  const K = 3;
  const avg = (homeAvg + awayAvg) / 2;
  for (let it = 0; it < 10; it++) {
    const acc = new Map(names.map((t) => [t, { gf: 0, ef: 0, ga: 0, ea: 0 }]));
    for (const r of rows) {
      const h = teams.get(r.h)!;
      const a = teams.get(r.a)!;
      const ah = acc.get(r.h)!;
      const aa = acc.get(r.a)!;
      ah.gf += r.w * r.hg;
      ah.ef += r.w * homeAvg * a.def;
      ah.ga += r.w * r.ag;
      ah.ea += r.w * awayAvg * a.att;
      aa.gf += r.w * r.ag;
      aa.ef += r.w * awayAvg * h.def;
      aa.ga += r.w * r.hg;
      aa.ea += r.w * homeAvg * h.att;
    }
    for (const t of names) {
      const x = acc.get(t)!;
      const p = prior(t);
      const s = teams.get(t)!;
      s.att = (x.gf + K * avg * p.att) / (x.ef + K * avg);
      s.def = (x.ga + K * avg * p.def) / (x.ea + K * avg);
    }
  }
  return { homeAvg, awayAvg, teams };
}

export type ScoreModel = { lh: number; la: number; probs: Probs; matrix: number[][]; totals: number[] };

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

function poissonRow(l: number) {
  const out = [Math.exp(-l)];
  for (let k = 1; k <= 10; k++) out.push((out[k - 1] * l) / k);
  return out;
}

export function scoreModel(fit: LeagueFit, home: string, away: string): ScoreModel {
  const h = fit.teams.get(home) ?? { att: 1, def: 1 };
  const a = fit.teams.get(away) ?? { att: 1, def: 1 };
  const lh = clamp(fit.homeAvg * h.att * a.def, 0.2, 4.5);
  const la = clamp(fit.awayAvg * a.att * h.def, 0.2, 4.5);
  const ph = poissonRow(lh);
  const pa = poissonRow(la);
  const rho = -0.1; // Dixon-Coles low-score correction
  const tau = (i: number, j: number) => {
    if (i === 0 && j === 0) return 1 - lh * la * rho;
    if (i === 0 && j === 1) return 1 + lh * rho;
    if (i === 1 && j === 0) return 1 + la * rho;
    if (i === 1 && j === 1) return 1 - rho;
    return 1;
  };
  const matrix = ph.map((x, i) => pa.map((y, j) => x * y * tau(i, j)));
  const z = matrix.flat().reduce((s, v) => s + v, 0);
  const probs = { H: 0, D: 0, A: 0, O: 0, U: 0, btts: 0 };
  const totals = [0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i <= 10; i++)
    for (let j = 0; j <= 10; j++) {
      const v = (matrix[i][j] /= z);
      if (i > j) probs.H += v;
      else if (i === j) probs.D += v;
      else probs.A += v;
      if (i + j > 2) probs.O += v;
      else probs.U += v;
      if (i && j) probs.btts += v;
      totals[Math.min(6, i + j)] += v;
    }
  return { lh, la, probs, matrix, totals };
}

export type EloPoint = { date: string; elo: number };

export const ELO_HOME = 50;

export function eloRatings(all: Match[]) {
  const rating = new Map<string, number>();
  const history = new Map<string, EloPoint[]>();
  const sorted = [...all].sort((a, b) => a.date.localeCompare(b.date));
  for (const m of sorted) {
    const base = 1600 - (LEAGUE_MAP[m.league].tier - 1) * 180;
    const hk = `${countryOf(m.league)}|${m.home}`;
    const ak = `${countryOf(m.league)}|${m.away}`;
    const h = rating.get(hk) ?? base;
    const a = rating.get(ak) ?? base;
    const exp = 1 / (1 + Math.pow(10, (a - h - ELO_HOME) / 400));
    let res = m.hg > m.ag ? 1 : m.hg === m.ag ? 0.5 : 0;
    // part of the reward is for dominating shots on target, not only the result
    if (m.hst != null && m.ast != null) res = 0.7 * res + 0.3 * ((m.hst + 1) / (m.hst + m.ast + 2));
    const delta = 25 * Math.max(1, Math.abs(m.hg - m.ag) ** 0.3) * (res - exp);
    rating.set(hk, h + delta);
    rating.set(ak, a - delta);
    for (const [k, v] of [[hk, h + delta], [ak, a - delta]] as const) {
      if (!history.has(k)) history.set(k, []);
      history.get(k)!.push({ date: m.date, elo: Math.round(v) });
    }
  }
  return { rating, history };
}

export const outcome = (hg: number, ag: number): "H" | "D" | "A" => (hg > ag ? "H" : hg === ag ? "D" : "A");

export const topOutcome = (p: Probs): "H" | "D" | "A" =>
  p.H >= p.D && p.H >= p.A ? "H" : p.A >= p.D ? "A" : "D";

export const VALUE_EDGE = 0.02;

export type Value = { market: Market; odds: number; prob: number; edge: number };

export function valueBets(ours: Probs, odds: OddsMap): Value[] {
  return (["H", "D", "A", "O", "U"] as Market[])
    .flatMap((m) => {
      const price = bestPrice(odds, m);
      return price ? [{ market: m, odds: price, prob: ours[m], edge: ours[m] * price - 1 }] : [];
    })
    .sort((a, b) => b.edge - a.edge);
}
