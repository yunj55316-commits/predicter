import type { Odds, StatMap } from "@/db/schema";
import type { Result } from "./data";
import { LEAGUE_MAP } from "./leagues";

export type Probs = { home: number; draw: number; away: number };
export type EngineKey = "dixon" | "xg" | "elo" | "form" | "market";
export type EngineOutput = {
  key: EngineKey;
  name: string;
  about: string;
  probs: Probs;
  weight: number;
  lambdas?: [number, number];
};

export type Prediction = {
  probs: Probs;
  modelProbs: Probs;
  engines: EngineOutput[];
  xgHome: number;
  xgAway: number;
  matrix: number[][];
  topScores: { score: string; p: number }[];
  over15: number;
  over25: number;
  over35: number;
  btts: number;
  cleanHome: number;
  cleanAway: number;
  corners: number | null;
  cards: number | null;
  pick: "home" | "draw" | "away";
  pickLabel: string;
  confidence: "High" | "Medium" | "Low";
  agreement: number;
  sample: [number, number];
  elo: [number, number];
};

export const ENGINE_INFO: Record<EngineKey, { name: string; about: string }> = {
  dixon: { name: "Dixon-Coles Goals", about: "Time-decayed attack/defence strengths with low-score correction." },
  xg: { name: "Chance Quality", about: "Shot-based expected goals proxy: shots on target, shots and corners." },
  elo: { name: "Elo Power", about: "Rating updated after every result, weighted by goal margin." },
  form: { name: "Recent Form", about: "Last six matches, most recent weighted heaviest." },
  market: { name: "Market Odds", about: "Bookmaker prices with the margin removed." },
};
const WEIGHTS: Record<EngineKey, number> = { dixon: 0.35, xg: 0.2, elo: 0.35, form: 0.1, market: 0 };
const MARKET_SHARE = 0.4;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const DAY = 86400_000;

type Pair = { att: number; def: number };
type FormGame = { gf: number; ga: number; date: number; corners?: number; cornersAg?: number; cards?: number };

/* ---------- model building ---------- */

const rawChance = (s: StatMap | null) => {
  if (!s || s.totalShots === undefined) return null;
  const sot = s.shotsOnTarget ?? 0;
  return 0.3 * sot + 0.045 * Math.max(0, s.totalShots - sot) + 0.02 * (s.wonCorners ?? 0);
};

export type Model = ReturnType<typeof buildModel>;

