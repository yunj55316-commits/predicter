import Link from "next/link";
import { CountUp, RefreshButton, LocalTime } from "@/components/live";
import { MatchCard, toCard } from "@/components/MatchCard";
import { Empty, pct } from "@/components/ui";
import { getAnalysis } from "@/lib/data";
import { summarise } from "@/lib/summary";

export default async function HomePage() {
  const a = await getAnalysis();
  const s = summarise(a.settled);
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const preds = a.predictions.filter((p) => p.fixture.kickoff.getTime() > now);
  const banker = [...preds].sort((x, y) => y.confidence - x.confidence).slice(0, 3);
  const value = preds.filter((p) => p.best).sort((x, y) => y.best!.edge - x.best!.edge).slice(0, 3);
  const next = preds.slice(0, 6);
  const stats = [
    { label: "Results analysed", v: a.matches.length, suffix: "", dec: 0 },
    { label: "Upcoming matches", v: preds.length, suffix: "", dec: 0 },
    { label: "Tested hit rate", v: s.hit * 100, suffix: "%", dec: 1 },
    { label: "Price gaps found", v: preds.filter((p) => p.best).length, suffix: "", dec: 0 },
  ];
  return (
    <div className="space-y-10">
      <section className="rise relative overflow-hidden rounded-3xl border border-white/10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/stadium.jpg" alt="" className="absolute inset-0 h-full w-full object-cover opacity-50" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#060a14] via-[#060a14]/80 to-transparent" />
        <div className="relative p-6 sm:p-12">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-emerald-300">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" /> Match intelligence
          </p>
          <h1 className="mt-3 max-w-xl text-4xl font-black leading-tight text-white sm:text-6xl">
            Know the game before kick-off.
          </h1>
          <p className="mt-3 max-w-lg text-slate-300">
            Our odds against the bookmakers&apos;, the reasoning behind every pick, and a record that shows the losses too.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/matches" className="rounded-full bg-emerald-400 px-5 py-2.5 font-black text-slate-950 transition hover:scale-105">See predictions</Link>
            <Link href="/scanner" className="rounded-full border border-white/20 px-5 py-2.5 font-bold text-white transition hover:bg-white/10">Scan the odds</Link>
          </div>
        </div>
      </section>

      {preds.length > 0 && (
        <div className="overflow-hidden rounded-full border border-white/10 bg-white/5 py-2" aria-label="Upcoming matches">
          <div className="marquee flex gap-10 whitespace-nowrap text-sm">
            {[0, 1].map((copy) => (
              <div key={copy} className="flex gap-10 pr-10" aria-hidden={copy === 1}>
                {preds.slice(0, 20).map((p) => (
                  <Link key={p.fixture.id} href={`/match/${p.fixture.id}`} className="text-slate-300 hover:text-white">
                    <b>{p.fixture.home}</b> v <b>{p.fixture.away}</b>{" "}
                    <span className="text-emerald-400">{pct(p.ours.H)}</span> · <span className="text-slate-500">{pct(p.ours.D)}</span> · <span className="text-indigo-400">{pct(p.ours.A)}</span>
                  </Link>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((x, i) => (
          <div key={x.label} className="card lift rise p-5" style={{ animationDelay: `${i * 0.1}s` }}>
            <p className="text-3xl font-black tabular-nums text-white sm:text-4xl"><CountUp to={x.v} suffix={x.suffix} decimals={x.dec} /></p>
            <p className="mt-1 text-xs text-slate-400">{x.label}</p>
          </div>
        ))}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>
          {a.info ? <>Data checked <LocalTime iso={a.info.syncedAt} short />{a.info.oddsUpdated && <> · odds snapshot from <LocalTime iso={a.info.oddsUpdated} short /></>}</> : "No data yet"}
        </span>
        <RefreshButton />
      </div>

      {!preds.length && <Empty text="No upcoming fixtures are published right now, or the data source could not be reached. Try Refresh data." />}

      {[
        { title: "🔥 Strongest picks", sub: "Highest win probability", list: banker },
        { title: "💰 Best value", sub: `Biggest gaps between price and our odds. Warning: 1X2 gaps like these returned ${(s.roi * 100).toFixed(1)}% in this season's backtest.`, list: value },
        { title: "⏱ Kicking off next", sub: "Live countdowns", list: next },
      ].map((sec) => sec.list.length > 0 && (
        <section key={sec.title}>
          <div className="mb-3 flex items-end justify-between">
            <div>
              <h2 className="text-xl font-black text-white">{sec.title}</h2>
              <p className="text-xs text-slate-400">{sec.sub}</p>
            </div>
            <Link href="/matches" className="text-sm font-bold text-emerald-300">All matches →</Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {sec.list.map((p, i) => <MatchCard key={p.fixture.id} m={toCard(p)} delay={i * 0.06} />)}
          </div>
        </section>
      ))}
    </div>
  );
}
