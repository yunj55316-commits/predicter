import { getAnalysis } from "@/lib/data";
import { SLUGS } from "@/lib/espn";
import { liveTable } from "@/lib/teams";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const league = new URL(req.url).searchParams.get("league") ?? "";
  if (!Object.hasOwn(SLUGS, league)) return Response.json({ error: "Unknown league" }, { status: 400 });
  try {
    return Response.json(await liveTable(await getAnalysis(), league));
  } catch (e) {
    console.error("Standings failed", e);
    return Response.json({ error: "Table unavailable" }, { status: 502 });
  }
}
