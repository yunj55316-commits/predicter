import { db } from "@/db";
import { fixtures, matches } from "@/db/schema";
import { after, connection } from "next/server";
import { LEAGUE_MAP } from "./leagues";
import {
  countryOf, fitLeague, marketProbs, outcome, previousTiers, scoreModel, topOutcome,
  valueBets, VALUE_EDGE, type eloRatings, type LeagueFit, type Match, type Probs, type ScoreModel, type Value,
} from "./model";
import {
  combine, ENGINES, eloProbs, formProbs, venueProbs, PRIOR_WEIGHTS, NO_MARKET_WEIGHTS, piProbs, scoreEngine, shotsHistory, teamKey, walkRatings,
  type EngineProbs, type EngineScore, type FormState, type PiRating, type Sample, type Weights,
} from "./engines";
import { matchContext, overChance, territoryProbs, type Extra, type TeamLog } from "./brain";
import { calibrate, fitLambdas, type Three } from "./sim";
import { getMeta, seasonCodes, syncAll, type Player, type SyncInfo } from "./sync";

export type Fixture = typeof fixtures.$inferSelect;

export type Prediction = {
  fixture: Fixture;
  score: ScoreModel;
  market: Partial<Probs>;
  ours: Probs;
  pick: "H" | "D" | "A";
  confidence: number;
  values: Value[];
  best: Value | null;
  likely: string;
  engines: EngineProbs;
  /** Share of available engines that agree with the final pick. */
  agreement: number;
  /** Score matrix adjusted to match the final probabilities. */
  matrix: number[][];
  /** Expected goals adjusted to match the final probabilities. */
  lambdas: [number, number];
};

export type Settled = {
  id: string;
  league: string;
  date: string;
  home: string;
  away: string;
  hg: number;
  ag: number;
  pick: "H" | "D" | "A";
  prob: number;
  win: boolean;
  fav: boolean | null;
  value: { market: string; odds: number; profit: number } | null;
  brier: number;
  p: Three;
};

export type Analysis = {
  info: SyncInfo | null;
  season: string;
  matches: Match[];
  fits: Map<string, LeagueFit>;
  elo: ReturnType<typeof eloRatings>;
  predictions: Prediction[];
  settled: Settled[];
  players: Player[];
  shotFits: Map<string, LeagueFit>;
  form: Map<string, FormState>;
  pi: Map<string, PiRating>;
  weights: Weights;
  /** Influence of each engine when a match has no bookmaker price. */
  noPriceWeights: Weights;
  logs: Map<string, TeamLog[]>;
  atHome: Map<string, FormState>;
  onRoad: Map<string, FormState>;
  scores: EngineScore[];
};

type Context = Pick<Analysis, "fits" | "shotFits" | "elo" | "pi" | "form" | "logs" | "atHome" | "onRoad">;

