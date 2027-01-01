import { db } from "@/db";
import { fixtures, matches } from "@/db/schema";
import { after, connection } from "next/server";
import { LEAGUE_MAP } from "./leagues";
import {
  blend, countryOf, eloRatings, fitLeague, marketProbs, outcome, previousTiers, scoreModel, topOutcome,
  valueBets, VALUE_EDGE, type LeagueFit, type Match, type Probs, type ScoreModel, type Value,
} from "./model";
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
};

export function predictPair(fit: LeagueFit, fixture: Fixture): Prediction {
  const score = scoreModel(fit, fixture.home, fixture.away);
  const market = marketProbs(fixture.odds);
  const ours = blend(score.probs, market);
  const values = valueBets(ours, fixture.odds);
  const pick = topOutcome(ours);
  let bi = 0, bj = 0;
  score.matrix.forEach((row, i) =>
    row.forEach((v, j) => {
      if (v > score.matrix[bi][bj]) [bi, bj] = [i, j];
    }),
  );
  return {
    fixture, score, market, ours, pick,
    confidence: ours[pick],
    values,
    best: values.find((v) => v.edge >= VALUE_EDGE && v.odds <= 8) ?? null,
    likely: `${bi}-${bj}`,
  };
}

/** Walk-forward test: every match is predicted using only results from earlier weeks. */
function backtest(all: Match[], season: string, prevTier: Map<string, number>): Settled[] {
  const out: Settled[] = [];
  const byLeague = Map.groupBy(all, (m) => m.league);
  for (const [league, rows] of byLeague) {
    rows.sort((a, b) => a.date.localeCompare(b.date));
    const week = (d: string) => Math.floor((Date.parse(d) / 86_400_000 + 3) / 7);
    const current = rows.filter((m) => m.season === season);
    for (const [w, group] of Map.groupBy(current, (m) => week(m.date))) {
      const cutoff = (w * 7 - 3) * 86_400_000;
      const history = rows.filter((m) => Date.parse(m.date) < cutoff);
      if (history.length < 40) continue;
      const fit = fitLeague(league, history, cutoff, prevTier, group.flatMap((m) => [m.home, m.away]));
      for (const m of group) {
        const model = scoreModel(fit, m.home, m.away).probs;
        const market = marketProbs(m.odds);
        const ours = blend(model, market);
        const pick = topOutcome(ours);
        const result = outcome(m.hg, m.ag);
        const v = valueBets(ours, m.odds).find(
          (x) => x.edge >= VALUE_EDGE && x.odds <= 8 && x.market !== "O" && x.market !== "U",
        );
        const favourite =
          market.H === undefined ? null : topOutcome({ ...model, H: market.H, D: market.D!, A: market.A! });
        out.push({
          id: m.id, league, date: m.date, home: m.home, away: m.away, hg: m.hg, ag: m.ag,
          pick,
          prob: ours[pick],
          win: pick === result,
          fav: favourite === null ? null : favourite === result,
          value: v ? { market: v.market, odds: v.odds, profit: v.market === result ? v.odds - 1 : -1 } : null,
          brier: (["H", "D", "A"] as const).reduce((s, k) => s + (ours[k] - (result === k ? 1 : 0)) ** 2, 0),
        });
      }
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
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
  for (const code of Object.keys(LEAGUE_MAP)) {
    const extra = upcoming.filter((f) => f.league === code).flatMap((f) => [f.home, f.away]);
    fits.set(code, fitLeague(code, byLeague.get(code) ?? [], now, prevTier, extra));
  }
  return {
    key, season, matches: all, fits,
    elo: eloRatings(all),
    settled: backtest(all, season, prevTier),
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
  } else if (Date.now() - Date.parse(info.syncedAt) > 3 * 3600_000) {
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
    .map((f) => predictPair(base.fits.get(f.league)!, f));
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
