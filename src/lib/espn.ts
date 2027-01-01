import type { MatchEvent, Odds, StatMap } from "@/db/schema";
import type { matches } from "@/db/schema";
import { leagueName } from "./leagues";

export const ESPN = "https://site.api.espn.com/apis/site/v2/sports/soccer";

export async function getJson(url: string): Promise<any> {
  const res = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`ESPN ${res.status} for ${url}`);
  return res.json();
}

const num = (v: unknown): number | undefined => {
  if (v === undefined || v === null || v === "") return undefined;
  if (v === "EVEN") return 100;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};

function statMap(list: any[] | undefined): StatMap | null {
  if (!list?.length) return null;
  const out: StatMap = {};
  for (const s of list) {
    const v = num(s.displayValue);
    if (v !== undefined) out[s.name] = v;
  }
  return Object.keys(out).length ? out : null;
}

function parseOdds(o: any): Odds | null {
  if (!o) return null;
  const home = num(o.moneyline?.home?.close?.odds) ?? num(o.homeTeamOdds?.moneyLine);
  const away = num(o.moneyline?.away?.close?.odds) ?? num(o.awayTeamOdds?.moneyLine);
  const draw = num(o.drawOdds?.moneyLine) ?? num(o.moneyline?.draw?.close?.odds);
  if (home === undefined && o.overUnder === undefined) return null;
  return { home, draw, away, overUnder: num(o.overUnder), provider: o.provider?.name };
}

export type MatchInsert = typeof matches.$inferInsert;

export function parseEvent(ev: any, league: string): MatchInsert | null {
  const c = ev.competitions?.[0];
  const home = c?.competitors?.find((x: any) => x.homeAway === "home");
  const away = c?.competitors?.find((x: any) => x.homeAway === "away");
  if (!home?.team?.id || !away?.team?.id) return null;

  const type = ev.status?.type ?? c.status?.type ?? {};
  let state: string = type.state ?? "pre";
  if (state === "post" && !type.completed) state = "off"; // postponed / cancelled
  const played = state === "post" || state === "in";

  const events: MatchEvent[] = [];
  for (const d of c.details ?? []) {
    if (d.shootout) continue;
    const kind = d.scoringPlay ? "goal" : d.redCard ? "red" : d.yellowCard ? "yellow" : null;
    if (!kind) continue;
    events.push({
      min: Math.round((d.clock?.value ?? 0) / 60),
      clock: d.clock?.displayValue ?? "",
      team: String(d.team?.id ?? ""),
      kind,
      player: d.athletesInvolved?.[0]?.displayName ?? "",
      penalty: d.penaltyKick || undefined,
      ownGoal: d.ownGoal || undefined,
    });
  }

  // The scoreboard has no card totals, so count them from the timeline.
  const withCards = (stats: StatMap | null, teamId: unknown) => {
    if (!stats) return null;
    const mine = events.filter((e) => e.team === String(teamId));
    return { ...stats, yellowCards: mine.filter((e) => e.kind === "yellow").length, redCards: mine.filter((e) => e.kind === "red").length };
  };

  const color = (t: any) => (t.color ? `#${t.color}` : null);

  return {
    id: String(ev.id),
    league,
    competition: league === "other" ? (c.altGameNote ?? "Other competition") : leagueName(league),
    date: new Date(ev.date),
    state,
    statusText: type.shortDetail ?? type.description ?? "",
    homeId: String(home.team.id),
    awayId: String(away.team.id),
    homeName: home.team.displayName,
    awayName: away.team.displayName,
    homeLogo: home.team.logo ?? null,
    awayLogo: away.team.logo ?? null,
    homeColor: color(home.team),
    awayColor: color(away.team),
    homeGoals: played ? (num(home.score) ?? null) : null,
    awayGoals: played ? (num(away.score) ?? null) : null,
    venue: c.venue?.fullName ?? ev.venue?.displayName ?? null,
    neutral: Boolean(c.neutralSite),
    homeStats: played ? withCards(statMap(home.statistics), home.team.id) : null,
    awayStats: played ? withCards(statMap(away.statistics), away.team.id) : null,
    events: played ? events : null,
    odds: parseOdds(c.odds?.[0]),
    updatedAt: new Date(),
  };
}
