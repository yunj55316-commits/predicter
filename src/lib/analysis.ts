import type { Match, Result } from "./data";
import { LEAGUE_MAP, leagueName } from "./leagues";

const CALENDAR_YEAR = new Set(["bra.1", "arg.1", "usa.1", "col.1", "chn.1"]);
const DAY = 86400_000;

export function seasonStart(league: string, now = new Date()) {
  const y = now.getUTCFullYear(), m = now.getUTCMonth();
  if (CALENDAR_YEAR.has(league)) return new Date(Date.UTC(m < 2 ? y - 1 : y, 0, 1));
  return new Date(Date.UTC(m >= 6 ? y : y - 1, 6, 1));
}

export type TableRow = {
  id: string;
  name: string;
  p: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  pts: number;
  form: string[];
};

export function standings(rows: Result[], league: string): TableRow[] {
  const from = seasonStart(league).getTime();
  const table = new Map<string, TableRow>();
  const get = (id: string, name: string) => {
    let t = table.get(id);
    if (!t) table.set(id, (t = { id, name, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] }));
    return t;
  };
  for (const r of rows) {
    if (r.league !== league || r.date.getTime() < from) continue;
    for (const [t, gf, ga] of [
      [get(r.homeId, r.homeName), r.homeGoals, r.awayGoals],
      [get(r.awayId, r.awayName), r.awayGoals, r.homeGoals],
    ] as const) {
      t.p++;
      t.gf += gf;
      t.ga += ga;
      const res = gf > ga ? "W" : gf === ga ? "D" : "L";
      if (res === "W") (t.w++, (t.pts += 3));
      else if (res === "D") (t.d++, t.pts++);
      else t.l++;
      t.form = [...t.form, res].slice(-5);
    }
  }
  return [...table.values()].sort((a, b) => b.pts - a.pts || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf);
}

export type Motivation = { score: number; label: string; reasons: string[]; position: number | null; restDays: number | null };

const RIVALS: [string, string][] = [
  ["Arsenal", "Tottenham Hotspur"], ["Liverpool", "Everton"], ["Manchester City", "Manchester United"], ["Liverpool", "Manchester United"],
  ["Real Madrid", "Barcelona"], ["Real Madrid", "Atlético Madrid"], ["Sevilla", "Real Betis"], ["AC Milan", "Internazionale"],
  ["AS Roma", "Lazio"], ["Juventus", "Torino"], ["Juventus", "Internazionale"], ["Borussia Dortmund", "Schalke 04"],
  ["Borussia Dortmund", "Bayern Munich"], ["Paris Saint-Germain", "Marseille"], ["Lyon", "Saint-Etienne"], ["Celtic", "Rangers"],
  ["Benfica", "FC Porto"], ["Benfica", "Sporting CP"], ["Ajax Amsterdam", "Feyenoord Rotterdam"], ["Galatasaray", "Fenerbahce"],
  ["Boca Juniors", "River Plate"], ["Flamengo", "Fluminense"], ["Newcastle United", "Sunderland"], ["Aston Villa", "Birmingham City"],
  ["Leeds United", "Manchester United"], ["Chelsea", "Arsenal"], ["Chelsea", "Tottenham Hotspur"],
];