export function buildModel(rows: Result[], asOf = Date.now()) {
  // Home league of each team = the table league it appears in most.
  const counts = new Map<string, Map<string, number>>();
  for (const r of rows) {
    if (!LEAGUE_MAP.get(r.league)?.table) continue;
    for (const id of [r.homeId, r.awayId]) {
      const m = counts.get(id) ?? new Map<string, number>();
      m.set(r.league, (m.get(r.league) ?? 0) + 1);
      counts.set(id, m);
    }
  }
  const homeLeague = new Map<string, string>();
  for (const [id, m] of counts) homeLeague.set(id, [...m].sort((a, b) => b[1] - a[1])[0][0]);
  const strengthOf = (id: string) => LEAGUE_MAP.get(homeLeague.get(id) ?? "")?.strength ?? 0.5;

  // League scoring averages and chance calibration.
  const lg = new Map<string, { h: number; a: number; n: number }>();
  let gh = 0, ga = 0, chanceGoals = 0, chanceRaw = 0;
  for (const r of rows) {
    const s = lg.get(r.league) ?? { h: 0, a: 0, n: 0 };
    s.h += r.homeGoals;
    s.a += r.awayGoals;
    s.n++;
    lg.set(r.league, s);
    gh += r.homeGoals;
    ga += r.awayGoals;
    const ch = rawChance(r.homeStats), ca = rawChance(r.awayStats);
    if (ch !== null && ca !== null) {
      chanceRaw += ch + ca;
      chanceGoals += r.homeGoals + r.awayGoals;
    }
  }
  const globalH = rows.length > 20 ? gh / rows.length : 1.45;
  const globalA = rows.length > 20 ? ga / rows.length : 1.18;
  const chanceK = chanceRaw > 0 ? chanceGoals / chanceRaw : 1;
  const leagueAvg = (slug: string): [number, number] => {
    const s = lg.get(slug);
    const k = 30;
    return s ? [(s.h + globalH * k) / (s.n + k), (s.a + globalA * k) / (s.n + k)] : [globalH, globalA];
  };

  // Elo
  const elo = new Map<string, number>();
  const rating = (id: string) => elo.get(id) ?? 1500 + (strengthOf(id) - 0.65) * 450;
  const form = new Map<string, FormGame[]>();
  const push = (id: string, g: FormGame) => {
    const a = form.get(id) ?? [];
    a.push(g);
    form.set(id, a);
  };
  const names = new Map<string, string>();

  for (const r of rows) {
    const rh = rating(r.homeId), ra = rating(r.awayId);
    const exp = 1 / (1 + 10 ** (-(rh - ra + (r.neutral ? 0 : 60)) / 400));
    const actual = r.homeGoals > r.awayGoals ? 1 : r.homeGoals === r.awayGoals ? 0.5 : 0;
    const margin = Math.log(Math.abs(r.homeGoals - r.awayGoals) + 1) + 1;
    const k = r.league === "fifa.friendly" ? 8 : 18;
    const delta = k * margin * (actual - exp);
    elo.set(r.homeId, rh + delta);
    elo.set(r.awayId, ra - delta);

    const t = r.date.getTime();
    const cards = (s: StatMap | null) => (s?.yellowCards !== undefined ? s.yellowCards + (s.redCards ?? 0) : undefined);
    push(r.homeId, { gf: r.homeGoals, ga: r.awayGoals, date: t, corners: r.homeStats?.wonCorners, cornersAg: r.awayStats?.wonCorners, cards: cards(r.homeStats) });
    push(r.awayId, { gf: r.awayGoals, ga: r.homeGoals, date: t, corners: r.awayStats?.wonCorners, cornersAg: r.homeStats?.wonCorners, cards: cards(r.awayStats) });
    names.set(r.homeId, r.homeName);
    names.set(r.awayId, r.awayName);
  }

  // Iterative attack/defence fit on matches between teams of the same home league.
  const domestic = rows.filter((r) => homeLeague.get(r.homeId) && homeLeague.get(r.homeId) === homeLeague.get(r.awayId));
  const fit = (value: (r: Result) => [number, number]) => {
    const team = new Map<string, Pair>();
    const get = (id: string) => team.get(id) ?? { att: 1, def: 1 };
    const data = domestic.map((r) => {
      const [h, a] = value(r);
      const [mh, ma] = leagueAvg(homeLeague.get(r.homeId)!);
      return { r, h, a, mh: r.neutral ? (mh + ma) / 2 : mh, ma: r.neutral ? (mh + ma) / 2 : ma, w: Math.exp(-(asOf - r.date.getTime()) / (220 * DAY)) };
    });
    const prior = 3;
    for (let it = 0; it < 8; it++) {
      for (const side of ["att", "def"] as const) {
        const acc = new Map<string, [number, number]>();
        const add = (id: string, n: number, d: number) => {
          const v = acc.get(id) ?? [prior, prior];
          v[0] += n;
          v[1] += d;
          acc.set(id, v);
        };
        for (const m of data) {
          const H = get(m.r.homeId), A = get(m.r.awayId);
          if (side === "att") {
            add(m.r.homeId, m.w * m.h, m.w * m.mh * A.def);
            add(m.r.awayId, m.w * m.a, m.w * m.ma * H.def);
          } else {
            add(m.r.homeId, m.w * m.a, m.w * m.ma * A.att);
            add(m.r.awayId, m.w * m.h, m.w * m.mh * H.att);
          }
        }
        for (const [id, [n, d]] of acc) team.set(id, { ...get(id), [side]: n / d });
      }
    }
    return get;
  };

  const goals = fit((r) => [r.homeGoals, r.awayGoals]);
  const chances = fit((r) => {
    const h = rawChance(r.homeStats), a = rawChance(r.awayStats);
    return h === null || a === null ? [r.homeGoals, r.awayGoals] : [h * chanceK, a * chanceK];
  });

  return { rating, form, goals, chances, leagueAvg, homeLeague, strengthOf, names, chanceK };
}

/* ---------- prediction ---------- */

const pois = (k: number, l: number) => {
  let p = Math.exp(-l);
  for (let i = 1; i <= k; i++) p *= l / i;
  return p;
};

