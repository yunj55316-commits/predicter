import { Calibration, Gauge } from "@/components/charts";
import { Empty, PageTitle, Panel, Title, pct } from "@/components/ui";
import { getAnalysis } from "@/lib/data";
import { CONTEXT_SHARE, ENGINES } from "@/lib/engines";

export default async function EnginePage() {
  const a = await getAnalysis();
  const ens = a.scores.find((s) => s.id === "ensemble");
  if (!ens?.n) return <Empty text="Not enough finished matches to measure the engines yet." />;
  const meta = (id: string) => ENGINES.find((e) => e.id === id) ?? { name: "Final blend", color: "#ffffff", desc: "" };
  const ranked = [...a.scores].sort((x, y) => x.logLoss - y.logLoss);
  const worst = Math.max(...ranked.map((s) => s.logLoss));
  const best = Math.min(...ranked.map((s) => s.logLoss));
  const market = a.scores.find((s) => s.id === "market")!;

  const bins = Array.from({ length: 10 }, () => ({ sum: 0, hits: 0, n: 0 }));
  for (const r of a.settled) {
    const result = r.hg > r.ag ? "H" : r.hg === r.ag ? "D" : "A";
    for (const k of ["H", "D", "A"] as const) {
      const b = bins[Math.min(9, Math.floor(r.p[k] * 10))];
      b.sum += r.p[k];
      b.hits += result === k ? 1 : 0;
      b.n++;
    }
  }
  const points = bins.filter((b) => b.n >= 20).map((b) => ({ predicted: b.sum / b.n, actual: b.hits / b.n, n: b.n }));

  return (
    <div className="space-y-4">
      <PageTitle kicker="Prediction engine" title="Eight engines, one call" sub="Each engine predicts every match on its own. A learned ensemble, trained on 2021-22 to 2024-25 and scored on later matches it never saw, combines them. Priced matches lean on the bookmaker consensus because it is the strongest single signal." />

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Panel title={<Title icon="cpu">Engine influence</Title>} sub="Share of the signal: with bookmaker prices / without">
          <div className="mb-4 flex h-5 overflow-hidden rounded-full">
            {ENGINES.map((e) => <div key={e.id} className="grow h-full" style={{ width: pct(a.weights[e.id], 2), background: e.color }} />)}
          </div>
          {ENGINES.map((e) => (
            <div key={e.id} className="flex items-start gap-3 border-t border-white/5 py-2">
              <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: e.color, boxShadow: `0 0 10px ${e.color}` }} />
              <div className="flex-1">
                <p className="text-sm font-bold text-white">{e.name}</p>
                <p className="text-xs text-slate-500">{e.desc}</p>
              </div>
              <b className="whitespace-nowrap tabular-nums">{pct(a.weights[e.id])} <span className="text-slate-500">/ {pct(a.noPriceWeights[e.id])}</span></b>
            </div>
          ))}
          <p className="border-t border-white/5 pt-2 text-xs text-slate-400">Without prices, a further {pct(CONTEXT_SHARE)} comes from rest days, fixture load, finishing luck, division and expected goal totals.</p>
        </Panel>
        <Panel title={<Title icon="target">Final blend, tested</Title>} sub={`${ens.n} matches with bookmaker prices`}>
          <div className="grid grid-cols-2 gap-4">
            <Gauge value={ens.hit} label="Blend hit rate" />
            <Gauge value={market.hit} label="Bookmakers alone" />
          </div>
          <p className="mt-4 rounded-xl bg-white/5 p-3 text-sm text-slate-300">
            {ens.logLoss < market.logLoss - 0.001
              ? "On this test the blend was slightly sharper than the bookmaker consensus (lower log loss). That is not the same as beating their prices after margin."
              : "On this test the blend was not sharper than the bookmaker consensus. Treat its picks as a second opinion, not an edge."}
          </p>
        </Panel>
      </div>

      <Panel title={<Title icon="check">Upgrade check</Title>} sub="Matches from 2025-26 to 2 January 2027, none used in training. Log loss: lower is better.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] text-sm tabular-nums">
            <thead className="text-xs uppercase text-slate-500"><tr><th className="text-left">Test</th><th>Previous blend</th><th>Learned ensemble</th><th>Bookmakers alone</th></tr></thead>
            <tbody className="text-center text-slate-200">
              <tr className="border-t border-white/5"><td className="py-2 text-left">No prices (11,285)</td><td>1.0120 · 49.6%</td><td className="font-bold text-emerald-300">1.0085 · 49.8%</td><td>–</td></tr>
              <tr className="border-t border-white/5"><td className="py-2 text-left">With prices (11,273)</td><td>0.9983 · 50.9%</td><td className="font-bold text-emerald-300">0.9976 · 51.1%</td><td>0.9980 · 51.0%</td></tr>
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-slate-400">The gains are small. Against bookmakers the difference is too small to count as an edge.</p>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Panel title={<Title icon="trophy">Engine league table</Title>} sub="Same matches for all. Log loss and Brier score: lower is better.">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[440px] text-sm tabular-nums">
              <thead className="text-xs uppercase text-slate-500">
                <tr><th className="text-left">Engine</th><th>Hit rate</th><th>Brier</th><th>Log loss</th><th className="w-28">Sharpness</th></tr>
              </thead>
              <tbody className="text-center">
                {ranked.map((s, i) => (
                  <tr key={s.id} className={`border-t border-white/5 ${s.id === "ensemble" ? "bg-emerald-400/10 font-bold" : ""}`}>
                    <td className="py-2.5 text-left" style={{ color: meta(s.id).color }}>{i + 1}. {meta(s.id).name}</td>
                    <td>{pct(s.hit, 1)}</td>
                    <td>{s.brier.toFixed(4)}</td>
                    <td>{s.logLoss.toFixed(4)}</td>
                    <td><div className="h-2 rounded-full bg-slate-800"><div className="grow h-full rounded-full" style={{ width: pct(1 - ((s.logLoss - best) / (worst - best || 1)) * 0.85, 1), background: meta(s.id).color }} /></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
        <Panel title={<Title icon="form">Calibration</Title>} sub="When we say 60%, does it happen 60% of the time?">
          <Calibration points={points} />
        </Panel>
      </div>
    </div>
  );
}
