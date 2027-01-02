/** The individual prediction engines and the ensemble that combines them. */
import { ensemble, INFLUENCE, matchContext, territoryProbs, type Extra, type TeamLog } from "./brain";
import { LEAGUE_MAP } from "./leagues";
import { countryOf, ELO_HOME, eloRatings, type Match } from "./model";
import type { Three } from "./sim";

export const ENGINES = [
  { id: "market", name: "Market consensus", color: "#fbbf24", desc: "Average bookmaker odds with the margin removed." },
  { id: "goals", name: "Goal model", color: "#34d399", desc: "Dixon-Coles Poisson on goals blended with xG, recent games weighted more." },
  { id: "shots", name: "Shot pressure", color: "#22d3ee", desc: "The same Poisson fit, driven only by shots on target." },
  { id: "elo", name: "Power rating", color: "#a78bfa", desc: "Elo ratings updated after every result, with home advantage." },
  { id: "pi", name: "Pi-rating", color: "#f472b6", desc: "Separate home and away strength on a goal-difference scale, updated after every game." },
  { id: "form", name: "Momentum", color: "#fb7185", desc: "Points and goal difference over the last eight matches." },
  { id: "venue", name: "Home/away split", color: "#f97316", desc: "The home side's recent home games against the visitor's recent away games." },
  { id: "dominance", name: "Territory control", color: "#4ade80", desc: "Who has been out-shooting and out-cornering opponents over the last twelve matches." },
] as const;

export type EngineId = (typeof ENGINES)[number]["id"];
export type EngineProbs = Partial<Record<EngineId, Three>>;
export type Weights = Record<EngineId, number>;

/** Share of the learned ensemble each input accounts for, with and without bookmaker prices. */
export const PRIOR_WEIGHTS: Weights = { dominance: 0, ...INFLUENCE.priced };
export const NO_MARKET_WEIGHTS: Weights = {
  market: 0, goals: INFLUENCE.noPrice.goals, shots: INFLUENCE.noPrice.shots, elo: INFLUENCE.noPrice.elo,
  pi: INFLUENCE.noPrice.pi, form: INFLUENCE.noPrice.form, venue: INFLUENCE.noPrice.venue, dominance: INFLUENCE.noPrice.dominance,
};
/** Rest, fixture load, finishing luck, division and expected goal totals (no-price blend only). */
export const CONTEXT_SHARE = INFLUENCE.noPrice.context;

const KEYS = ["H", "D", "A"] as const;

export function eloProbs(home: number, away: number): Three {
  const diff = home - away + ELO_HOME;
  const exp = 1 / (1 + Math.pow(10, -diff / 400));
  const D = Math.min(0.29 * Math.exp(-((diff / 420) ** 2)), 2 * Math.min(exp, 1 - exp) * 0.95);
  return { H: exp - D / 2, D, A: 1 - exp - D / 2 };
}

export type FormState = { pts: number; gd: number }[];

export function formProbs(home: FormState, away: FormState): Three {
  const avg = (f: FormState, k: "pts" | "gd", prior: number) => (f.reduce((s, x) => s + x[k], 0) + prior * 2) / (f.length + 2);
  const x =
    0.9 * ((avg(home, "pts", 1.35) - avg(away, "pts", 1.35)) / 3) + 0.12 * (avg(home, "gd", 0) - avg(away, "gd", 0)) + 0.22;
  const D = 0.27 - Math.min(0.1, Math.abs(x) * 0.08);
  const H = (1 - D) / (1 + Math.exp(-1.7 * x));
  return { H, D, A: 1 - D - H };
}

/** Home record of the home side against the away record of the visitors. Home advantage is built in. */
export function venueProbs(homeAtHome: FormState, awayOnRoad: FormState): Three {
  const avg = (f: FormState, k: "pts" | "gd", prior: number) => (f.reduce((s, x) => s + x[k], 0) + prior * 4) / (f.length + 4);
  const x =
    0.75 * ((avg(homeAtHome, "pts", 1.55) - avg(awayOnRoad, "pts", 1.15)) / 3) +
    0.12 * (avg(homeAtHome, "gd", 0.3) - avg(awayOnRoad, "gd", -0.3));
  const D = 0.27 - Math.min(0.1, Math.abs(x) * 0.08);
  const H = (1 - D) / (1 + Math.exp(-1.7 * x));
  return { H, D, A: 1 - D - H };
}

export const teamKey = (league: string, team: string) => `${countryOf(league)}|${team}`;