export function scoreMatrix(lh: number, la: number, rho = -0.08, size = 7): number[][] {
  const m: number[][] = [];
  let total = 0;
  for (let i = 0; i < size; i++) {
    m[i] = [];
    for (let j = 0; j < size; j++) {
      let tau = 1;
      if (i === 0 && j === 0) tau = 1 - lh * la * rho;
      else if (i === 0 && j === 1) tau = 1 + lh * rho;
      else if (i === 1 && j === 0) tau = 1 + la * rho;
      else if (i === 1 && j === 1) tau = 1 - rho;
      m[i][j] = Math.max(0, pois(i, lh) * pois(j, la) * tau);
      total += m[i][j];
    }
  }
  return m.map((row) => row.map((v) => v / total));
}

const outcome = (i: number, j: number): keyof Probs => (i > j ? "home" : i === j ? "draw" : "away");

function probsFrom(matrix: number[][]): Probs {
  const p = { home: 0, draw: 0, away: 0 };
  matrix.forEach((row, i) => row.forEach((v, j) => (p[outcome(i, j)] += v)));
  return p;
}

const normalise = (p: Probs): Probs => {
  const s = p.home + p.draw + p.away;
  return { home: p.home / s, draw: p.draw / s, away: p.away / s };
};

export function marketProbs(odds: Odds | null | undefined): Probs | null {
  if (!odds?.home || !odds.away || !odds.draw) return null;
  const imp = (ml: number) => (ml > 0 ? 100 / (ml + 100) : -ml / (-ml + 100));
  return normalise({ home: imp(odds.home), draw: imp(odds.draw), away: imp(odds.away) });
}

export type Fixture = {
  homeId: string;
  awayId: string;
  homeName: string;
  awayName: string;
  league: string;
  neutral: boolean;
  odds?: Odds | null;
};

