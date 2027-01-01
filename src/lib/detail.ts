import { eq } from "drizzle-orm";
import { db } from "@/db";
import { apiCache } from "@/db/schema";
import { ESPN, getJson } from "./espn";

async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T | null> {
  const [hit] = await db.select().from(apiCache).where(eq(apiCache.key, key)).limit(1);
  if (hit && Date.now() - hit.fetchedAt.getTime() < ttlMs) return hit.data as T;
  try {
    const data = await load();
    await db
      .insert(apiCache)
      .values({ key, data: data as object, fetchedAt: new Date() })
      .onConflictDoUpdate({ target: apiCache.key, set: { data: data as object, fetchedAt: new Date() } });
    return data;
  } catch (e) {
    console.warn("[detail]", key, e instanceof Error ? e.message : e);
    return (hit?.data as T) ?? null;
  }
}

export type LineupPlayer = { name: string; jersey: string; pos: string; place: number; starter: boolean };
export type Lineup = { teamId: string; formation: string | null; players: LineupPlayer[] };
export type H2H = { id: string; date: string; home: string; away: string; score: string };
export type Summary = {
  lineups: Lineup[];
  h2h: H2H[];
  news: { headline: string; url: string | null }[];
  attendance: number | null;
};

const slugFor = (league: string) => (league === "other" ? "all" : league);

export function getSummary(league: string, id: string, live: boolean) {
  return cached<Summary>(`summary:${id}`, live ? 60_000 : 30 * 60_000, async () => {
    const j = await getJson(`${ESPN}/${slugFor(league)}/summary?event=${id}`);
    const lineups: Lineup[] = (j.rosters ?? [])
      .filter((r: any) => r.roster?.length)
      .map((r: any) => ({
        teamId: String(r.team?.id),
        formation: r.formation ?? null,
        players: r.roster.map((p: any) => ({
          name: p.athlete?.displayName ?? "Unknown",
          jersey: p.jersey ?? "",
          pos: p.position?.abbreviation ?? "",
          place: Number(p.formationPlace ?? 0),
          starter: Boolean(p.starter),
        })),
      }));
    const series = (j.seasonseries ?? []).find((s: any) => s.type === "head-to-head") ?? j.seasonseries?.[0];
    const h2h: H2H[] = (series?.events ?? [])
      .filter((e: any) => e.statusType?.completed && String(e.id) !== id)
      .slice(0, 8)
      .map((e: any) => {
        const h = e.competitors?.find((c: any) => c.homeAway === "home");
        const a = e.competitors?.find((c: any) => c.homeAway === "away");
        return { id: String(e.id), date: e.date, home: h?.team?.displayName ?? "", away: a?.team?.displayName ?? "", score: `${h?.score ?? "-"}-${a?.score ?? "-"}` };
      });
    const news = (j.news?.articles ?? []).slice(0, 5).map((a: any) => ({ headline: a.headline, url: a.links?.web?.href ?? null }));
    return { lineups, h2h, news, attendance: j.gameInfo?.attendance ?? null };
  });
}

export type SquadPlayer = { name: string; jersey: string; pos: string; age: number | null; country: string; injury: string | null; apps: number; goals: number; assists: number };

export function getSquad(league: string, teamId: string) {
  return cached<SquadPlayer[]>(`squad:${league}:${teamId}`, 6 * 3600_000, async () => {
    const j = await getJson(`${ESPN}/${slugFor(league)}/teams/${teamId}/roster`);
    return (j.athletes ?? []).map((a: any) => {
      const stat = (name: string) => {
        for (const c of a.statistics?.splits?.categories ?? []) {
          const s = c.stats?.find((x: any) => x.name === name);
          if (s) return Number(s.value) || 0;
        }
        return 0;
      };
      const inj = a.injuries?.[0];
      return {
        name: a.displayName,
        jersey: a.jersey ?? "",
        pos: a.position?.abbreviation ?? "",
        age: a.age ?? null,
        country: a.citizenship ?? "",
        injury: inj ? (inj.status ?? inj.type?.description ?? "Injured") : null,
        apps: stat("appearances"),
        goals: stat("totalGoals"),
        assists: stat("goalAssists"),
      };
    });
  });
}
