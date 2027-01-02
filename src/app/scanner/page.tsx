import { AutoRefresh } from "@/components/AutoRefresh";
import { MarketAnalysis } from "@/components/MarketAnalysis";
import { Scanner, type ScanRow } from "@/components/Scanner";
import { LocalTime } from "@/components/live";
import { Empty, PageTitle } from "@/components/ui";
import { getAnalysis } from "@/lib/data";
import { LEAGUE_MAP } from "@/lib/leagues";
import { MARKET_LABEL, oddsFor } from "@/lib/model";
import { summarise } from "@/lib/summary";

export default async function ScannerPage() {
  const a = await getAnalysis();
  const s = summarise(a.settled);
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const rows: ScanRow[] = a.predictions.filter((p) => p.fixture.kickoff.getTime() > now).flatMap((p) =>
    p.values.map((v) => ({
      id: p.fixture.id,
      match: `${p.fixture.home} v ${p.fixture.away}`,
      league: LEAGUE_MAP[p.fixture.league].name,
      kickoff: p.fixture.kickoff.toISOString(),
      market: v.market,
      label: v.market === "H" ? p.fixture.home : v.market === "A" ? p.fixture.away : MARKET_LABEL[v.market],
      prob: v.prob,
      fair: 1 / v.prob,
      best: v.odds,
      avg: oddsFor(p.fixture.odds, "Avg", v.market) ?? null,
      model: p.score.probs[v.market],
      implied: p.market[v.market] ?? null,
      edge: v.edge,
    })),
  );
  return (
    <>
      <AutoRefresh seconds={120} />
      <PageTitle kicker="Odds scanner" title="Their odds vs our odds" sub="Every upcoming price checked against our probability. Edge = our chance × best odds − 1. A positive edge means we think the price is generous, not that the bet will win." />
      {s.bets > 0 && (
        <p className="mb-2 rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-2 text-sm text-rose-200">
          Read first: backing our 1X2 value picks this season would have returned <b>{(s.roi * 100).toFixed(1)}%</b> over {s.bets} bets.
          A positive edge shows where the best price beats our estimate. A result this close to zero on a limited sample does not show a way to make money. Over/under picks are not backtested.
        </p>
      )}
      {a.info?.oddsUpdated && (
        <p className="mb-4 rounded-xl bg-amber-400/10 px-4 py-2 text-xs text-amber-200">
          Odds snapshot taken <LocalTime iso={a.info.oddsUpdated} /> by football-data.co.uk. These are not live prices; confirm with the bookmaker.
        </p>
      )}
      <MarketAnalysis predictions={a.predictions.filter((p) => p.fixture.kickoff.getTime() > now)} />
      {rows.length ? <Scanner rows={rows} /> : <Empty text="No priced fixtures available right now." />}
    </>
  );
}