export function predict(model: Model, f: Fixture): Prediction {
  const hl = model.homeLeague.get(f.homeId), al = model.homeLeague.get(f.awayId);
  const [h1, a1] = model.leagueAvg(hl ?? f.league);
  const [h2, a2] = model.leagueAvg(al ?? f.league);
  let muH = (h1 + h2) / 2, muA = (a1 + a2) / 2;
  if (f.neutral) muH = muA = (muH + muA) / 2;
  // Cross-league correction (e.g. European cups).
  const gap = clamp((model.strengthOf(f.homeId) / model.strengthOf(f.awayId)) ** 0.9, 0.5, 2);

  const fromStrength = (get: Model["goals"]): [number, number] => {
    const H = get(f.homeId), A = get(f.awayId);
    return [clamp(muH * H.att * A.def * gap, 0.15, 4.2), clamp((muA * A.att * H.def) / gap, 0.15, 4.2)];
  };

  const recent = (id: string) => (model.form.get(id) ?? []).slice(-6);
  const formRate = (id: string) => {
    const g = recent(id);
    let gf = 0, ga = 0, w = 0;
    g.forEach((m, i) => {
      const wi = 1 + i * 0.35;
      gf += m.gf * wi;
      ga += m.ga * wi;
      w += wi;
    });
    const base = (muH + muA) / 2, k = 3;
    return { att: (gf + base * k) / (w + k) / base, def: (ga + base * k) / (w + k) / base };
  };

  const dixonL = fromStrength(model.goals);
  const xgL = fromStrength(model.chances);
  const fh = formRate(f.homeId), fa = formRate(f.awayId);
  const formL: [number, number] = [clamp(muH * fh.att * fa.def * gap, 0.15, 4.2), clamp((muA * fa.att * fh.def) / gap, 0.15, 4.2)];

  const rh = model.rating(f.homeId), ra = model.rating(f.awayId);
  const diff = rh - ra + (f.neutral ? 0 : 60);
  const exp = 1 / (1 + 10 ** (-diff / 400));
  const draw = 0.28 * Math.exp(-((diff / 450) ** 2));
  const eloP = normalise({ home: Math.max(0.03, exp - draw / 2), draw, away: Math.max(0.03, 1 - exp - draw / 2) });

  const mk = (key: EngineKey, probs: Probs, lambdas?: [number, number]): EngineOutput => ({
    key,
    ...ENGINE_INFO[key],
    probs,
    weight: WEIGHTS[key],
    lambdas,
  });
  const engines: EngineOutput[] = [
    mk("dixon", probsFrom(scoreMatrix(...dixonL, -0.1, 10)), dixonL),
    mk("xg", probsFrom(scoreMatrix(...xgL, -0.08, 10)), xgL),
    mk("elo", eloP),
    mk("form", probsFrom(scoreMatrix(...formL, -0.05, 10)), formL),
  ];

  const blend = (side: keyof Probs) => engines.reduce((s, e) => s + e.probs[side] * e.weight, 0);
  const modelProbs = normalise({ home: blend("home"), draw: blend("draw"), away: blend("away") });

  let probs = modelProbs;
  const market = marketProbs(f.odds);
  if (market) {
    probs = normalise({
      home: modelProbs.home * (1 - MARKET_SHARE) + market.home * MARKET_SHARE,
      draw: modelProbs.draw * (1 - MARKET_SHARE) + market.draw * MARKET_SHARE,
      away: modelProbs.away * (1 - MARKET_SHARE) + market.away * MARKET_SHARE,
    });
    engines.forEach((e) => (e.weight *= 1 - MARKET_SHARE));
    engines.push({ ...mk("market", market), weight: MARKET_SHARE });
  }

  const xgHome = dixonL[0] * 0.5 + xgL[0] * 0.35 + formL[0] * 0.15;
  const xgAway = dixonL[1] * 0.5 + xgL[1] * 0.35 + formL[1] * 0.15;

  // Rescale the score grid so it agrees with the blended 1X2 probabilities.
  const base = scoreMatrix(xgHome, xgAway, -0.08, 9);
  const basePr = probsFrom(base);
  const matrix = base.map((row, i) => row.map((v, j) => (v * probs[outcome(i, j)]) / basePr[outcome(i, j)]));

  let over15 = 0, over25 = 0, over35 = 0, btts = 0, cleanHome = 0, cleanAway = 0;
  const scores: { score: string; p: number }[] = [];
  matrix.forEach((row, i) =>
    row.forEach((v, j) => {
      if (i + j > 1) over15 += v;
      if (i + j > 2) over25 += v;
      if (i + j > 3) over35 += v;
      if (i && j) btts += v;
      if (!j) cleanHome += v;
      if (!i) cleanAway += v;
      scores.push({ score: `${i}-${j}`, p: v });
    }),
  );
  scores.sort((a, b) => b.p - a.p);

  const avg = (arr: (number | undefined)[]) => {
    const v = arr.filter((x): x is number => x !== undefined);
    return v.length >= 3 ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const last = (id: string) => (model.form.get(id) ?? []).slice(-10);
  const hc = avg(last(f.homeId).map((g) => g.corners)), hca = avg(last(f.homeId).map((g) => g.cornersAg));
  const ac = avg(last(f.awayId).map((g) => g.corners)), aca = avg(last(f.awayId).map((g) => g.cornersAg));
  const corners = hc !== null && ac !== null && hca !== null && aca !== null ? (hc + aca + ac + hca) / 2 : null;
  const hk = avg(last(f.homeId).map((g) => g.cards)), ak = avg(last(f.awayId).map((g) => g.cards));
  const cards = hk !== null && ak !== null ? hk + ak : null;

  const pick = (["home", "draw", "away"] as const).reduce((a, b) => (probs[b] > probs[a] ? b : a), "home");
  const agreement = engines.filter((e) => (["home", "draw", "away"] as const).every((k) => e.probs[pick] >= e.probs[k])).length / engines.length;
  const sample: [number, number] = [model.form.get(f.homeId)?.length ?? 0, model.form.get(f.awayId)?.length ?? 0];
  const thin = Math.min(...sample) < 6;
  const confidence = !thin && probs[pick] >= 0.55 && agreement >= 0.75 ? "High" : !thin && probs[pick] >= 0.43 && agreement >= 0.5 ? "Medium" : "Low";

  return {
    probs,
    modelProbs,
    engines,
    xgHome,
    xgAway,
    matrix: matrix.slice(0, 6).map((r) => r.slice(0, 6)),
    topScores: scores.slice(0, 5),
    over15,
    over25,
    over35,
    btts,
    cleanHome,
    cleanAway,
    corners,
    cards,
    pick,
    pickLabel: pick === "home" ? `${f.homeName} to win` : pick === "away" ? `${f.awayName} to win` : "Draw",
    confidence,
    agreement,
    sample,
    elo: [Math.round(rh), Math.round(ra)],
  };
}
