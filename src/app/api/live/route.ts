import { db } from "@/db";
import { fixtures } from "@/db/schema";
import { findEvent, getBoard, getSummary, SLUGS, type LiveMatch } from "@/lib/espn";
import { eq } from "drizzle-orm";
import { getAnalysis } from "@/lib/data";
import { withForecasts } from "@/lib/forecast";

export const dynamic = "force-dynamic";

const TOP = ["E0", "SP1", "I1", "D1", "F1"];

/**
 * ?league=E0            scoreboard for one league
 * ?fixture=<id>         events for one fixture, plus other top-league matches
 */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const league = params.get("league");
  try {
    if (league) {
      if (!Object.hasOwn(SLUGS, league)) return Response.json({ error: "Unknown league" }, { status: 400 });
      const board = await getBoard(league);
      const matches = await getAnalysis().then((a) => withForecasts(a, league, board)).catch(() => board);
      return Response.json({ matches });
    }
    const id = params.get("fixture");
    const [fixture] = id ? await db.select().from(fixtures).where(eq(fixtures.id, id)) : [];
    const [match, boards] = await Promise.all([
      fixture ? findEvent(fixture.league, fixture.home, fixture.away, fixture.kickoff) : null,
      Promise.all(TOP.map((code) => getBoard(code).catch((): LiveMatch[] => []))),
    ]);
    const extra = fixture && match ? await getSummary(fixture.league, match.id).catch(() => null) : null;
    return Response.json({ match, extra, others: boards.flat() });
  } catch (e) {
    console.error("Live feed failed", e);
    return Response.json({ error: "Live feed unavailable" }, { status: 502 });
  }
}
