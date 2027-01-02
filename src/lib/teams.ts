/** Live league tables, squads and player stats from ESPN, with results-based fallbacks. */
import type { Analysis } from "./data";
import { cached, getBoard, getJson, getTeamBook, SLUGS, type TeamBook } from "./espn";
import { leagueTable, recentForm, type Result } from "./insights";
import { seasonCodes } from "./sync";

const API = "https://site.api.espn.com/apis";

export type Standing = {
  rank: number; espnId: string | null; name: string; team: string | null; logo: string | null;
  p: number; w: number; d: number; l: number; gf: number; ga: number; gd: number; pts: number;
  form: Result[]; note: string | null; noteColor: string | null; playing: string | null;
};
export type TableGroup = { name: string; rows: Standing[] };
export type LiveTable = { source: "espn" | "results"; fetchedAt: string; groups: TableGroup[] };

type EspnStandings = {
  children?: {
    name: string;
    standings: {
      season?: number;
      entries: {
        team: { id: string; displayName: string; logos?: { href: string }[] };
        note?: { color?: string; description?: string };
        stats: { name: string; value?: number }[];
      }[];
    };
  }[];
};

/** Our team name for an ESPN team id. */
export function namesById(book: TeamBook): Map<string, string> {
  return new Map(Object.entries(book).map(([name, t]) => [t.espnId, name]));
}

const seasonStart = () => 2000 + Number(seasonCodes()[1].slice(0, 2));

function espnStandings(code: string) {
  return cached(`table:${code}`, 45_000, () => getJson<EspnStandings>(`${API}/v2/sports/soccer/${SLUGS[code]}/standings`));
}

export async function liveTable(a: Analysis, code: string): Promise<LiveTable> {
  const [book, feed, board] = await Promise.all([
    getTeamBook().catch((): TeamBook => ({})),
    espnStandings(code).catch(() => null),
    getBoard(code).catch(() => []),
  ]);
  const ours = namesById(book);
  const playing = new Map<string, string>();
  for (const m of board)
    if (m.state === "in") {
      playing.set(m.home.id, `${m.home.score}-${m.away.score}`);
      playing.set(m.away.id, `${m.away.score}-${m.home.score}`);
    }
  const fetchedAt = new Date().toISOString();
  const current = feed?.children?.filter((c) => c.standings.season === seasonStart() && c.standings.entries.length) ?? [];
  if (current.length) {
    return {
      source: "espn",
      fetchedAt,
      groups: current.map((c) => ({
        name: c.name,
        rows: c.standings.entries
          .map((e) => {
            const s = (n: string) => e.stats.find((x) => x.name === n)?.value ?? 0;
            const team = ours.get(e.team.id) ?? null;
            return {
              rank: s("rank"), espnId: e.team.id, name: e.team.displayName, team,
              logo: e.team.logos?.[0]?.href ?? null,
              p: s("gamesPlayed"), w: s("wins"), d: s("ties"), l: s("losses"),
              gf: s("pointsFor"), ga: s("pointsAgainst"), gd: s("pointDifferential"), pts: s("points"),
              form: team ? recentForm(a, code, team) : [],
              note: e.note?.description ?? null, noteColor: e.note?.color ?? null,
              playing: playing.get(e.team.id) ?? null,
            };
          })
          .sort((x, y) => x.rank - y.rank),
      })),
    };
  }
  return {
    source: "results",
    fetchedAt,
    groups: [{
      name: "",
      rows: leagueTable(a, code).map((r) => {
        const id = book[r.team]?.espnId ?? null;
        return {
          rank: r.pos, espnId: id, name: r.team, team: r.team, logo: book[r.team]?.logo ?? null,
          p: r.p, gf: r.gf, ga: r.ga, gd: r.gd, pts: r.pts,
          ...record(a, code, r.team, "all"),
          form: recentForm(a, code, r.team), note: null, noteColor: null,
          playing: id ? (playing.get(id) ?? null) : null,
        };
      }),
    }],
  };
}

function record(a: Analysis, code: string, team: string, venue: "all" | "home" | "away") {
  const out = { w: 0, d: 0, l: 0 };
  for (const m of a.matches) {
    if (m.league !== code || m.season !== a.season) continue;
    const home = m.home === team;
    if (!home && m.away !== team) continue;
    if ((venue === "home" && !home) || (venue === "away" && home)) continue;
    const diff = (m.hg - m.ag) * (home ? 1 : -1);
    out[diff > 0 ? "w" : diff < 0 ? "l" : "d"]++;
  }
  return out;
}

