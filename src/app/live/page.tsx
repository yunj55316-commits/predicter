import { connection } from "next/server";
import { LiveBoard } from "@/components/LiveBoard";
import { PageTitle } from "@/components/ui";
import { getBoard, type LiveMatch } from "@/lib/espn";
import { LEAGUES } from "@/lib/leagues";
import { getAnalysis } from "@/lib/data";
import { withForecasts } from "@/lib/forecast";

export default async function LivePage() {
  await connection();
  const a = await getAnalysis();
  const leagues = await Promise.all(
    LEAGUES.map(async ({ code, name }) => ({
      code,
      name,
      matches: await getBoard(code).then((b) => withForecasts(a, code, b)).catch((): LiveMatch[] => []),
    })),
  );
  return (
    <>
      <PageTitle kicker="Live scores" title="Every goal as it happens" sub="Scores, cards and scorers from ESPN's public feed. This page checks for updates every 30 seconds and re-estimates each result as the clock, score and red cards change." />
      <LiveBoard leagues={leagues} />
    </>
  );
}
