import type { Analysis, Prediction } from "@/lib/data";
import { headToHead, teamStats } from "@/lib/data";
import { BOOKS, bestPrice, countryOf, MARKET_LABEL, oddsFor, type Market } from "@/lib/model";
import { reasoning } from "@/lib/reasoning";
import { Bars, Compare, Donut, Heatmap, Lines, Radar } from "./charts";
import { Thinking } from "./live";
import { Crest, Form, Panel, pct } from "./ui";

const MARKETS: Market[] = ["H", "D", "A", "O", "U"];

export function MatchAnalysis({ a, p }: { a: Analysis; p: Prediction }) {
  const { home, away, league, odds } = p.fixture;
  const h = teamStats(a, league, home);
  const w = teamStats(a, league, away);
  const fit = a.fits.get(league)!;
  const hs = fit.teams.get(home)!;
  const as = fit.teams.get(away)!;
  const norm = (x: number, y: number): [number, number] => {
    const m = Math.max(x, y) || 1;
    return [x / m, y / m];
  };
  const axes = [
    norm(hs.att, as.att),
    norm(1 / hs.def, 1 / as.def),
    norm(h.p ? h.pts / h.p : 0, w.p ? w.pts / w.p : 0),
    norm(h.sot, w.sot),
    norm(h.corners, w.corners),
    norm(h.cleanSheets, w.cleanSheets),
  ];
  const eloSeries = (team: string) =>
    (a.elo.history.get(`${countryOf(league)}|${team}`) ?? []).slice(-40).map((x) => x.elo);
  const h2h = headToHead(a, home, away);
  const books = BOOKS.filter(([code]) => MARKETS.some((m) => oddsFor(odds, code, m)));
  const pickName = p.pick === "H" ? `${home} to win` : p.pick === "A" ? `${away} to win` : "Draw";
  const players =
    league === "E0"
      ? [home, away].map((t) => ({
          team: t,
          list: a.players.filter((x) => x.team === t).sort((x, y) => y.xg + y.xa - (x.xg + x.xa)).slice(0, 5),
          out: a.players.filter((x) => x.team === t && x.status !== "a" && x.minutes > 180).slice(0, 5),
        }))
      : [];

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <Panel title="Our call" sub="Model blended with the market">
          <Donut h={p.ours.H} d={p.ours.D} a={p.ours.A} label={pickName} value={p.confidence} />
          <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-xl bg-emerald-400/10 p-2 text-emerald-300"><b className="block text-lg">{pct(p.ours.H)}</b>{home}</div>
            <div className="rounded-xl bg-white/5 p-2 text-slate-300"><b className="block text-lg">{pct(p.ours.D)}</b>Draw</div>
            <div className="rounded-xl bg-indigo-400/10 p-2 text-indigo-300"><b className="block text-lg">{pct(p.ours.A)}</b>{away}</div>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs text-slate-400">
            <div className="rounded-xl bg-white/5 p-2"><b className="block text-lg text-white">{p.likely}</b>Likely score</div>
            <div className="rounded-xl bg-white/5 p-2"><b className="block text-lg text-white">{pct(p.ours.O)}</b>Over 2.5</div>
            <div className="rounded-xl bg-white/5 p-2"><b className="block text-lg text-white">{pct(p.ours.btts)}</b>Both score</div>
          </div>
        </Panel>
        <Panel title="🧠 Model thinking" sub="How we got to the pick, step by step">
          <Thinking steps={reasoning(a, p)} />
        </Panel>
      </div>

      <Panel title="Odds: theirs vs ours" sub="Green is the best bookmaker price (exchange prices are excluded because they carry commission). 'Our odds' is the fair price with no margin.">
        {Object.keys(odds).length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm tabular-nums">
              <thead className="text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2 text-left">Bookmaker</th>
                  {MARKETS.map((m) => <th key={m} className="px-2">{MARKET_LABEL[m]}</th>)}
                </tr>
              </thead>
              <tbody className="text-center">
                {books.map(([code, name]) => (
                  <tr key={code} className="border-t border-white/5">
                    <td className="py-2 text-left text-slate-300">{name}</td>
                    {MARKETS.map((m) => {
                      const v = oddsFor(odds, code, m);
                      return <td key={m} className={code !== "BFE" && v && v >= (bestPrice(odds, m) ?? 99) ? "font-black text-emerald-300" : "text-slate-400"}>{v?.toFixed(2) ?? "–"}</td>;
                    })}
                  </tr>
                ))}
                {[
                  { label: "Best available", get: (m: Market) => bestPrice(odds, m)?.toFixed(2), cls: "font-bold text-white" },
                  { label: "Our odds", get: (m: Market) => (1 / p.ours[m]).toFixed(2), cls: "font-black text-amber-300" },
                ].map((r) => (
                  <tr key={r.label} className="border-t border-white/20">
                    <td className={`py-2 text-left ${r.cls}`}>{r.label}</td>
                    {MARKETS.map((m) => <td key={m} className={r.cls}>{r.get(m) ?? "–"}</td>)}
                  </tr>
                ))}
                <tr className="border-t border-white/5">
                  <td className="py-2 text-left text-slate-300">Edge at best price</td>
                  {MARKETS.map((m) => {
                    const v = p.values.find((x) => x.market === m);
                    return <td key={m} className={v && v.edge >= 0.02 ? "font-bold text-emerald-300" : "text-slate-500"}>{v ? `${v.edge >= 0 ? "+" : ""}${(v.edge * 100).toFixed(1)}%` : "–"}</td>;
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2 text-center sm:grid-cols-5">
            {MARKETS.map((m) => (
              <div key={m} className="rounded-xl bg-white/5 p-3">
                <b className="block text-xl text-amber-300">{(1 / p.ours[m]).toFixed(2)}</b>
                <span className="text-xs text-slate-400">{MARKET_LABEL[m]}</span>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Exact score chart"><Heatmap matrix={p.score.matrix} home={home} away={away} /></Panel>
        <div className="grid min-w-0 gap-4">
          <Panel title="Total goals chance">
            <Bars data={p.score.totals.map((v, i) => ({ label: i === 6 ? "6+" : String(i), value: v }))} />
          </Panel>
          <Panel title="Team shape" sub="Each axis scaled to the stronger side">
            <Radar axes={["Attack", "Defence", "Points", "On target", "Corners", "Clean sheets"]} a={axes.map((x) => x[0])} b={axes.map((x) => x[1])} aName={home} bName={away} />
          </Panel>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Head-to-head stats" sub="This season, per game">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2"><Crest name={home} /><Form form={h.form} /></span>
            <span className="flex items-center gap-2"><Form form={w.form} /><Crest name={away} /></span>
          </div>
          <Compare label="Points per game" a={h.p ? h.pts / h.p : 0} b={w.p ? w.pts / w.p : 0} fmt={(v) => v.toFixed(2)} />
          <Compare label="Goals scored" a={h.p ? h.gf / h.p : 0} b={w.p ? w.gf / w.p : 0} fmt={(v) => v.toFixed(2)} />
          <Compare label="Goals conceded" a={h.p ? h.ga / h.p : 0} b={w.p ? w.ga / w.p : 0} fmt={(v) => v.toFixed(2)} />
          {h.xgf != null && w.xgf != null && <Compare label="Expected goals (xG)" a={h.xgf} b={w.xgf} fmt={(v) => v.toFixed(2)} />}
          <Compare label="Shots" a={h.shots} b={w.shots} />
          <Compare label="Shots on target" a={h.sot} b={w.sot} />
          <Compare label="Corners" a={h.corners} b={w.corners} />
          <Compare label="Cards" a={h.cards} b={w.cards} />
          <Compare label="Clean sheets" a={h.cleanSheets} b={w.cleanSheets} fmt={(v) => pct(v)} />
          <Compare label="Over 2.5 games" a={h.over25} b={w.over25} fmt={(v) => pct(v)} />
        </Panel>
        <div className="grid min-w-0 content-start gap-4">
          <Panel title="Power rating trend" sub="Elo rating over the last 40 matches">
            <Lines series={[{ name: home, color: "#34d399", points: eloSeries(home) }, { name: away, color: "#818cf8", points: eloSeries(away) }]} />
          </Panel>
          <Panel title="Previous meetings">
            {h2h.length ? h2h.map((m) => (
              <div key={m.id} className="flex items-center gap-2 border-t border-white/5 py-2 text-sm">
                <span className="w-20 shrink-0 text-xs text-slate-500">{m.date}</span>
                <span className="flex-1 text-right">{m.home}</span>
                <b className="rounded-md bg-white/10 px-2 tabular-nums">{m.hg}-{m.ag}</b>
                <span className="flex-1">{m.away}</span>
              </div>
            )) : <p className="text-sm text-slate-400">No league meetings in the last two seasons.</p>}
          </Panel>
        </div>
      </div>

      {players.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          {players.map((t) => (
            <Panel key={t.team} title={`${t.team} danger players`} sub="Season totals · xG + xA">
              <table className="w-full text-sm tabular-nums">
                <thead className="text-xs text-slate-500"><tr><th className="text-left">Player</th><th>G</th><th>A</th><th>xG</th><th>xA</th><th>Form</th></tr></thead>
                <tbody className="text-center">
                  {t.list.map((x) => (
                    <tr key={x.photo} className="border-t border-white/5">
                      <td className="py-2 text-left">{x.name} <span className="text-xs text-slate-500">{x.pos}</span></td>
                      <td>{x.goals}</td><td>{x.assists}</td><td>{x.xg.toFixed(1)}</td><td>{x.xa.toFixed(1)}</td><td>{x.form}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {t.out.length > 0 && (
                <ul className="mt-3 space-y-1 text-xs text-rose-300">
                  {t.out.map((x) => <li key={x.photo}>🏥 {x.name}: {x.news || "unavailable"}</li>)}
                </ul>
              )}
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
