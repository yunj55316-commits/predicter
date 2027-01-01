/** Dashboard numbers, all computed from the stored results and the model output. */
import type { Analysis, Prediction } from "./data";
import { teamKey } from "./engines";
import type { Match } from "./model";

export type Result = "W" | "D" | "L";

export function teamGames(a: Analysis, league: string, team: string): Match[] {
  return a.matches
    .filter((m) => m.league === league && (m.home === team || m.away === team))
    .sort((x, y) => x.date.localeCompare(y.date));
}

const view = (m: Match, team: string) => {
  const h = m.home === team;
  const gf = h ? m.hg : m.ag;
  const ga = h ? m.ag : m.hg;
  return {
    h, gf, ga,
    pts: gf > ga ? 3 : gf === ga ? 1 : 0,
    result: (gf > ga ? "W" : gf === ga ? "D" : "L") as Result,
    xg: h ? m.hxg : m.axg,
    xga: h ? m.axg : m.hxg,
    shots: h ? m.hs : m.as,
    sot: h ? m.hst : m.ast,
    shotsAgainst: h ? m.as : m.hs,
    sotAgainst: h ? m.ast : m.hst,
    corners: h ? m.hc : m.ac,
    yellow: h ? m.hy : m.ay,
    red: h ? m.hr : m.ar,
  };
};

export const recentForm = (a: Analysis, league: string, team: string, n = 5): Result[] =>
  teamGames(a, league, team).slice(-n).map((m) => view(m, team).result);

export type Row = { pos: number; team: string; p: number; gd: number; gf: number; ga: number; pts: number };

export function leagueTable(a: Analysis, league: string): Row[] {
  const rows = new Map<string, Omit<Row, "pos">>();
  const get = (team: string) => {
    let r = rows.get(team);
    if (!r) rows.set(team, (r = { team, p: 0, gd: 0, gf: 0, ga: 0, pts: 0 }));
    return r;
  };
  for (const m of a.matches) {
    if (m.league !== league || m.season !== a.season) continue;
    for (const team of [m.home, m.away]) {
      const v = view(m, team);
      const r = get(team);
      r.p++;
      r.gf += v.gf;
      r.ga += v.ga;
      r.gd += v.gf - v.ga;
      r.pts += v.pts;
    }
  }
  return [...rows.values()]
    .sort((x, y) => y.pts - x.pts || y.gd - x.gd || y.gf - x.gf || x.team.localeCompare(y.team))
    .map((r, i) => ({ ...r, pos: i + 1 }));
}

/** Rolling five-match points per game, for the form chart. */
export function formSeries(a: Analysis, league: string, team: string): { last5: number[]; last10: number[]; season: number[] } {
  const games = teamGames(a, league, team);
  const rolling = games.map((_, i) => {
    const slice = games.slice(Math.max(0, i - 4), i + 1);
    return slice.reduce((s, m) => s + view(m, team).pts, 0) / slice.length;
  });
  const season = games.filter((m) => m.season === a.season).length;
  const tail = (n: number) => (n > 0 ? rolling.slice(-n) : []);
  return { last5: tail(5), last10: tail(10), season: tail(season) };
}

export type Stat = { label: string; h: number | null; a: number | null };
export type StatGroup = { id: string; label: string; stats: Stat[] };

export function advancedStats(a: Analysis, p: Prediction): StatGroup[] {
  const { league, home, away } = p.fixture;
  const per = (team: string) => {
    const games = teamGames(a, league, team).filter((m) => m.season === a.season).map((m) => view(m, team));
    return (pick: (v: ReturnType<typeof view>) => number | null) => {
      const values = games.map(pick).filter((x): x is number => x != null);
      return values.length ? values.reduce((s, x) => s + x, 0) / values.length : null;
    };
  };
  const h = per(home);
  const w = per(away);
  const stat = (label: string, pick: Parameters<ReturnType<typeof per>>[0]): Stat => ({ label, h: h(pick), a: w(pick) });
  const groups: StatGroup[] = [
    {
      id: "xg", label: "xG",
      stats: [
        { label: "Model xG", h: p.lambdas[0], a: p.lambdas[1] },
        stat("xG made", (v) => v.xg),
        stat("xG allowed", (v) => v.xga),
        stat("Goals", (v) => v.gf),
      ],
    },
    {
      id: "shots", label: "Shots",
      stats: [stat("Shots", (v) => v.shots), stat("On target", (v) => v.sot), stat("Corners", (v) => v.corners)],
    },
    {
      id: "defending", label: "Defending",
      stats: [stat("Conceded", (v) => v.ga), stat("Shots faced", (v) => v.shotsAgainst), stat("On target faced", (v) => v.sotAgainst)],
    },
    {
      id: "discipline", label: "Discipline",
      stats: [stat("Yellow cards", (v) => v.yellow), stat("Red cards", (v) => v.red)],
    },
  ];
  return groups
    .map((grp) => ({ ...grp, stats: grp.stats.filter((s) => s.h != null && s.a != null) }))
    .filter((grp) => grp.stats.length);
}