/** One chronological pass that records what Elo and form said before each match was played. */
export function walkRatings(all: Match[]) {
  const elo = eloRatings(all);
  const seen = new Map<string, number>();
  const form = new Map<string, FormState>();
  const before = new Map<string, { elo: Three; pi: Three; form: Three; venue: Three; dominance: Three }>();
  const context = new Map<string, number[]>();
  const logs = new Map<string, TeamLog[]>();
  const log = (k: string, x: TeamLog) => {
    const list = logs.get(k);
    if (list) list.push(x);
    else logs.set(k, [x]);
  };
  const pi = new Map<string, PiRating>();
  const atHome = new Map<string, FormState>();
  const onRoad = new Map<string, FormState>();
  const sorted = [...all].sort((a, b) => a.date.localeCompare(b.date));
  for (const m of sorted) {
    const hk = teamKey(m.league, m.home);
    const ak = teamKey(m.league, m.away);
    const rating = (k: string) => {
      const i = seen.get(k);
      return i === undefined ? undefined : elo.history.get(k)![i].elo;
    };
    const hf = form.get(hk) ?? [];
    const af = form.get(ak) ?? [];
    const hh = atHome.get(hk) ?? [];
    const ar = onRoad.get(ak) ?? [];
    const start = -(LEAGUE_MAP[m.league].tier - 1) * 0.6;
    const ph = pi.get(hk) ?? { home: start, away: start };
    const pa = pi.get(ak) ?? { home: start, away: start };
    const expected = ph.home - pa.away;
    const miss = m.hg - m.ag - expected;
    const step = PI_LEARN * Math.sign(miss) * PI_CAP * Math.log10(1 + Math.abs(miss));
    pi.set(hk, { home: ph.home + step, away: ph.away + step * PI_CROSS });
    pi.set(ak, { away: pa.away - step, home: pa.home - step * PI_CROSS });
    const day = Date.parse(m.date);
    const f = matchContext(logs.get(hk) ?? [], logs.get(ak) ?? [], day);
    context.set(m.id, f);
    log(hk, { date: day, sf: m.hst ?? 0, sa: m.ast ?? 0, tf: m.hs ?? 0, ta: m.as ?? 0, cf: m.hc ?? 0, ca: m.ac ?? 0, gf: m.hg, ga: m.ag });
    log(ak, { date: day, sf: m.ast ?? 0, sa: m.hst ?? 0, tf: m.as ?? 0, ta: m.hs ?? 0, cf: m.ac ?? 0, ca: m.hc ?? 0, gf: m.ag, ga: m.hg });
    before.set(m.id, { dominance: territoryProbs(f, LEAGUE_MAP[m.league].tier), pi: piProbs(expected), elo: eloProbs(rating(hk) ?? 1500, rating(ak) ?? 1500), form: formProbs(hf, af), venue: venueProbs(hh, ar) });
    seen.set(hk, (seen.get(hk) ?? -1) + 1);
    seen.set(ak, (seen.get(ak) ?? -1) + 1);
    const pts = (a: number, b: number) => (a > b ? 3 : a === b ? 1 : 0);
    form.set(hk, [...hf, { pts: pts(m.hg, m.ag), gd: m.hg - m.ag }].slice(-8));
    form.set(ak, [...af, { pts: pts(m.ag, m.hg), gd: m.ag - m.hg }].slice(-8));
    atHome.set(hk, [...hh, { pts: pts(m.hg, m.ag), gd: m.hg - m.ag }].slice(-10));
    onRoad.set(ak, [...ar, { pts: pts(m.ag, m.hg), gd: m.ag - m.hg }].slice(-10));
  }
  return { elo, pi, form, atHome, onRoad, before, context, logs };
}

/** Replaces goals with a shots-on-target estimate so the goal model measures pressure instead. */
export function shotsHistory(rows: Match[]): Match[] {
  let goals = 0, sot = 0;
  for (const m of rows)
    if (m.hst != null && m.ast != null) {
      goals += m.hg + m.ag;
      sot += m.hst + m.ast;
    }
  const rate = sot ? goals / sot : 0.31;
  return rows.map((m) => ({
    ...m,
    hg: m.hst != null ? m.hst * rate : m.hg,
    ag: m.ast != null ? m.ast * rate : m.ag,
    hxg: null,
    axg: null,
  }));
}

export function combine(engines: EngineProbs, extra: Extra): Three {
  const { goals, shots, elo, pi, form, venue, market } = engines;
  return ensemble({ goals: goals!, shots: shots!, elo: elo!, pi: pi!, form: form!, venue: venue!, market }, extra);
}

export type Sample = { engines: EngineProbs; result: "H" | "D" | "A" };

const PI_LEARN = 0.04;
const PI_CROSS = 0.8;
const PI_CAP = 4;

/** Maps an expected goal difference to home / draw / away (ordered logistic, fitted on past seasons). */
export function piProbs(diff: number): Three {
  const sig = (v: number) => 1 / (1 + Math.exp(-v));
  const A = sig(-0.74 - 1.02 * diff);
  const notH = sig(0.46 - 1.02 * diff);
  return { H: 1 - notH, D: notH - A, A };
}

export type PiRating = { home: number; away: number };

export type EngineScore = { id: EngineId | "ensemble"; n: number; hit: number; brier: number; logLoss: number };

export function scoreEngine(id: EngineScore["id"], rows: { p: Three; result: "H" | "D" | "A" }[]): EngineScore {
  let hit = 0, brier = 0, ll = 0;
  for (const { p, result } of rows) {
    const pick = p.H >= p.D && p.H >= p.A ? "H" : p.A >= p.D ? "A" : "D";
    if (pick === result) hit++;
    for (const k of KEYS) brier += (p[k] - (result === k ? 1 : 0)) ** 2;
    ll -= Math.log(Math.max(1e-6, p[result]));
  }
  const n = rows.length;
  return { id, n, hit: n ? hit / n : 0, brier: n ? brier / n : 0, logLoss: n ? ll / n : 0 };
}