export function motivation(rows: Result[], match: Match, side: "home" | "away"): Motivation {
  const id = side === "home" ? match.homeId : match.awayId;
  const name = side === "home" ? match.homeName : match.awayName;
  const opp = side === "home" ? match.awayName : match.homeName;
  const oppId = side === "home" ? match.awayId : match.homeId;
  const kickoff = match.date.getTime();
  const past = rows.filter((r) => r.date.getTime() < kickoff && (r.homeId === id || r.awayId === id));
  const result = (r: Result) => {
    const gf = r.homeId === id ? r.homeGoals : r.awayGoals, ga = r.homeId === id ? r.awayGoals : r.homeGoals;
    return gf > ga ? "W" : gf === ga ? "D" : "L";
  };

  let score = 50;
  const reasons: string[] = [];
  const add = (n: number, text: string) => {
    score += n;
    reasons.push(text);
  };

  const league = LEAGUE_MAP.get(match.league);
  let position: number | null = null;
  if (league?.table) {
    const table = standings(rows, match.league);
    const idx = table.findIndex((t) => t.id === id);
    if (idx >= 0 && table.length >= 8) {
      position = idx + 1;
      const me = table[idx];
      const gapTop = table[0].pts - me.pts;
      const dropLine = table[table.length - 3];
      if (idx === 0) add(20, `Leading the ${league.name} on ${me.pts} pts — a title to defend.`);
      else if (gapTop <= 6) add(18, `In the title race: ${gapTop} pts off top spot.`);
      else if (idx < 7 && me.pts >= table[3].pts - 6) add(12, `Chasing European places from position ${position}.`);
      if (idx >= table.length - 3) add(22, `Relegation zone (${position}/${table.length}) — every point is survival.`);
      else if (me.pts - dropLine.pts <= 5) add(14, `Only ${me.pts - dropLine.pts} pts above the drop zone.`);
      if (reasons.length === 0) add(-5, `Mid-table (${position}/${table.length}) with no immediate pressure.`);
    }
  } else if (match.league === "fifa.friendly") add(-18, "Friendly: expect rotation and lower intensity.");
  else add(14, `${leagueName(match.league, match.competition)} tie: cup or continental stakes.`);

  if (RIVALS.some(([a, b]) => (a === name && b === opp) || (b === name && a === opp))) add(18, `Rivalry fixture against ${opp}.`);

  const last5 = past.slice(-5).map(result);
  if (last5.length >= 3) {
    const recent = last5.slice(-3).join("");
    if (recent === "WWW") add(8, "Three straight wins — confidence is high.");
    if (recent === "LLL") add(8, "Three straight defeats — under pressure to respond.");
    else if (!last5.includes("W")) add(6, "No win in the recent run — needs a reaction.");
  }
  const meeting = [...past].reverse().find((r) => r.homeId === oppId || r.awayId === oppId);
  if (meeting && result(meeting) === "L") add(7, `Revenge angle: lost the last meeting ${meeting.homeGoals}-${meeting.awayGoals}.`);

  const prev = past.at(-1);
  const restDays = prev ? Math.floor((kickoff - prev.date.getTime()) / DAY) : null;
  const busy = past.filter((r) => kickoff - r.date.getTime() < 14 * DAY).length;
  if (restDays !== null && restDays <= 3) add(-6, `Short rest: only ${restDays} day(s) since the last game.`);
  if (busy >= 4) add(-4, `Fixture congestion: ${busy} matches in 14 days.`);
  if (restDays !== null && restDays >= 7 && restDays < 40) add(3, `Well rested (${restDays} days).`);

  score = Math.max(5, Math.min(99, score));
  const label = score >= 80 ? "Must-win" : score >= 65 ? "Highly motivated" : score >= 45 ? "Steady" : "Low stakes";
  if (!reasons.length) reasons.push("No strong motivational signals in the data.");
  return { score, label, reasons, position, restDays };
}

export type TeamGame = {
  id: string;
  date: Date;
  opponent: string;
  opponentId: string;
  venue: "H" | "A";
  competition: string;
  gf: number;
  ga: number;
  res: "W" | "D" | "L";
  shots?: number;
  sot?: number;
  possession?: number;
  corners?: number;
  fouls?: number;
  cards?: number;
};