export function predictPair(ctx: Context, fixture: Fixture): Prediction {
  const { league, home, away } = fixture;
  const score = scoreModel(ctx.fits.get(league)!, home, away);
  const shotModel = scoreModel(ctx.shotFits.get(league)!, home, away);
  const shots = shotModel.probs;
  const market = marketProbs(fixture.odds);
  const hk = teamKey(league, home);
  const ak = teamKey(league, away);
  const day = Date.parse(fixture.kickoff.toISOString().slice(0, 10));
  const extra: Extra = {
    context: matchContext(ctx.logs.get(hk) ?? [], ctx.logs.get(ak) ?? [], day),
    tier: LEAGUE_MAP[league].tier,
    goalsTotal: score.lh + score.la,
    shotsTotal: shotModel.lh + shotModel.la,
  };
  const engines: EngineProbs = {
    dominance: territoryProbs(extra.context, extra.tier),
    market: market.H === undefined ? undefined : { H: market.H, D: market.D!, A: market.A! },
    goals: three(score.probs),
    shots: three(shots),
    elo: eloProbs(ctx.elo.rating.get(hk) ?? 1500, ctx.elo.rating.get(ak) ?? 1500),
    pi: piProbs((ctx.pi.get(hk)?.home ?? -(LEAGUE_MAP[league].tier - 1) * 0.6) - (ctx.pi.get(ak)?.away ?? -(LEAGUE_MAP[league].tier - 1) * 0.6)),
    form: formProbs(ctx.form.get(hk) ?? [], ctx.form.get(ak) ?? []),
    venue: venueProbs(ctx.atHome.get(hk) ?? [], ctx.onRoad.get(ak) ?? []),
  };
  const result = combine(engines, extra);
  const over = overChance(score.probs.O, shots.O, extra, market.O);
  const matrix = calibrate(score.matrix, result, over);
  const btts = matrix.reduce((s, r, i) => s + r.reduce((t, v, j) => t + (i && j ? v : 0), 0), 0);
  const ours: Probs = { ...result, O: over, U: 1 - over, btts };
  const values = valueBets(ours, fixture.odds);
  const pick = topOutcome(ours);
  let bi = 0, bj = 0;
  matrix.forEach((row, i) =>
    row.forEach((v, j) => {
      if (v > matrix[bi][bj]) [bi, bj] = [i, j];
    }),
  );
  const views = ENGINES.map((e) => engines[e.id]).filter((x): x is Three => !!x);
  return {
    fixture, score, market, ours, pick,
    confidence: ours[pick],
    values,
    best: values.find((v) => v.edge >= VALUE_EDGE && v.odds <= 8) ?? null,
    likely: `${bi}-${bj}`,
    engines,
    agreement: views.filter((v) => topOutcome({ ...ours, ...v }) === pick).length / views.length,
    matrix,
    lambdas: fitLambdas(result, score.lh, score.la),
  };
}

const three = (p: Probs): Three => ({ H: p.H, D: p.D, A: p.A });

/**
 * Walk-forward test: every match is predicted using only results from earlier weeks. The engine
 * weights are fixed and were tuned on seasons before the one being tested.
 */
