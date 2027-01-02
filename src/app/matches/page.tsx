import { AutoRefresh } from "@/components/AutoRefresh";
import { toCard } from "@/components/MatchCard";
import { MatchExplorer } from "@/components/MatchExplorer";
import { Empty, PageTitle } from "@/components/ui";
import { getAnalysis } from "@/lib/data";

export default async function MatchesPage() {
  const a = await getAnalysis();
  return (
    <>
      <AutoRefresh seconds={120} />
      <PageTitle kicker="Upcoming" title="Every match, predicted" sub="Tap a match for the full breakdown: reasoning, scoreline chart, odds comparison and team stats." />
      {a.predictions.length ? <MatchExplorer cards={a.predictions.map(toCard)} /> : <Empty text="No upcoming fixtures available yet." />}
    </>
  );
}