export function comparison(a: Analysis, p: Prediction) {
  const { league, home, away } = p.fixture;
  const table = leagueTable(a, league);
  const one = (team: string) => {
    const row = table.find((r) => r.team === team);
    const games = teamGames(a, league, team).filter((m) => m.season === a.season).map((m) => view(m, team));
    const sot = games.filter((v) => v.sot != null);
    return {
      team,
      position: row?.pos ?? null,
      points: row?.pts ?? 0,
      scored: row?.gf ?? 0,
      conceded: row?.ga ?? 0,
      form: recentForm(a, league, team),
      cleanSheets: games.filter((v) => v.ga === 0).length,
      sot: sot.length ? sot.reduce((s, v) => s + v.sot!, 0) / sot.length : null,
      elo: Math.round(a.elo.rating.get(teamKey(league, team)) ?? 1500),
    };
  };
  return { table, home: one(home), away: one(away) };
}

export type Factor = { text: string; forPick: boolean };

export function topFactors(a: Analysis, p: Prediction): Factor[] {
  const { league, home, away } = p.fixture;
  const c = comparison(a, p);
  const side = p.pick === "A" ? "A" : "H";
  const out: (Factor & { weight: number })[] = [];
  // `lean` is positive when the fact favours the home side
  const add = (lean: number, weight: number, homeText: string, awayText: string) => {
    const favoursHome = lean > 0;
    const forPick = p.pick === "D" ? Math.abs(lean) < 0.25 : favoursHome === (side === "H");
    out.push({ text: favoursHome ? homeText : awayText, forPick, weight });
  };

  const elo = c.home.elo - c.away.elo;
  add(elo / 100, Math.abs(elo) / 100, `${home} stronger rating (+${elo})`, `${away} stronger rating (+${-elo})`);

  const pts = (f: Result[]) => f.reduce((s, r) => s + (r === "W" ? 3 : r === "D" ? 1 : 0), 0);
  const form = pts(c.home.form) - pts(c.away.form);
  if (form) add(form / 5, Math.abs(form) / 5, `${home} in better form (+${form} pts, last 5)`, `${away} in better form (+${-form} pts, last 5)`);

  const record = (team: string, atHome: boolean) => {
    const games = teamGames(a, league, team).filter((m) => m.season === a.season && (atHome ? m.home : m.away) === team);
    const wins = games.filter((m) => view(m, team).result === "W").length;
    return { wins, n: games.length, rate: games.length ? wins / games.length : 0.33 };
  };
  const hr = record(home, true);
  const ar = record(away, false);
  add(hr.rate - ar.rate, Math.abs(hr.rate - ar.rate) * 2,
    `${home} won ${hr.wins} of ${hr.n} at home`, `${away} won ${ar.wins} of ${ar.n} away`);

  const def = c.away.conceded - c.home.conceded;
  if (def) add(def / 8, Math.abs(def) / 10, `${home} tighter defence (${c.home.conceded} conceded)`, `${away} tighter defence (${c.away.conceded} conceded)`);

  const [lh, la] = p.lambdas;
  add(lh - la, Math.abs(lh - la), `${home} expected to create more (${lh.toFixed(1)} xG)`, `${away} expected to create more (${la.toFixed(1)} xG)`);

  const absent = (team: string) => a.players.filter((x) => x.team === team && x.status !== "a" && x.status !== "u" && x.minutes > 300).length;
  if (league === "E0") {
    const diff = absent(away) - absent(home);
    if (diff) add(diff / 2, Math.abs(diff) / 3, `${away} have ${absent(away)} regulars doubtful or out`, `${home} have ${absent(home)} regulars doubtful or out`);
  }

  return out.sort((x, y) => Number(y.forPick) - Number(x.forPick) || y.weight - x.weight).slice(0, 5);
}

/** The most likely exact score that agrees with the predicted result. */
export function predictedScore(p: Prediction): { h: number; a: number; prob: number } {
  let best = { h: 0, a: 0, prob: -1 };
  p.matrix.forEach((row, h) =>
    row.forEach((prob, w) => {
      const result = h > w ? "H" : h === w ? "D" : "A";
      if (result === p.pick && prob > best.prob) best = { h, a: w, prob };
    }),
  );
  return best;
}

export function confidenceLabel(p: Prediction): "High" | "Medium" | "Low" {
  if (p.confidence >= 0.6 && p.agreement >= 0.8) return "High";
  return p.confidence >= 0.45 ? "Medium" : "Low";
}

/** Running hit rate across the walk-forward backtest, oldest first. */
export function accuracySeries(a: Analysis, points = 60): number[] {
  const rows = [...a.settled].reverse();
  let wins = 0;
  const all = rows.map((r, i) => (wins += r.win ? 1 : 0) / (i + 1));
  const usable = all.slice(Math.min(100, Math.floor(all.length / 4)));
  const step = Math.max(1, Math.floor(usable.length / points));
  return usable.filter((_, i) => i % step === 0 || i === usable.length - 1);
}
