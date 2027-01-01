import { desc, eq, and } from "drizzle-orm";
import Link from "next/link";
import { connection } from "next/server";
import { Bars, Panel, Stat, pct } from "@/components/ui";
import { db } from "@/db";
import { matches, predictions } from "@/db/schema";
import { leagueName } from "@/lib/leagues";
import { backtest } from "@/lib/model";

export const dynamic = "force-dynamic";

export default async function Performance() {
  await connection();
  const r = await backtest();
  const locked = await db
    .select({ p: predictions, m: matches })
    .from(predictions)
    .innerJoin(matches, and(eq(matches.id, predictions.matchId), eq(matches.state, "post")))
    .orderBy(desc(matches.date))
    .limit(500);
  const graded = locked.map(({ p, m }) => {
    const pick = p.pHome >= p.pDraw && p.pHome >= p.pAway ? "1" : p.pAway >= p.pDraw ? "2" : "X";
    const actual = m.homeGoals! > m.awayGoals! ? "1" : m.homeGoals === m.awayGoals ? "X" : "2";
    return { p, m, pick, hit: pick === actual };
  });
  const ens = r.engines.find((e) => e.key === "ensemble");

  return (
    <div className="space-y-5">
      <h1 className="display text-4xl">How accurate is it?</h1>
      <p className="max-w-3xl text-slate-400">
        Walk-forward test from {r.from} to {r.to}: each week is predicted using only results that finished before it. Bookmaker odds are excluded, so this measures the model on its own.
      </p>
      {!ens ? (
        <p className="panel text-slate-400">Not enough history yet — the scan is still loading. Check back in a few minutes.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Stat label="Correct result" value={pct(ens.accuracy)} hint={`${ens.n.toLocaleString("en-GB")} matches`} />
            <Stat label="High confidence" value={pct(r.highConfidence.accuracy)} hint={`${r.highConfidence.n} matches`} />
            <Stat label="Over/under 2.5" value={pct(r.over25)} />
            <Stat label="Both teams score" value={pct(r.btts)} />
            <Stat label="Exact score" value={pct(r.exact)} />
          </div>
          <Panel title="Engine league table" sub="Lower Brier score and log loss are better. The baseline ignores the teams entirely.">
            <div className="overflow-x-auto">
              <table className="w-full min-w-96 text-sm">
                <thead className="text-left text-slate-400">
                  <tr>
                    <th className="p-2">Engine</th>
                    <th>Accuracy</th>
                    <th>Brier</th>
                    <th>Log loss</th>
                  </tr>
                </thead>
                <tbody>
                  {r.engines.map((e) => (
                    <tr key={e.key} className="border-t border-white/10">
                      <td className="p-2 font-medium">{e.name}</td>
                      <td>{(e.accuracy * 100).toFixed(1)}%</td>
                      <td>{e.brier.toFixed(3)}</td>
                      <td>{e.logLoss.toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
          <div className="grid gap-5 lg:grid-cols-2">
            <Panel title="Weekly hit rate">
              <Bars suffix="%" labels={r.weekly.map((w) => w.week)} series={[{ name: "Accuracy", color: "#b6ff3c", values: r.weekly.map((w) => w.accuracy * 100) }]} />
            </Panel>
            <Panel title="Calibration" sub="When the model says 60%, it should happen about 60% of the time">
              <Bars
                suffix="%"
                labels={r.calibration.filter((c) => c.n > 10).map((c) => c.label)}
                series={[
                  { name: "Predicted", color: "#22d3ee", values: r.calibration.filter((c) => c.n > 10).map((c) => c.predicted * 100) },
                  { name: "Happened", color: "#ff3d81", values: r.calibration.filter((c) => c.n > 10).map((c) => c.actual * 100) },
                ]}
              />
            </Panel>
          </div>
          <Panel title="By competition">
            <div className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
              {r.byLeague.map((l) => (
                <div key={l.league} className="flex justify-between border-b border-white/5 py-1.5 text-sm">
                  <span>{leagueName(l.league)}</span>
                  <span>
                    <b>{pct(l.accuracy)}</b> <span className="text-slate-500">/ {l.n}</span>
                  </span>
                </div>
              ))}
            </div>
          </Panel>
        </>
      )}
      <Panel title="Live track record" sub="Forecasts saved before kick-off by this app, then graded against the final score">
        {graded.length ? (
          <>
            <p className="mb-3">
              <b className="display text-3xl text-lime-300">{pct(graded.filter((g) => g.hit).length / graded.length)}</b> correct from {graded.length} graded forecasts
            </p>
            <ul className="divide-y divide-white/10 text-sm">
              {graded.slice(0, 40).map(({ m, pick, hit }) => (
                <li key={m.id}>
                  <Link href={`/match/${m.id}`} className="flex gap-3 py-1.5 hover:text-lime-300">
                    <span>{hit ? "✅" : "❌"}</span>
                    <span className="truncate">
                      {m.homeName} {m.homeGoals}-{m.awayGoals} {m.awayName}
                    </span>
                    <span className="ml-auto text-slate-400">picked {pick}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-sm text-slate-400">Nothing graded yet. Forecasts are being saved now and will appear here once those matches finish.</p>
        )}
      </Panel>
    </div>
  );
}
