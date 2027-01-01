import type { Settled } from "./data";

export function summarise(rows: Settled[]) {
  const n = rows.length;
  const wins = rows.filter((r) => r.win).length;
  const fav = rows.filter((r) => r.fav !== null);
  const bets = rows.filter((r) => r.value);
  const profit = bets.reduce((s, r) => s + r.value!.profit, 0);
  return {
    n,
    wins,
    hit: n ? wins / n : 0,
    favHit: fav.length ? fav.filter((r) => r.fav).length / fav.length : 0,
    brier: n ? rows.reduce((s, r) => s + r.brier, 0) / n : 0,
    bets: bets.length,
    betWins: bets.filter((r) => r.value!.profit > 0).length,
    profit,
    roi: bets.length ? profit / bets.length : 0,
  };
}
