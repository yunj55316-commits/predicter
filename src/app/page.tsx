import Link from "next/link";
import { CountUp, Countdown, RefreshButton, LocalTime } from "@/components/live";
import { Icon } from "@/components/icons";
import { HeroStadium } from "@/components/three/HeroStadium";
import { Intro } from "@/components/three/Intro";
import { MatchCard, toCard } from "@/components/MatchCard";
import { Crest, Empty, Title, pct } from "@/components/ui";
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
      <section className="hero relative overflow-hidden rounded-3xl border border-white/10">
        <HeroStadium />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060a14] via-[#060a14]/35 to-transparent sm:bg-gradient-to-r" />
        <div className="pointer-events-none relative flex min-h-[30rem] flex-col justify-end p-6 sm:min-h-[34rem] sm:justify-center sm:p-12">
          <p className="rise flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-emerald-300">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" /> Match intelligence
          </p>
          <h1 className="rise mt-3 max-w-xl text-4xl font-black leading-tight text-white sm:text-6xl" style={{ animationDelay: ".1s" }}>
            Know the game <span className="text-gradient">before kick-off.</span>
          </h1>
          <p className="rise mt-3 max-w-lg text-slate-300" style={{ animationDelay: ".2s" }}>
            Five prediction engines, a 3D match simulator, our odds against the bookmakers&apos; and a record that shows the losses too.
          </p>
          <div className="rise pointer-events-auto mt-6 flex flex-wrap gap-3" style={{ animationDelay: ".3s" }}>
            <Link href="/matches" className="btn-primary">See predictions <Icon name="arrow" /></Link>
            <Link href="/scanner" className="btn-ghost"><Icon name="scan" /> Scan the odds</Link>
            <Intro captions={[
              `${a.matches.length.toLocaleString("en-GB")} results analysed`,
              "Five engines. One call.",
              `${preds.length} matches on the board`,
              "Know the game before kick-off",
            ]} />
          </div>
        </div>
      </section>

      {banker[0] && (
        <Link href={`/match/${banker[0].fixture.id}`} className="card spot lift glow-border grid items-center gap-4 p-5 sm:grid-cols-[auto_1fr_auto]">
          <span className="flex items-center gap-2">
            <Crest name={banker[0].fixture.home} size={52} />
            <b className="text-slate-500">VS</b>
            <Crest name={banker[0].fixture.away} size={52} />
          </span>
          <span>
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-amber-300"><Icon name="spark" size={13} /> Pick of the board</span>
            <b className="block text-xl text-white">{banker[0].fixture.home} v {banker[0].fixture.away}</b>
            <span className="text-sm text-slate-400">
              {banker[0].pick === "H" ? `${banker[0].fixture.home} to win` : banker[0].pick === "A" ? `${banker[0].fixture.away} to win` : "Draw"} · <Countdown iso={banker[0].fixture.kickoff.toISOString()} />
            </span>
          </span>
          <span className="btn-primary justify-center"><Icon name="play" /> {pct(banker[0].confidence)} · Watch it simulated</span>
        </Link>
      )}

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
          <div key={x.label} className="card spot lift rise p-5" style={{ animationDelay: `${i * 0.1}s` }}>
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
        { title: <Title icon="flame">Strongest picks</Title>, key: "strong", sub: "Highest win probability", list: banker },
        { title: <Title icon="coin">Best value</Title>, key: "value", sub: `Biggest gaps between price and our odds. Warning: 1X2 gaps like these returned ${(s.roi * 100).toFixed(1)}% in this season's backtest.`, list: value },
        { title: <Title icon="clock">Kicking off next</Title>, key: "next", sub: "Live countdowns", list: next },
      ].map((sec) => sec.list.length > 0 && (
        <section key={sec.key}>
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
