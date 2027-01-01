import { Bars, Lines } from "@/components/charts";
import { CountUp } from "@/components/live";
import { Empty, PageTitle, Panel, pct } from "@/components/ui";
import { getAnalysis, type Settled } from "@/lib/data";
import { LEAGUE_MAP } from "@/lib/leagues";
import { summarise } from "@/lib/summary";

function cumulative(rows: Settled[], f: (r: Settled) => number) {
  let t = 0;
  const pts = [0, ...[...rows].reverse().map((r) => (t += f(r)))];
  const step = Math.max(1, Math.floor(pts.length / 200));
  return pts.filter((_, i) => i % step === 0 || i === pts.length - 1);
}

export default async function RecordPage() {
  const a = await getAnalysis();
  const s = summarise(a.settled);
  if (!s.n) return <Empty text="Not enough finished matches to test yet." />;
  const bands = [[0, 0.4], [0.4, 0.5], [0.5, 0.6], [0.6, 0.7], [0.7, 1.01]].map(([lo, hi]) => {
    const rows = a.settled.filter((r) => r.prob >= lo && r.prob < hi);
    return { label: hi > 1 ? "70%+" : lo === 0 ? "<40%" : `${lo * 100}-${hi * 100}%`, ...summarise(rows) };
  });
  const leagues = [...Map.groupBy(a.settled, (r) => r.league)]
    .map(([code, rows]) => ({ code, ...summarise(rows) }))
    .sort((x, y) => y.hit - x.hit);
  const cards = [
    { label: "Correct picks", v: s.wins, sfx: ` / ${s.n}`, dec: 0 },
    { label: "Hit rate", v: s.hit * 100, sfx: "%", dec: 1 },
    { label: "Bookie favourite hit rate", v: s.favHit * 100, sfx: "%", dec: 1 },
    { label: `Value bets return (${s.bets} bets)`, v: s.roi * 100, sfx: "%", dec: 1 },
  ];
  return (
    <div className="space-y-4">
      <PageTitle kicker="Wins & record" title="How the predictions have done" sub="A backtest of this season: each match is predicted using only results from earlier weeks, then checked against what happened. Wins and losses are both shown. These were not published before kick-off." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="card rise p-5">
            <p className={`text-2xl font-black tabular-nums sm:text-3xl ${c.v < 0 ? "text-rose-400" : "text-white"}`}><CountUp to={c.v} decimals={c.dec} suffix={c.sfx} /></p>
            <p className="mt-1 text-xs text-slate-400">{c.label}</p>
          </div>
        ))}
      </div>
      <p className="rounded-xl bg-white/5 px-4 py-3 text-sm text-slate-300">
        Reality check: flat 1-unit stakes on value bets would have {s.profit >= 0 ? "made" : "lost"} <b className={s.profit >= 0 ? "text-emerald-300" : "text-rose-300"}>{Math.abs(s.profit).toFixed(1)} units</b> ({s.betWins} of {s.bets} won).
        This assumes you got the best price every time. Past results do not predict profit.
      </p>
      <Panel title="How often confident picks win" sub="Only picks at or above each confidence level, this season">
        <div className="grid grid-cols-3 gap-2 text-center sm:gap-3">
          {[0.5, 0.6, 0.7].map((t) => {
            const tier = summarise(a.settled.filter((r) => r.prob >= t));
            return (
              <div key={t} className="rounded-xl bg-white/5 p-3">
                <p className="text-[11px] font-bold uppercase text-slate-400">{t * 100}%+ picks</p>
                <p className="mt-1 text-2xl font-black tabular-nums text-amber-300 sm:text-3xl">{tier.n ? pct(tier.hit) : "–"}</p>
                <p className="text-[11px] text-slate-500">{tier.wins} of {tier.n} won</p>
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-slate-500">Higher confidence wins more often but pays shorter odds. It is not a guarantee or a profit edge.</p>
      </Panel>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Profit / loss over the season" sub="Units, value bets at 1 unit each">
          <Lines zero series={[{ name: "Value bets", color: s.profit >= 0 ? "#3b9dff" : "#fb7185", points: cumulative(a.settled, (r) => r.value?.profit ?? 0) }]} />
        </Panel>
        <Panel title="Does confidence mean anything?" sub="Actual hit rate by how confident we were">
          <Bars data={bands.map((b) => ({ label: b.label, value: b.hit }))} color="#facc15" />
          <p className="mt-2 text-xs text-slate-500">Matches per band: {bands.map((b) => b.n).join(" · ")}</p>
        </Panel>
      </div>
      <Panel title="Latest results" sub="Most recent 60">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-left text-xs uppercase text-slate-500"><tr><th>Date</th><th>Match</th><th>Score</th><th>Our pick</th><th>Result</th></tr></thead>
            <tbody>
              {a.settled.slice(0, 60).map((r) => (
                <tr key={r.id} className="border-t border-white/5">
                  <td className="py-2 text-xs text-slate-500">{r.date}</td>
                  <td>{r.home} v {r.away}<div className="text-xs text-slate-500">{LEAGUE_MAP[r.league].name}</div></td>
                  <td className="font-bold tabular-nums">{r.hg}-{r.ag}</td>
                  <td>{r.pick === "H" ? r.home : r.pick === "A" ? r.away : "Draw"} <span className="text-slate-500">{pct(r.prob)}</span></td>
                  <td><span className={`rounded-md px-2 py-1 text-xs font-black ${r.win ? "bg-emerald-400/20 text-emerald-300" : "bg-rose-400/20 text-rose-300"}`}>{r.win ? "✓ WON" : "✗ LOST"}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel title="By league" sub={`Average Brier score ${s.brier.toFixed(3)} (lower is better; guessing equal thirds scores 0.667)`}>
        <div className="grid gap-x-8 sm:grid-cols-2">
          {leagues.map((l) => (
            <div key={l.code} className="mb-2">
              <div className="flex justify-between text-sm"><span>{LEAGUE_MAP[l.code].flag} {LEAGUE_MAP[l.code].name}</span><b className="tabular-nums">{pct(l.hit)} <span className="text-xs text-slate-500">of {l.n}</span></b></div>
              <div className="h-1.5 rounded-full bg-slate-800"><div className="grow h-full rounded-full bg-emerald-400" style={{ width: pct(l.hit, 1) }} /></div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