function backtest(all: Match[], season: string, prevTier: Map<string, number>, ratings: ReturnType<typeof walkRatings>) {
  type Row = { m: Match; week: number; engines: EngineProbs; extra: Extra; model: Probs; shotsOver: number; market: Partial<Probs> };
  const rowsOut: Row[] = [];
  const byLeague = Map.groupBy(all, (m) => m.league);
  for (const [league, rows] of byLeague) {
    rows.sort((a, b) => a.date.localeCompare(b.date));
    const week = (d: string) => Math.floor((Date.parse(d) / 86_400_000 + 3) / 7);
    const current = rows.filter((m) => m.season === season);
    for (const [w, group] of Map.groupBy(current, (m) => week(m.date))) {
      const cutoff = (w * 7 - 3) * 86_400_000;
      const history = rows.filter((m) => Date.parse(m.date) < cutoff);
      if (history.length < 40) continue;
      const names = group.flatMap((m) => [m.home, m.away]);
      const fit = fitLeague(league, history, cutoff, prevTier, names);
      const shotFit = fitLeague(league, shotsHistory(history), cutoff, prevTier, names);
      for (const m of group) {
        const goalModel = scoreModel(fit, m.home, m.away);
        const shotModel = scoreModel(shotFit, m.home, m.away);
        const model = goalModel.probs;
        const market = marketProbs(m.odds);
        rowsOut.push({
          m, week: w, model, market, shotsOver: shotModel.probs.O,
          extra: {
            context: ratings.context.get(m.id)!, tier: LEAGUE_MAP[league].tier,
            goalsTotal: goalModel.lh + goalModel.la, shotsTotal: shotModel.lh + shotModel.la,
          },
          engines: {
            market: market.H === undefined ? undefined : { H: market.H, D: market.D!, A: market.A! },
            goals: three(model),
            shots: three(shotModel.probs),
            ...ratings.before.get(m.id)!,
          },
        });
      }
    }
  }

  const settled: Settled[] = [];
  const samples: Sample[] = [];
  const mine: { p: Three; result: "H" | "D" | "A" }[] = [];
  const weights = PRIOR_WEIGHTS;
  const weeks = [...Map.groupBy(rowsOut, (r) => r.week)].sort((a, b) => a[0] - b[0]);
  for (const [, group] of weeks) {
    for (const { m, engines, extra, model, shotsOver, market } of group) {
      const p = combine(engines, extra);
      const over = overChance(model.O, shotsOver, extra, market.O);
      const ours: Probs = { ...p, O: over, U: 1 - over, btts: model.btts };
      const pick = topOutcome(ours);
      const result = outcome(m.hg, m.ag);
      const v = valueBets(ours, m.odds).find(
        (x) => x.edge >= VALUE_EDGE && x.odds <= 8 && x.market !== "O" && x.market !== "U",
      );
      const favourite = engines.market ? topOutcome({ ...ours, ...engines.market }) : null;
      mine.push({ p, result });
      settled.push({
        id: m.id, league: m.league, date: m.date, home: m.home, away: m.away, hg: m.hg, ag: m.ag,
        pick,
        prob: ours[pick],
        p,
        win: pick === result,
        fav: favourite === null ? null : favourite === result,
        value: v ? { market: v.market, odds: v.odds, profit: v.market === result ? v.odds - 1 : -1 } : null,
        brier: (["H", "D", "A"] as const).reduce((s, k) => s + (ours[k] - (result === k ? 1 : 0)) ** 2, 0),
      });
    }
    samples.push(...group.map((r) => ({ engines: r.engines, result: outcome(r.m.hg, r.m.ag) })));
  }

  // Compare every engine on the same matches: the ones that had bookmaker prices.
  const priced = samples.map((s, i) => ({ s, ens: mine[i] })).filter((x) => x.s.engines.market);
  const scores: EngineScore[] = [
    scoreEngine("ensemble", priced.map((x) => x.ens)),
    ...ENGINES.map((e) => scoreEngine(e.id, priced.map((x) => ({ p: x.s.engines[e.id]!, result: x.s.result })))),
  ];
  return { settled: settled.sort((a, b) => b.date.localeCompare(a.date)), weights, noPriceWeights: NO_MARKET_WEIGHTS, scores };
}

type Base = Omit<Analysis, "predictions" | "info" | "players"> & {
  key: string;
  fixtures: Fixture[];
  players: Player[];
};
const g = globalThis as typeof globalThis & { __base?: Promise<Base> | null; __baseKey?: string };

async function build(key: string): Promise<Base> {
  const [all, upcoming, players] = await Promise.all([
    db.select().from(matches),
    db.select().from(fixtures),
    getMeta<Player[]>("players"),
  ]);
  const season = seasonCodes()[1];
  const prevTier = previousTiers(all, season);
  const byLeague = Map.groupBy(all, (m) => m.league);
  const fits = new Map<string, LeagueFit>();
  const now = Date.now();
  const shotFits = new Map<string, LeagueFit>();
  for (const code of Object.keys(LEAGUE_MAP)) {
    const extra = upcoming.filter((f) => f.league === code).flatMap((f) => [f.home, f.away]);
    fits.set(code, fitLeague(code, byLeague.get(code) ?? [], now, prevTier, extra));
    shotFits.set(code, fitLeague(code, shotsHistory(byLeague.get(code) ?? []), now, prevTier, extra));
  }
  const ratings = walkRatings(all);
  return {
    key, season, matches: all, fits, shotFits,
    elo: ratings.elo,
    pi: ratings.pi,
    form: ratings.form,
    atHome: ratings.atHome,
    onRoad: ratings.onRoad,
    logs: ratings.logs,
    ...backtest(all, season, prevTier, ratings),
    fixtures: upcoming,
    players: players ?? [],
  };
}

