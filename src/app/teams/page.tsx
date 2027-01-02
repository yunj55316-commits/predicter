import { TeamSearch, type TeamCard } from "@/components/TeamSearch";
import { PageTitle } from "@/components/ui";
import { getAnalysis } from "@/lib/data";
import { teamKey } from "@/lib/engines";
import { getTeamBook, type TeamBook } from "@/lib/espn";
import { leagueTable } from "@/lib/insights";
import { LEAGUES } from "@/lib/leagues";

export default async function TeamsPage() {
  const a = await getAnalysis();
  const book = await getTeamBook().catch((): TeamBook => ({}));
  const teams: TeamCard[] = LEAGUES.flatMap((l) =>
    leagueTable(a, l.code).flatMap((r) => {
      const id = book[r.team]?.espnId;
      if (!id) return [];
      const s = a.fits.get(l.code)?.teams.get(r.team);
      return [{
        league: l.code, leagueName: l.name, id, name: r.team, rank: r.pos, pts: r.pts, p: r.p,
        rating: Math.round(a.elo.rating.get(teamKey(l.code, r.team)) ?? 1500),
        attack: s?.att ?? 1, defence: s?.def ?? 1,
      }];
    }),
  );
  return (
    <>
      <PageTitle kicker="Team scanner" title="Scan every club" sub="All clubs across 22 leagues, rated by the engines. Open one for its squad, player stats and upcoming predictions." />
      <TeamSearch teams={teams} />
    </>
  );
}
