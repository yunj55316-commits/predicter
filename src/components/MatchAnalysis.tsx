import type { Analysis, Prediction } from "@/lib/data";
import { headToHead, teamStats } from "@/lib/data";
import { BOOKS, bestPrice, countryOf, MARKET_LABEL, oddsFor, type Market } from "@/lib/model";
import { reasoning } from "@/lib/reasoning";
import { ENGINES } from "@/lib/engines";
import { markets } from "@/lib/sim";
import { Bars, Donut, Heatmap, Lines, Radar } from "./charts";
import { Icon } from "./icons";
import { MatchSim } from "./three/MatchSim";
import { ScoreCity } from "./three/ScoreCity";
import { Thinking } from "./live";
import { Compare, Crest, Form, Panel, ProbBar, Title, pct } from "./ui";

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

  const mk = markets(p.matrix, p.lambdas[0], p.lambdas[1], home, away);

  return (
    <div className="space-y-4">
      <Panel title={<Title icon="play">Match simulator</Title>} sub="3D playback of one outcome drawn from the predicted score chances. It is an illustration, not a forecast of the exact events.">
        <MatchSim home={home} away={away} matrix={p.matrix} lambdas={p.lambdas} />
      </Panel>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <Panel title={<Title icon="target">Our call</Title>} sub="All engines blended">
          <Donut h={p.ours.H} d={p.ours.D} a={p.ours.A} names={[`${home} win`, "Draw", `${away} win`]} label={pickName} value={p.confidence} />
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
        <Panel title={<Title icon="cpu">Model thinking</Title>} sub="How we got to the pick, step by step">
          <Thinking steps={reasoning(a, p)} />
        </Panel>
      </div>

      <Panel title={<Title icon="cpu">Engine room</Title>} sub={`${Math.round(p.agreement * 100)}% of engines agree with the pick. Influence is each engine's share of the learned blend for this kind of match.`}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ENGINES.map((e, i) => {
            const v = p.engines[e.id];
            return (
              <div key={e.id} className="rise spot rounded-xl border border-white/10 bg-white/5 p-3" style={{ animationDelay: `${i * 0.08}s` }}>
                <div className="flex items-center justify-between gap-2 text-sm font-bold">
                  <span style={{ color: e.color }}>● {e.name}</span>
                  <span className="text-xs text-slate-400">{v ? `influence ${pct((p.engines.market ? a.weights : a.noPriceWeights)[e.id])}` : "no prices"}</span>
                </div>
                <p className="mb-2 mt-1 min-h-8 text-xs text-slate-500">{e.desc}</p>
                {v ? <ProbBar h={v.H} d={v.D} a={v.A} /> : <p className="text-xs text-slate-500">Left out of this blend.</p>}
              </div>
            );
          })}
          <div className="rise rounded-xl border border-emerald-400/40 bg-emerald-400/10 p-3">
            <p className="flex items-center gap-2 text-sm font-black text-white"><Icon name="spark" /> Final blend</p>
            <p className="mb-2 mt-1 min-h-8 text-xs text-slate-400">Expected goals {p.lambdas[0].toFixed(2)} – {p.lambdas[1].toFixed(2)}</p>
            <ProbBar h={p.ours.H} d={p.ours.D} a={p.ours.A} />
          </div>
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title={<Title icon="flame">Goal lines</Title>} sub="Chance of going over each total">
          {mk.goals.map((g) => (
            <div key={g.line} className="mb-3 text-sm tabular-nums">
              <div className="flex justify-between"><span className="text-slate-400">Over {g.line}</span><b>{pct(g.over)}</b></div>
              <div className="mt-1 h-1.5 rounded-full bg-slate-800"><div className="grow h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-300" style={{ width: pct(g.over, 1) }} /></div>
              <p className="text-[11px] text-slate-500">Fair odds: over {(1 / g.over).toFixed(2)} · under {(1 / (1 - g.over)).toFixed(2)}</p>
            </div>
          ))}
        </Panel>
        <Panel title={<Title icon="target">More markets</Title>} sub="Fair odds, no bookmaker margin">
          {[...mk.doubleChance, ...mk.extras].map((x) => (
            <div key={x.label} className="flex justify-between gap-2 border-t border-white/5 py-1.5 text-sm tabular-nums">
              <span className="truncate text-slate-400">{x.label}</span>
              <span className="shrink-0"><b>{pct(x.p)}</b> <span className="text-xs text-amber-300">{(1 / x.p).toFixed(2)}</span></span>
            </div>
          ))}
        </Panel>
        <div className="grid content-start gap-4">
          <Panel title={<Title icon="trophy">Top correct scores</Title>}>
            <div className="grid grid-cols-4 gap-2 text-center">
              {mk.scores.map((x, i) => (
                <div key={x.score} className={`rise rounded-xl p-2 ${i ? "bg-white/5" : "bg-amber-400/15 ring-1 ring-amber-300/50"}`} style={{ animationDelay: `${i * 0.05}s` }}>
                  <b className="block text-white">{x.score}</b>
                  <span className="text-xs text-slate-400">{pct(x.p, 1)}</span>
                </div>
              ))}
            </div>
          </Panel>
          <Panel title={<Title icon="clock">Half-time result</Title>}>
            <ProbBar h={mk.halfTime.H} d={mk.halfTime.D} a={mk.halfTime.A} />
          </Panel>
        </div>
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
        <div className="grid min-w-0 content-start gap-4">
          <Panel title="Score skyline" sub="Taller tower, more likely score"><ScoreCity matrix={p.matrix} home={home} away={away} /></Panel>
          <Panel title="Exact score chart"><Heatmap matrix={p.matrix} home={home} away={away} /></Panel>
        </div>
        <div className="grid min-w-0 gap-4">
          <Panel title="Total goals chance">
            <Bars data={Array.from({ length: 7 }, (_, n) => ({
              label: n === 6 ? "6+" : String(n),
              value: p.matrix.reduce((s, r, i) => s + r.reduce((t, v, j) => t + ((n === 6 ? i + j >= 6 : i + j === n) ? v : 0), 0), 0),
            }))} />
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
            <Lines series={[{ name: home, color: "#3b9dff", points: eloSeries(home) }, { name: away, color: "#facc15", points: eloSeries(away) }]} />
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
