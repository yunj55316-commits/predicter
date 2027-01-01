import { sql } from "drizzle-orm";
import { db } from "@/db";
import { predictions } from "@/db/schema";
import { getResults, type Match, type Result } from "./data";
import { buildModel, predict, type EngineKey, type Model, type Prediction, type Probs } from "./engine";

const g = globalThis as typeof globalThis & {
  __model?: { rows: Result[]; model: Model };
  __backtest?: { rows: Result[]; report: Backtest };
};

export async function getModel() {
  const rows = await getResults();
  if (g.__model?.rows !== rows) g.__model = { rows, model: buildModel(rows) };
  return { model: g.__model.model, rows };
}

/** Predict fixtures and lock a copy of every not-yet-started forecast. */
export async function predictMany(list: Match[]) {
  const { model } = await getModel();
  const out = list.map((m) => ({ match: m, prediction: predict(model, m) }));
  const lock = out
    .filter(({ match, prediction }) => match.state === "pre" && match.date.getTime() > Date.now() && Math.min(...prediction.sample) >= 6)
    .map(({ match, prediction: p }) => ({
      matchId: match.id,
      updatedAt: new Date(),
      pHome: p.probs.home,
      pDraw: p.probs.draw,
      pAway: p.probs.away,
      over25: p.over25,
      btts: p.btts,
      score: p.topScores[0].score,
    }));
  for (let i = 0; i < lock.length; i += 200) {
    const ex = (c: string) => sql.raw(`excluded.${c}`);
    await db
      .insert(predictions)
      .values(lock.slice(i, i + 200))
      .onConflictDoUpdate({
        target: predictions.matchId,
        set: { updatedAt: ex("updated_at"), pHome: ex("p_home"), pDraw: ex("p_draw"), pAway: ex("p_away"), over25: ex("over25"), btts: ex("btts"), score: ex("score") },
      });
  }
  return out;
}

export type Score = { n: number; accuracy: number; brier: number; logLoss: number };
export type Backtest = {
  engines: (Score & { key: EngineKey | "ensemble" | "baseline"; name: string })[];
  over25: number;
  btts: number;
  exact: number;
  calibration: { label: string; predicted: number; actual: number; n: number }[];
  byLeague: { league: string; n: number; accuracy: number }[];
  weekly: { week: string; accuracy: number; n: number }[];
  highConfidence: { n: number; accuracy: number };
  from: string;
  to: string;
};

/**
 * Walk-forward test: every week is predicted using only matches finished before it.
 * Bookmaker odds are not used here, so this measures the model itself.
 */
export async function backtest(weeks = 12): Promise<Backtest> {
  const rows = await getResults();
  if (g.__backtest?.rows === rows) return g.__backtest.report;

  const WEEK = 7 * 86400_000;
  const end = Date.now();
  const acc = new Map<string, { n: number; hit: number; brier: number; ll: number }>();
  const add = (key: string, p: Probs, actual: keyof Probs) => {
    const s = acc.get(key) ?? { n: 0, hit: 0, brier: 0, ll: 0 };
    const pick = (["home", "draw", "away"] as const).reduce((a, b) => (p[b] > p[a] ? b : a), "home");
    s.n++;
    if (pick === actual) s.hit++;
    for (const k of ["home", "draw", "away"] as const) s.brier += (p[k] - (k === actual ? 1 : 0)) ** 2;
    s.ll += -Math.log(Math.max(0.01, p[actual]));
    acc.set(key, s);
  };
  const bins = Array.from({ length: 5 }, () => ({ p: 0, hit: 0, n: 0 }));
  const leagues = new Map<string, { n: number; hit: number }>();
  const weekly: Backtest["weekly"] = [];
  let over = 0, btts = 0, exact = 0, total = 0, high = 0, highHit = 0;

  for (let w = weeks; w >= 1; w--) {
    const start = end - w * WEEK;
    const train = rows.filter((r) => r.date.getTime() < start);
    const test = rows.filter((r) => r.date.getTime() >= start && r.date.getTime() < start + WEEK);
    if (train.length < 300 || !test.length) continue;
    const model = buildModel(train, start);
    let wn = 0, wh = 0;
    for (const r of test) {
      if ((model.form.get(r.homeId)?.length ?? 0) < 6 || (model.form.get(r.awayId)?.length ?? 0) < 6) continue;
      const p: Prediction = predict(model, { ...r, odds: null });
      const actual = r.homeGoals > r.awayGoals ? "home" : r.homeGoals === r.awayGoals ? "draw" : "away";
      for (const e of p.engines) add(e.key, e.probs, actual);
      add("ensemble", p.probs, actual);
      add("baseline", { home: 0.44, draw: 0.26, away: 0.3 }, actual);
      total++;
      wn++;
      const hit = p.pick === actual;
      if (hit) wh++;
      if (p.over25 > 0.5 === r.homeGoals + r.awayGoals > 2) over++;
      if (p.btts > 0.5 === (r.homeGoals > 0 && r.awayGoals > 0)) btts++;
      if (p.topScores[0].score === `${r.homeGoals}-${r.awayGoals}`) exact++;
      if (p.confidence === "High") {
        high++;
        if (hit) highHit++;
      }
      for (const k of ["home", "draw", "away"] as const) {
        const b = bins[Math.min(4, Math.floor(p.probs[k] * 5))];
        b.n++;
        b.p += p.probs[k];
        if (k === actual) b.hit++;
      }
      const l = leagues.get(r.league) ?? { n: 0, hit: 0 };
      l.n++;
      if (hit) l.hit++;
      leagues.set(r.league, l);
    }
    if (wn) weekly.push({ week: new Date(start).toISOString().slice(5, 10), accuracy: wh / wn, n: wn });
  }

  const names: Record<string, string> = { ensemble: "Ensemble (all engines)", dixon: "Dixon-Coles Goals", xg: "Chance Quality", elo: "Elo Power", form: "Recent Form", baseline: "Naive home-bias baseline" };
  const report: Backtest = {
    engines: ["ensemble", "dixon", "elo", "xg", "form", "baseline"]
      .filter((k) => acc.has(k))
      .map((k) => {
        const s = acc.get(k)!;
        return { key: k as EngineKey, name: names[k], n: s.n, accuracy: s.hit / s.n, brier: s.brier / s.n, logLoss: s.ll / s.n };
      }),
    over25: total ? over / total : 0,
    btts: total ? btts / total : 0,
    exact: total ? exact / total : 0,
    calibration: bins.map((b, i) => ({ label: `${i * 20}-${i * 20 + 20}%`, predicted: b.n ? b.p / b.n : 0, actual: b.n ? b.hit / b.n : 0, n: b.n })),
    byLeague: [...leagues].filter(([, v]) => v.n >= 15).map(([league, v]) => ({ league, n: v.n, accuracy: v.hit / v.n })).sort((a, b) => b.accuracy - a.accuracy),
    weekly,
    highConfidence: { n: high, accuracy: high ? highHit / high : 0 },
    from: new Date(end - weeks * WEEK).toISOString().slice(0, 10),
    to: new Date(end).toISOString().slice(0, 10),
  };
  if (total) g.__backtest = { rows, report };
  return report;
}
