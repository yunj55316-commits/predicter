import { LeagueChips } from "@/components/LeagueChips";
import { LiveTable } from "@/components/LiveTable";
import { PageTitle } from "@/components/ui";
import { getAnalysis } from "@/lib/data";
import { LEAGUE_MAP } from "@/lib/leagues";
import { liveTable, splitTable } from "@/lib/teams";

export default async function TablesPage({ searchParams }: { searchParams: Promise<{ league?: string }> }) {
  const q = (await searchParams).league ?? "E0";
  const league = Object.hasOwn(LEAGUE_MAP, q) ? q : "E0";
  const a = await getAnalysis();
  const table = await liveTable(a, league);
  return (
    <>
      <PageTitle kicker="Live tables" title={`${LEAGUE_MAP[league].name} points table`} sub="Standings are checked every minute. Teams playing now carry their live score; points update when the source confirms the result." />
      <LeagueChips path="/tables" current={league} />
      <LiveTable key={league} league={league} initial={table} home={splitTable(a, league, "home")} away={splitTable(a, league, "away")} />
    </>
  );
}