/** Loads data, syncing on first visit and refreshing in the background when stale. */
export async function getAnalysis(): Promise<Analysis> {
  await connection();
  let info = await getMeta<SyncInfo>("sync");
  if (!info) {
    try {
      await syncAll();
      info = await getMeta<SyncInfo>("sync");
    } catch (e) {
      console.error("Initial sync failed", e);
    }
  } else if (Date.now() - Date.parse(info.syncedAt) > 3600_000) {
    after(() => syncAll().catch((e) => console.error("Background sync failed", e)));
  }
  const key = info?.syncedAt ?? "empty";
  if (!g.__base || g.__baseKey !== key) {
    g.__baseKey = key;
    g.__base = build(key).catch((e) => {
      g.__base = null;
      throw e;
    });
  }
  const base = await g.__base;
  const cutoff = Date.now() - 2 * 3600_000;
  const predictions = base.fixtures
    .filter((f) => f.kickoff.getTime() > cutoff)
    .sort((a, b) => a.kickoff.getTime() - b.kickoff.getTime())
    .map((f) => predictPair(base, f));
  return { ...base, info, predictions };
}

export type TeamStats = {
  team: string;
  p: number; w: number; d: number; l: number; gf: number; ga: number; pts: number;
  xgf: number | null; xga: number | null;
  shots: number; sot: number; corners: number; cards: number;
  cleanSheets: number; btts: number; over25: number;
  form: ("W" | "D" | "L")[];
  elo: number;
};

export function teamStats(a: Analysis, league: string, team: string): TeamStats {
  const rows = a.matches
    .filter((m) => m.league === league && m.season === a.season && (m.home === team || m.away === team))
    .sort((x, y) => x.date.localeCompare(y.date));
  const s = {
    w: 0, d: 0, l: 0, gf: 0, ga: 0, xgf: 0, xga: 0, xn: 0, shots: 0, sot: 0, corners: 0, cards: 0,
    cs: 0, btts: 0, over: 0,
  };
  const form: ("W" | "D" | "L")[] = [];
  for (const m of rows) {
    const h = m.home === team;
    const gf = h ? m.hg : m.ag;
    const ga = h ? m.ag : m.hg;
    const r = gf > ga ? "W" : gf === ga ? "D" : "L";
    s[r === "W" ? "w" : r === "D" ? "d" : "l"]++;
    form.push(r);
    s.gf += gf;
    s.ga += ga;
    if (m.hxg != null && m.axg != null) {
      s.xgf += h ? m.hxg : m.axg;
      s.xga += h ? m.axg : m.hxg;
      s.xn++;
    }
    s.shots += (h ? m.hs : m.as) ?? 0;
    s.sot += (h ? m.hst : m.ast) ?? 0;
    s.corners += (h ? m.hc : m.ac) ?? 0;
    s.cards += ((h ? m.hy : m.ay) ?? 0) + ((h ? m.hr : m.ar) ?? 0);
    if (!ga) s.cs++;
    if (gf && ga) s.btts++;
    if (gf + ga > 2) s.over++;
  }
  const n = rows.length || 1;
  return {
    team, p: rows.length, w: s.w, d: s.d, l: s.l, gf: s.gf, ga: s.ga, pts: s.w * 3 + s.d,
    xgf: s.xn ? s.xgf / s.xn : null,
    xga: s.xn ? s.xga / s.xn : null,
    shots: s.shots / n, sot: s.sot / n, corners: s.corners / n, cards: s.cards / n,
    cleanSheets: s.cs / n, btts: s.btts / n, over25: s.over / n,
    form: form.slice(-6),
    elo: Math.round(a.elo.rating.get(`${countryOf(league)}|${team}`) ?? 1500),
  };
}

export function leagueTeams(a: Analysis, league: string): string[] {
  const set = new Set<string>();
  for (const m of a.matches)
    if (m.league === league && m.season === a.season) {
      set.add(m.home);
      set.add(m.away);
    }
  return [...set].sort();
}

export function headToHead(a: Analysis, home: string, away: string): Match[] {
  return a.matches
    .filter((m) => (m.home === home && m.away === away) || (m.home === away && m.away === home))
    .sort((x, y) => y.date.localeCompare(x.date))
    .slice(0, 6);
}
