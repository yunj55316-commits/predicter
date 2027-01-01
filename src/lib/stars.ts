import type { Player } from "./sync";

/** A side's biggest available goal contributors, where player data exists (Premier League). */
export const starNames = (players: Player[], team: string) =>
  players
    .filter((p) => p.team === team && p.status === "a")
    .sort((a, b) => b.goals + b.xg + b.assists / 2 - (a.goals + a.xg + a.assists / 2))
    .slice(0, 4)
    .map((p) => p.name);