export function teamScan(list: Match[], teamId: string) {
  const done = list.filter((m) => m.state === "post" && m.homeGoals !== null).sort((a, b) => a.date.getTime() - b.date.getTime());
  const games: TeamGame[] = done.map((m) => {
    const home = m.homeId === teamId;
    const gf = (home ? m.homeGoals : m.awayGoals)!, ga = (home ? m.awayGoals : m.homeGoals)!;
    const s = home ? m.homeStats : m.awayStats;
    return {
      id: m.id,
      date: m.date,
      opponent: home ? m.awayName : m.homeName,
      opponentId: home ? m.awayId : m.homeId,
      venue: home ? "H" : "A",
      competition: m.competition,
      gf,
      ga,
      res: gf > ga ? "W" : gf === ga ? "D" : "L",
      shots: s?.totalShots,
      sot: s?.shotsOnTarget,
      possession: s?.possessionPct,
      corners: s?.wonCorners,
      fouls: s?.foulsCommitted,
      cards: s?.yellowCards !== undefined ? s.yellowCards + (s.redCards ?? 0) : s && m.events ? m.events.filter((e) => e.team === teamId && e.kind !== "goal").length : undefined,
    };
  });

  const scored = Array(6).fill(0) as number[];
  const conceded = Array(6).fill(0) as number[];
  const scorers = new Map<string, number>();
  for (const m of done) {
    for (const e of m.events ?? []) {
      if (e.kind !== "goal") continue;
      const bucket = Math.min(5, Math.floor(Math.max(0, e.min - 1) / 15));
      if (e.team === teamId) {
        scored[bucket]++;
        if (e.player && !e.ownGoal) scorers.set(e.player, (scorers.get(e.player) ?? 0) + 1);
      } else conceded[bucket]++;
    }
  }

  const avg = (v: (number | undefined)[]) => {
    const x = v.filter((n): n is number => n !== undefined);
    return x.length ? x.reduce((a, b) => a + b, 0) / x.length : null;
  };
  const summary = (g: TeamGame[]) => ({
    n: g.length,
    w: g.filter((x) => x.res === "W").length,
    d: g.filter((x) => x.res === "D").length,
    l: g.filter((x) => x.res === "L").length,
    gf: avg(g.map((x) => x.gf)),
    ga: avg(g.map((x) => x.ga)),
    shots: avg(g.map((x) => x.shots)),
    sot: avg(g.map((x) => x.sot)),
    possession: avg(g.map((x) => x.possession)),
    corners: avg(g.map((x) => x.corners)),
    fouls: avg(g.map((x) => x.fouls)),
    cards: avg(g.map((x) => x.cards)),
    cleanSheet: g.length ? g.filter((x) => x.ga === 0).length / g.length : 0,
    btts: g.length ? g.filter((x) => x.gf && x.ga).length / g.length : 0,
    over25: g.length ? g.filter((x) => x.gf + x.ga > 2).length / g.length : 0,
  });

  const recent = games.slice(-15);
  return {
    games,
    all: summary(recent),
    home: summary(games.filter((x) => x.venue === "H").slice(-10)),
    away: summary(games.filter((x) => x.venue === "A").slice(-10)),
    scored,
    conceded,
    scorers: [...scorers].sort((a, b) => b[1] - a[1]).slice(0, 8),
  };
}

export type Scan = ReturnType<typeof teamScan>;

/** Six 0-100 axes for radar charts. */
export function radar(s: Scan["all"]) {
  const c = (v: number) => Math.max(4, Math.min(100, Math.round(v)));
  return [
    c(((s.gf ?? 0) / 2.5) * 100),
    c(100 - ((s.ga ?? 2.5) / 2.5) * 100),
    c(((s.sot ?? 0) / 7) * 100),
    c(((s.possession ?? 50) - 30) * 2.5),
    c(((s.corners ?? 0) / 8) * 100),
    c(s.n ? ((s.w * 3 + s.d) / (s.n * 3)) * 100 : 0),
  ];
}
export const RADAR_AXES = ["Attack", "Defence", "Accuracy", "Possession", "Corners", "Results"];

/** Request time, kept outside components so rendering stays pure. */
export const requestTime = () => Date.now();