export type Split = { team: string; p: number; w: number; d: number; l: number; gf: number; ga: number; pts: number };

/** Home-only or away-only table built from results. */
export function splitTable(a: Analysis, code: string, venue: "home" | "away"): Split[] {
  const rows = new Map<string, Split>();
  for (const m of a.matches) {
    if (m.league !== code || m.season !== a.season) continue;
    const team = venue === "home" ? m.home : m.away;
    let r = rows.get(team);
    if (!r) rows.set(team, (r = { team, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }));
    const gf = venue === "home" ? m.hg : m.ag;
    const ga = venue === "home" ? m.ag : m.hg;
    r.p++;
    r.gf += gf;
    r.ga += ga;
    if (gf > ga) { r.w++; r.pts += 3; }
    else if (gf === ga) { r.d++; r.pts++; }
    else r.l++;
  }
  return [...rows.values()].sort((x, y) => y.pts - x.pts || y.gf - y.ga - (x.gf - x.ga) || y.gf - x.gf);
}

/* ---------------- squads and players ---------------- */

export type SquadPlayer = {
  id: string; name: string; teamId: string; team: string; pos: "GK" | "DEF" | "MID" | "FWD" | "?";
  jersey: string; age: number | null; nation: string; injury: string | null;
  apps: number; subs: number; goals: number; assists: number; shots: number; sot: number;
  yellows: number; reds: number; fouls: number; saves: number; conceded: number;
};
export type Squad = { teamName: string; players: SquadPlayer[] };

type Roster = {
  team?: { displayName: string };
  athletes?: {
    id: string; displayName: string; jersey?: string; age?: number; citizenship?: string;
    position?: { abbreviation?: string };
    injuries?: { status?: string }[];
    statistics?: { splits?: { categories?: { stats: { name: string; value?: number }[] }[] } };
  }[];
};

const POS: Record<string, SquadPlayer["pos"]> = { G: "GK", D: "DEF", M: "MID", F: "FWD" };

export function getSquad(code: string, teamId: string): Promise<Squad> {
  return cached(`squad:${code}:${teamId}`, 15 * 60_000, async () => {
    const j = await getJson<Roster>(`${API}/site/v2/sports/soccer/${SLUGS[code]}/teams/${teamId}/roster`);
    const teamName = j.team?.displayName ?? "";
    return {
      teamName,
      players: (j.athletes ?? []).map((p) => {
        const stats = new Map(p.statistics?.splits?.categories?.flatMap((c) => c.stats.map((s) => [s.name, s.value ?? 0] as const)));
        const n = (k: string) => stats.get(k) ?? 0;
        return {
          id: p.id, name: p.displayName, teamId, team: teamName,
          pos: POS[p.position?.abbreviation ?? ""] ?? "?",
          jersey: p.jersey ?? "", age: p.age ?? null, nation: p.citizenship ?? "",
          injury: p.injuries?.[0]?.status ?? null,
          apps: n("appearances"), subs: n("subIns"), goals: n("totalGoals"), assists: n("goalAssists"),
          shots: n("totalShots"), sot: n("shotsOnTarget"), yellows: n("yellowCards"), reds: n("redCards"),
          fouls: n("foulsCommitted"), saves: n("saves"), conceded: n("goalsConceded"),
        };
      }),
    };
  });
}

export type LeagueTeam = { id: string; name: string; logo: string | null };

/** Clubs in a league this season, from the live table. */
export async function leagueClubs(a: Analysis, code: string): Promise<LeagueTeam[]> {
  const table = await liveTable(a, code);
  return table.groups
    .flatMap((g) => g.rows)
    .filter((r) => r.espnId)
    .map((r) => ({ id: r.espnId!, name: r.name, logo: r.logo }));
}

/** Every squad in a league, a few requests at a time. */
export async function leaguePlayers(a: Analysis, code: string): Promise<{ players: SquadPlayer[]; teams: number; failed: number }> {
  const clubs = await leagueClubs(a, code);
  const queue = [...clubs];
  const players: SquadPlayer[] = [];
  let failed = 0;
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      for (let club = queue.shift(); club; club = queue.shift()) {
        try {
          players.push(...(await getSquad(code, club.id)).players);
        } catch {
          failed++;
        }
      }
    }),
  );
  return { players, teams: clubs.length - failed, failed };
}
