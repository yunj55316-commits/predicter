/** Adds the model's view to live scoreboard matches, including an in-play estimate. */
import { predictPair, type Analysis, type Prediction } from "./data";
import { getTeamBook, type LiveMatch, type TeamBook } from "./espn";
import { resultFrom } from "./sim";
import { namesById } from "./teams";

/** Prediction for a pairing, using stored bookmaker prices when we have that fixture. */
export function forecastFor(a: Analysis, league: string, home: string, away: string, date: string): Prediction {
  const listed = a.predictions.find(
    (p) => p.fixture.league === league && p.fixture.home === home && p.fixture.away === away &&
      Math.abs(p.fixture.kickoff.getTime() - Date.parse(date)) < 2 * 86_400_000,
  );
  return listed ?? predictPair(a, { id: `live-${league}-${home}-${away}`, league, home, away, kickoff: new Date(date), referee: null, odds: {} });
}

export async function withForecasts(a: Analysis, code: string, board: LiveMatch[]): Promise<LiveMatch[]> {
  const ours = namesById(await getTeamBook().catch((): TeamBook => ({})));
  if (!a.fits.has(code)) return board;
  return board.map((m) => {
    const home = ours.get(m.home.id);
    const away = ours.get(m.away.id);
    if (!home || !away || m.state === "post") return m;
    const p = forecastFor(a, code, home, away, m.date);
    if (m.state === "pre") return { ...m, forecast: { H: p.ours.H, D: p.ours.D, A: p.ours.A, live: false } };

    // in play: goals still expected in the time left, adjusted for red cards
    const minute = m.clock === "HT" ? 45 : parseInt(m.clock, 10) || 0;
    const left = Math.max(0.04, (95 - Math.min(minute, 95)) / 95);
    const reds = (side: "home" | "away") => m.events.filter((e) => e.kind === "red" && e.side === side).length;
    const lh = p.lambdas[0] * left * Math.pow(0.67, reds("home")) * Math.pow(1.2, reds("away"));
    const la = p.lambdas[1] * left * Math.pow(0.67, reds("away")) * Math.pow(1.2, reds("home"));
    return { ...m, forecast: { ...resultFrom(lh, la, m.home.score, m.away.score), live: true } };
  });
}
