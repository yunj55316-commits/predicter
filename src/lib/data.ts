import { and, asc, desc, eq, gte, lt, or, inArray } from "drizzle-orm";
import { db } from "@/db";
import { matches, type Odds, type StatMap } from "@/db/schema";
import { syncState } from "./sync";

export type Match = typeof matches.$inferSelect;
/** Slim row used by the engines (no event timeline). */
export type Result = {
  id: string;
  league: string;
  date: Date;
  homeId: string;
  awayId: string;
  homeName: string;
  awayName: string;
  homeGoals: number;
  awayGoals: number;
  neutral: boolean;
  homeStats: StatMap | null;
  awayStats: StatMap | null;
  odds: Odds | null;
};

type Cache = { at: number; version: number; rows: Result[] };
const g = globalThis as typeof globalThis & { __results?: Cache };

export async function getResults(): Promise<Result[]> {
  const c = g.__results;
  if (c && c.version === syncState.version && Date.now() - c.at < 120_000 && c.rows.length) return c.rows;
  const rows = await db
    .select({
      id: matches.id,
      league: matches.league,
      date: matches.date,
      homeId: matches.homeId,
      awayId: matches.awayId,
      homeName: matches.homeName,
      awayName: matches.awayName,
      homeGoals: matches.homeGoals,
      awayGoals: matches.awayGoals,
      neutral: matches.neutral,
      homeStats: matches.homeStats,
      awayStats: matches.awayStats,
      odds: matches.odds,
    })
    .from(matches)
    .where(eq(matches.state, "post"))
    .orderBy(asc(matches.date));
  const clean = rows.filter((r): r is Result => r.homeGoals !== null && r.awayGoals !== null);
  g.__results = { at: Date.now(), version: syncState.version, rows: clean };
  return clean;
}

export async function getMatchesBetween(from: Date, to: Date) {
  return db
    .select()
    .from(matches)
    .where(and(gte(matches.date, from), lt(matches.date, to)))
    .orderBy(asc(matches.date));
}

export async function getMatch(id: string) {
  const [m] = await db.select().from(matches).where(eq(matches.id, id)).limit(1);
  return m ?? null;
}

export async function getTeamMatches(teamId: string, limit = 60) {
  return db
    .select()
    .from(matches)
    .where(and(or(eq(matches.homeId, teamId), eq(matches.awayId, teamId)), inArray(matches.state, ["post", "in", "pre"])))
    .orderBy(desc(matches.date))
    .limit(limit);
}
