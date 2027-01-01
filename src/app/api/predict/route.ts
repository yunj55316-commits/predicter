import { getAnalysis, leagueTeams, predictPair } from "@/lib/data";
import { markets } from "@/lib/sim";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { league?: string; home_team?: string; away_team?: string } | null;
  const a = await getAnalysis();
  const league = body?.league ?? "E0";
  const fit = a.fits.get(league);
  const teams = fit ? leagueTeams(a, league) : [];
  const home = body?.home_team;
  const away = body?.away_team;
  if (!fit || !home || !away || home === away || !teams.includes(home) || !teams.includes(away)) {
    return Response.json({ error: "Provide a league code and two different teams from it", teams }, { status: 400 });
  }
  const p = predictPair(a, { id: "api", league, home, away, kickoff: new Date(), referee: null, odds: {} });
  return Response.json({
    home_team: home,
    away_team: away,
    home_win: p.ours.H,
    draw: p.ours.D,
    away_win: p.ours.A,
    expected_home_goals: p.score.lh,
    expected_away_goals: p.score.la,
    most_likely_score: p.likely,
    engines: p.engines,
    engine_agreement: p.agreement,
    markets: markets(p.matrix, p.lambdas[0], p.lambdas[1], home, away),
  });
}
