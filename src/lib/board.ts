import type { BoardMatch } from "@/components/MatchBoard";
import type { Match } from "./data";
import type { Prediction } from "./engine";

export function toBoard({ match: m, prediction: p }: { match: Match; prediction: Prediction }): BoardMatch {
  return {
    id: m.id,
    date: m.date.toISOString(),
    league: m.league,
    competition: m.competition,
    state: m.state,
    status: m.statusText,
    home: m.homeName,
    away: m.awayName,
    homeLogo: m.homeLogo,
    awayLogo: m.awayLogo,
    score: m.homeGoals !== null && m.awayGoals !== null ? `${m.homeGoals}-${m.awayGoals}` : null,
    p: p.probs,
    pick: p.pick === "home" ? "1" : p.pick === "away" ? "2" : "X",
    tip: `${p.topScores[0].score} likely`,
    confidence: p.confidence,
    over25: p.over25,
    btts: p.btts,
    thin: Math.min(...p.sample) < 4,
  };
}
