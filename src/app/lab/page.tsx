import { LabForm } from "@/components/LabForm";
import { MatchAnalysis } from "@/components/MatchAnalysis";
import { Empty, PageTitle } from "@/components/ui";
import { getAnalysis, leagueTeams, predictPair } from "@/lib/data";
import { LEAGUES } from "@/lib/leagues";

export default async function LabPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const a = await getAnalysis();
  const teams = Object.fromEntries(LEAGUES.map((l) => [l.code, leagueTeams(a, l.code)]));
  const league = q.league && teams[q.league]?.length ? q.league : "E0";
  const list = teams[league] ?? [];
  const home = q.home && list.includes(q.home) ? q.home : list[0];
  const away = q.away && list.includes(q.away) && q.away !== home ? q.away : list.find((t) => t !== home);
  return (
    <>
      <PageTitle kicker="Match lab" title="Simulate any matchup" sub="Pick two teams from the same league. No bookmaker prices exist for made-up fixtures, so this is the model on its own." />
      {home && away ? (
        <>
          <LabForm key={`${league}${home}${away}`} teams={teams} league={league} home={home} away={away} />
          <MatchAnalysis
            key={`${home}-${away}`} a={a}
            p={predictPair(a.fits.get(league)!, { id: "lab", league, home, away, kickoff: new Date(), referee: null, odds: {} })}
          />
        </>
      ) : <Empty text="No team data yet." />}
    </>
  );
}
