import { connection } from "next/server";
import { LiveBoard } from "@/components/LiveBoard";
import { PageTitle } from "@/components/ui";
import { getBoard, type LiveMatch } from "@/lib/espn";
import { LEAGUE_MAP } from "@/lib/leagues";

export default async function LivePage() {
  await connection();
  const codes = ["E0", "SP1", "I1", "D1", "F1", "E1", "N1", "P1", "SC0"];
  const leagues = await Promise.all(
    codes.map(async (code) => ({ code, name: LEAGUE_MAP[code].name, matches: await getBoard(code).catch((): LiveMatch[] => []) })),
  );
  return (
    <>
      <PageTitle kicker="Live scores" title="Every goal as it happens" sub="Scores, cards and scorers from ESPN's public feed. This page checks for updates every 30 seconds." />
      <LiveBoard leagues={leagues} />
    </>
  );
}
