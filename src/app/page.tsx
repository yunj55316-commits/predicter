import { AutoRefresh } from "@/components/AutoRefresh";
import Link from "next/link";
import { FormChart, LiveUpdates, PlayerPhoto, Ring, StatTabs, Tabs } from "@/components/dashboard/widgets";
import { Lines } from "@/components/charts";
import { Crest } from "@/components/Crest";
import { Icon } from "@/components/icons";
import { Countdown, LocalTime } from "@/components/live";
import { MatchCard, toCard } from "@/components/MatchCard";
import { CutsceneButton } from "@/components/three/Cutscene";
import { HeroBackdrop } from "@/components/three/HeroBackdrop";
import { Intro } from "@/components/three/Intro";
import { Empty, pct } from "@/components/ui";
import { getAnalysis, headToHead, type Analysis, type Prediction } from "@/lib/data";
import { findEvent, getBoard, getSummary, getTeamBook, leagueLogo, type LiveMatch, type MatchExtra, type TeamBook } from "@/lib/espn";
import {
  accuracySeries, advancedStats, comparison, confidenceLabel, formSeries, predictedScore, topFactors,
  type Result,
} from "@/lib/insights";
import { LEAGUE_MAP } from "@/lib/leagues";
import { starNames } from "@/lib/stars";
import { summarise } from "@/lib/summary";
import { markets } from "@/lib/sim";

const TOP = ["E0", "SP1", "I1", "D1", "F1"];
const ukDay = (d: Date | number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(d);

function filterFixtures(all: Prediction[], region?: string, day?: string) {
  const now = Date.now();
  return all.filter((p) => {
    if (region && LEAGUE_MAP[p.fixture.league].country !== region) return false;
    const d = ukDay(p.fixture.kickoff);
    if (day === "today") return d === ukDay(now);
    if (day === "tomorrow") return d === ukDay(now + 86_400_000);
    if (day === "week") return p.fixture.kickoff.getTime() < now + 7 * 86_400_000;
    return true;
  });
}

/** One match from each of the big five leagues, padded with whatever else is next. */
function strip(list: Prediction[]) {
  const out = TOP.flatMap((code) => list.find((p) => p.fixture.league === code) ?? []);
  for (const p of list) {
    if (out.length >= 5) break;
    if (!out.includes(p)) out.push(p);
  }
  return out;
}

const Dots = ({ form }: { form: Result[] }) => (
  <span className="inline-flex gap-0.5 sm:gap-1" aria-label={`Form ${form.join(" ")}`}>
    {form.map((r, i) => (
      <i key={i} className={`grid h-3.5 w-3.5 place-items-center rounded-full text-[8px] sm:h-[18px] sm:w-[18px] sm:text-[9px] font-black not-italic text-white ${r === "W" ? "bg-green-500" : r === "D" ? "bg-slate-500" : "bg-red-600"}`}>{r}</i>
    ))}
  </span>
);

const Card = ({ title, children, className = "min-w-0" }: { title: string; children: React.ReactNode; className?: string }) => (
  <section className={`panel p-3.5 ${className}`}>
    <h2 className="panel-title mb-2.5">{title}</h2>
    {children}
  </section>
);

const ordinal = (n: number | null) => {
  if (!n) return "–";
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${suffix}`;
};

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ m?: string; region?: string; day?: string }> }) {
  const { m, region, day } = await searchParams;
  const a = await getAnalysis();
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const upcoming = a.predictions.filter((p) => p.fixture.kickoff.getTime() > now - 2 * 3600_000);
  const list = filterFixtures(upcoming, region, day);
  const p = a.predictions.find((x) => x.fixture.id === m) ?? list.find((x) => x.fixture.league === "E0") ?? list[0];

  if (!p)
    return (
      <div className="space-y-4">
        <Empty text={upcoming.length ? "No published fixtures match that region and date. Choose “Worldwide” or “Next up” at the top." : "No upcoming fixtures are published right now, or the data source could not be reached. Use Refresh data in the menu."} />
        <div className="text-center"><Link href="/" className="btn-primary">Show all fixtures</Link></div>
      </div>
    );

  return <MatchDashboard a={a} p={p} list={list} query={{ region, day }} />;
}

async function MatchDashboard({ a, p, list, query }: { a: Analysis; p: Prediction; list: Prediction[]; query: { region?: string; day?: string } }) {
  const { league, home, away, kickoff } = p.fixture;
  const info = LEAGUE_MAP[league];
  const book = await getTeamBook().catch((): TeamBook => ({}));
  const event = await findEvent(league, home, away, kickoff).catch(() => null);
  const [extra, boards] = await Promise.all([
    event ? getSummary(league, event.id).catch((): MatchExtra | null => null) : null,
    Promise.all(TOP.map((c) => getBoard(c).catch((): LiveMatch[] => []))),
  ]);
  const homeColor = book[home]?.color ?? "#3b9dff";
  const awayColor = book[away]?.color ?? "#facc15";

  const score = predictedScore(p);
  const c = comparison(a, p);
  const factors = topFactors(a, p);
  const label = confidenceLabel(p);
  const stats = advancedStats(a, p);
  const ensemble = a.scores.find((s) => s.id === "ensemble");
  const mk = markets(p.matrix, p.lambdas[0], p.lambdas[1], home, away);
  const h2h = headToHead(a, home, away);
  const outcomeName = { H: `${home} win`, D: "Draw", A: `${away} win` };
  const value = p.best && (p.best.market === "H" || p.best.market === "D" || p.best.market === "A") ? p.best : null;
  const price = (k: "H" | "D" | "A") => p.values.find((v) => v.market === k)?.odds;
  const cut = {
    home: { name: home, color: homeColor, stars: starNames(a.players, home) },
    away: { name: away, color: awayColor, stars: starNames(a.players, away) },
    score, competition: info.name, chances: p.ours,
  };

  const players = [home, away].map((team) => {
    const squad = a.players.filter((x) => x.team === team);
    const star = league === "E0"
      ? [...squad].filter((x) => x.status === "a").sort((x, y) => y.goals + y.assists + y.xg + y.xa - (x.goals + x.assists + x.xg + x.xa))[0]
      : undefined;
    if (star)
      return {
        team, name: star.name, badge: star.form.toFixed(1), badgeTitle: "Fantasy form",
        photo: `https://resources.premierleague.com/premierleague25/photos/players/110x140/${star.photo}.png`,
        lines: [`${star.goals} Goals`, `${star.assists} Assists`, `${star.minutes ? ((star.xg / star.minutes) * 90).toFixed(2) : "0.00"} xG/90`],
      };
    // other leagues: ESPN's match leaders, home side listed first when both are present
    const leader = extra?.leaders.find((l) => l.teamId === book[team]?.espnId || l.team.toLowerCase().includes(team.toLowerCase()));
    return { team, name: leader?.name ?? "Not published", badge: null, badgeTitle: "", photo: leader?.headshot ?? null, lines: leader?.stats.slice(0, 3) ?? ["Player data is not available for this match"] };
  });
  const injured = a.players.filter((x) => (x.team === home || x.team === away) && x.news && x.status !== "u").sort((x, y) => y.minutes - x.minutes).slice(0, 10);

  const Comparison = (
    <Card title="Team Comparison">
      <table className="w-full table-fixed text-[11px] tabular-nums">
        <thead>
          <tr className="text-white">
            <th className="w-[38%]" />
            {[home, away].map((t) => <th key={t} className="pb-1.5 font-bold"><span className="flex items-center justify-center gap-1"><Crest name={t} size={18} /><span className="truncate">{t}</span></span></th>)}
          </tr>
        </thead>
        <tbody className="text-center">
          {[
            ["League Position", ordinal(c.home.position), ordinal(c.away.position)],
            ["Points", c.home.points, c.away.points],
            ["Goals Scored", c.home.scored, c.away.scored],
            ["Goals Conceded", c.home.conceded, c.away.conceded],
            ["Clean Sheets", c.home.cleanSheets, c.away.cleanSheets],
            ["Shots on Target", c.home.sot?.toFixed(1) ?? "–", c.away.sot?.toFixed(1) ?? "–"],
            ["Power Rating", c.home.elo, c.away.elo],
          ].map(([k, h, w]) => (
            <tr key={k} className="border-t border-white/5">
              <td className="py-1.5 text-left text-slate-400">{k}</td><td className="text-white">{h}</td><td className="text-white">{w}</td>
            </tr>
          ))}
          <tr className="border-t border-white/5">
            <td className="py-1.5 text-left text-slate-400">Form (Last 5)</td>
            <td><span className="inline-block origin-center scale-[0.8]"><Dots form={c.home.form} /></span></td>
            <td><span className="inline-block origin-center scale-[0.8]"><Dots form={c.away.form} /></span></td>
          </tr>
        </tbody>
      </table>
    </Card>
  );

  const Form = (
    <Card title="Recent Form">
      <FormChart home={{ name: home, ...formSeries(a, league, home) }} away={{ name: away, ...formSeries(a, league, away) }} />
    </Card>
  );

  const KeyPlayers = (
    <Card title="Key Players">
      <div className="grid grid-cols-2 gap-2">
        {players.map((x, i) => (
          <div key={x.team} className={`overflow-hidden rounded-lg bg-gradient-to-b ${i ? "from-amber-400/15" : "from-blue-500/25"} to-transparent p-2`}>
            <p className="flex items-center gap-1.5 text-[11px] font-bold text-white"><Crest name={x.team} size={26} /><span className="truncate">{x.team}</span></p>
            <div className="crest-float mx-auto mt-1 h-24"><PlayerPhoto src={x.photo} name={x.name} /></div>
            <p className="flex items-center justify-between gap-1 text-sm font-extrabold text-white">
              <span className="truncate">{x.name}</span>
              {x.badge && <span title={x.badgeTitle} className="rounded bg-green-500 px-1.5 text-[11px]">{x.badge}</span>}
            </p>
            {x.lines.map((l) => <p key={l} className="text-[11px] text-slate-300">{l}</p>)}
          </div>
        ))}
      </div>
    </Card>
  );

  const Advanced = <Card title="Advanced Statistics"><StatTabs groups={stats} /></Card>;

  const Markets = (
    <Card title="Prediction Markets">
      <table className="w-full text-xs">
        <thead className="text-[10px] uppercase text-slate-500"><tr><th className="text-left font-semibold">Result</th><th className="text-right font-semibold">Ours</th><th className="text-right font-semibold">Fair</th><th className="text-right font-semibold">Best price</th></tr></thead>
        <tbody className="tabular-nums">
          {(["H", "D", "A"] as const).map((k) => (
            <tr key={k} className={`border-t border-white/5 ${p.pick === k ? "bg-sky-400/10" : ""}`}>
              <td className="py-2.5 font-semibold text-white">{outcomeName[k]}</td>
              <td className="text-right text-sm font-black text-white">{pct(p.ours[k])}</td>
              <td className="text-right text-slate-400">{(1 / p.ours[k]).toFixed(2)}</td>
              <td className="text-right"><span className="rounded bg-blue-600/30 px-2.5 py-1 font-bold text-sky-200">{price(k)?.toFixed(2) ?? "–"}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={`mt-2.5 rounded-lg px-3 py-2 text-xs font-bold ${value ? "bg-green-500/15 text-green-300" : "bg-white/5 text-slate-400"}`}>
        <Icon name={value ? "check" : "alert"} size={14} />{" "}
        {value ? `Price above our odds: ${outcomeName[value.market as "H" | "D" | "A"]} @ ${value.odds.toFixed(2)}` : "No result is priced above our fair odds."}
      </p>
    </Card>
  );

  const rows = c.table.filter((r, i) => i < 4 || r.team === home || r.team === away);
  const Table = (
    <Card title={`${info.name} Table`}>
      {rows.length ? (
        <table className="w-full text-[11px] tabular-nums">
          <thead className="text-slate-500"><tr><th className="w-6 text-left">#</th><th className="text-left">Team</th><th>P</th><th>GD</th><th className="text-right">Pts</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.team} className={`border-t border-white/5 ${r.team === home ? "bg-blue-500/25" : r.team === away ? "bg-amber-400/20" : ""}`}>
                <td className="py-1.5 text-slate-300">{r.pos}</td>
                <td className="font-semibold text-white"><span className="flex items-center gap-1.5"><Crest name={r.team} size={15} />{r.team}</span></td>
                <td className="text-center text-slate-400">{r.p}</td>
                <td className="text-center text-slate-400">{r.gd > 0 ? `+${r.gd}` : r.gd}</td>
                <td className="text-right font-bold text-white">{r.pts}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="text-xs text-slate-400">The season has no results yet.</p>}
      <Link href={`/stats?league=${league}`} className="mt-2 block text-center text-[11px] font-bold text-sky-300">Full table →</Link>
    </Card>
  );

  const tabs = [
    {
      label: "Key Insights", icon: "bulb",
      content: <div className="grid gap-3 md:grid-cols-2 min-[1450px]:grid-cols-3">{Comparison}{Form}{KeyPlayers}{Advanced}{Markets}{Table}</div>,
    },
    { label: "Team Stats", icon: "table", content: <div className="grid gap-3 md:grid-cols-2">{Comparison}{Advanced}{Form}{Table}</div> },
    {
      label: "Player Impact", icon: "users",
      content: (
        <div className="grid gap-3 md:grid-cols-2">
          {KeyPlayers}
          <Card title="Doubts & absences">
            {injured.length ? (
              <ul className="divide-y divide-white/5 text-xs">
                {injured.map((x) => (
                  <li key={x.team + x.name} className="flex gap-2 py-2"><Crest name={x.team} size={18} /><span><b className="text-white">{x.name}</b><span className="block text-slate-400">{x.news}</span></span></li>
                ))}
              </ul>
            ) : <p className="text-xs text-slate-400">{league === "E0" ? "No fitness news listed for either squad." : "Injury data is only available for the Premier League."}</p>}
          </Card>
        </div>
      ),
    },
    {
      label: "H2H Record", icon: "swords",
      content: (
        <Card title="Recent meetings">
          {h2h.length ? (
            <ul className="divide-y divide-white/5 text-sm">
              {h2h.map((x) => (
                <li key={x.id} className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-2.5">
                  <span className="flex items-center justify-end gap-2 text-right">{x.home}<Crest name={x.home} size={22} /></span>
                  <span className="text-center"><b className="text-lg tabular-nums text-white">{x.hg} - {x.ag}</b><span className="block text-[10px] text-slate-500">{x.date}</span></span>
                  <span className="flex items-center gap-2"><Crest name={x.away} size={22} />{x.away}</span>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-slate-400">No meetings in the two seasons we hold.</p>}
        </Card>
      ),
    },
    {
      label: "Betting Markets", icon: "coin",
      content: (
        <div className="grid gap-3 md:grid-cols-2 min-[1450px]:grid-cols-3">
          {Markets}
          <Card title="Goal lines & extras">
            {[...mk.goals.map((g) => ({ label: `Over ${g.line} goals`, p: g.over })), ...mk.extras].map((x) => (
              <div key={x.label} className="mb-2 text-xs">
                <div className="flex justify-between"><span className="text-slate-300">{x.label}</span><b className="text-white">{pct(x.p)}</b></div>
                <div className="mt-1 h-1.5 rounded-full bg-white/10"><div className="grow h-full rounded-full bg-gradient-to-r from-blue-600 to-sky-300" style={{ width: pct(x.p, 1) }} /></div>
              </div>
            ))}
          </Card>
          <Card title="Likeliest scorelines">
            <ul className="grid grid-cols-2 gap-2">
              {mk.scores.map((x) => (
                <li key={x.score} className="rounded-lg bg-white/5 p-2 text-center"><b className="block text-lg text-white">{x.score}</b><span className="text-[11px] text-sky-300">{pct(x.p, 1)}</span></li>
              ))}
            </ul>
          </Card>
        </div>
      ),
    },
  ];

  const series = accuracySeries(a);
  const strongest = [...list].sort((x, y) => y.confidence - x.confidence).slice(0, 3);
  const valued = list.filter((x) => x.best).sort((x, y) => y.best!.edge - x.best!.edge).slice(0, 3);
  const roi = summarise(a.settled).roi;
  const qs = (id: string) => {
    const s = new URLSearchParams({ m: id });
    if (query.region) s.set("region", query.region);
    if (query.day) s.set("day", query.day);
    return `/?${s}`;
  };

  return (
    <div className="space-y-3">
      <AutoRefresh seconds={180} />
      <h1 className="sr-only">Football Intelligence Centre dashboard</h1>
      {list.length > 0 && (
        <nav aria-label="Featured fixtures" className="flex gap-2.5 overflow-x-auto pb-1">
          {strip(list).map((x, i) => {
            const on = x.fixture.id === p.fixture.id;
            const logo = leagueLogo(x.fixture.league);
            return (
              <Link key={x.fixture.id} href={qs(x.fixture.id)} scroll={false} className={`panel rise lift flex min-w-[15rem] shrink-0 flex-1 items-center gap-3 p-3 ${on ? "!border-sky-400 shadow-[0_0_22px_-4px_#2563eb]" : ""}`} style={{ animationDelay: `${i * 0.07}s` }}>
                {logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logo} alt="" width={38} height={38} className="h-[38px] w-[38px] rounded-md bg-white/90 object-contain p-0.5" />
                ) : <Crest name={x.fixture.home} size={38} />}
                <span className="min-w-0 flex-1 text-[11px]">
                  <span className="block truncate font-semibold text-slate-300">{LEAGUE_MAP[x.fixture.league].name}</span>
                  <b className="block truncate text-white">{x.fixture.home} vs {x.fixture.away}</b>
                  <span className="flex items-center justify-between text-slate-400">
                    <LocalTime iso={x.fixture.kickoff.toISOString()} short />
                    <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white">View</span>
                  </span>
                </span>
              </Link>
            );
          })}
        </nav>
      )}

      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="min-w-0 space-y-3">
          <section key={`hero-${p.fixture.id}`} className="hero-match panel relative overflow-hidden">
            <HeroBackdrop home={homeColor} away={awayColor} />
            <div className="relative px-3 pb-4 pt-3 sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded bg-blue-600 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-white"><Icon name="target" size={13} /> Match Prediction</span>
                <p className="text-xs font-bold text-white">{info.name} • <LocalTime iso={kickoff.toISOString()} /></p>
                <span className="text-xs font-bold text-sky-300">{event?.state === "in" ? <span className="text-green-400">● {event.clock} · {event.home.score}-{event.away.score}</span> : event?.state === "post" ? `Full time ${event.home.score}-${event.away.score}` : <Countdown iso={kickoff.toISOString()} />}</span>
              </div>

              <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
                <div className="slide-l min-w-0">
                  <div className="crest-float mx-auto w-fit"><Crest name={home} size={104} className="max-sm:!h-16 max-sm:!w-16" /></div>
                  <p className="mt-2 truncate text-base font-black text-white sm:text-xl">{home}</p>
                  <Dots form={c.home.form} />
                </div>
                <div>
                  <p className="inline-block rounded-md bg-green-500 px-4 py-1 text-[11px] font-black uppercase tracking-wider text-white shadow-[0_0_20px_-4px_#22c55e]">Predicted Result</p>
                  <p className="mt-1 whitespace-nowrap text-5xl font-black tabular-nums text-white sm:text-7xl">
                    <span className="score-digit" style={{ animationDelay: ".3s" }}>{score.h}</span>
                    <span className="px-2 sm:px-3">-</span>
                    <span className="score-digit" style={{ animationDelay: ".55s" }}>{score.a}</span>
                  </p>
                  <p className="text-[11px] text-slate-400">{pct(score.prob, 1)} chance of this exact score</p>
                </div>
                <div className="slide-r min-w-0">
                  <div className="crest-float mx-auto w-fit" style={{ animationDelay: "-2.5s" }}><Crest name={away} size={104} className="max-sm:!h-16 max-sm:!w-16" /></div>
                  <p className="mt-2 truncate text-base font-black text-white sm:text-xl">{away}</p>
                  <Dots form={c.away.form} />
                </div>
              </div>

              <div className="mx-auto mt-3 max-w-md">
                <p className="mb-1 text-center text-xs font-semibold text-slate-200">Win Probability</p>
                <div className="grow flex h-7 overflow-hidden rounded-md text-xs font-black text-white">
                  {([["H", "bg-blue-600"], ["D", "bg-slate-500"], ["A", "bg-amber-400 !text-slate-950"]] as const).map(([k, bg]) => (
                    <span key={k} title={outcomeName[k]} className={`grid place-items-center ${bg}`} style={{ width: pct(p.ours[k], 2) }}>{pct(p.ours[k])}</span>
                  ))}
                </div>
              </div>

              <div className="hero-actions mt-4">
                <CutsceneButton {...cut} />
                <Link href={`/match/${p.fixture.id}`} className="btn-ghost"><Icon name="play" /> <span className="sm:hidden">Full analysis</span><span className="hidden sm:inline">3D simulator & full analysis</span></Link>
                <Intro captions={[`${a.matches.length.toLocaleString("en-GB")} results analysed`, "Eight engines. One call.", `${a.predictions.length} matches on the board`, "Analyse • Predict • Win"]} />
              </div>
            </div>
          </section>

          <Tabs key={`tabs-${p.fixture.id}`} tabs={tabs} />
        </div>

        <aside className="grid min-w-0 gap-3 md:grid-cols-3 xl:grid-cols-1">
          <section className="panel p-3.5">
            <h2 className="panel-title mb-2">Prediction Confidence</h2>
            <Ring key={p.fixture.id} value={p.confidence} color={label === "High" ? "#22c55e" : label === "Medium" ? "#38bdf8" : "#f59e0b"} />
            <p className={`mt-2 text-center text-sm font-extrabold ${label === "High" ? "text-green-400" : label === "Medium" ? "text-sky-300" : "text-amber-400"}`}>{label} Confidence</p>
            <p className="text-center text-[11px] text-slate-400">Chance of “{outcomeName[p.pick]}” · {pct(p.agreement)} of engines agree</p>
            <h3 className="mt-3 border-t border-white/10 pt-2.5 text-xs font-extrabold text-white">Top Factors</h3>
            <ul className="mt-1.5 space-y-1.5">
              {factors.map((f, i) => (
                <li key={f.text} className="event-in flex gap-1.5 text-[11px] text-slate-300" style={{ animationDelay: `${i * 0.12}s` }}>
                  <span className={f.forPick ? "text-green-400" : "text-amber-400"}><Icon name={f.forPick ? "check" : "alert"} size={13} /></span>{f.text}
                </li>
              ))}
            </ul>
          </section>

          <LiveUpdates key={p.fixture.id} fixtureId={p.fixture.id} initial={{ match: event, extra, others: boards.flat() }} />

          <section className="panel p-3.5">
            <h2 className="panel-title">Model Performance</h2>
            {ensemble?.n ? (
              <>
                <dl className="mt-2 space-y-1.5 text-xs">
                  {[["Hit rate", pct(ensemble.hit, 1)], ["Brier score", ensemble.brier.toFixed(3)], ["Log loss", ensemble.logLoss.toFixed(3)]].map(([k, v]) => (
                    <div key={k} className="flex justify-between"><dt className="text-slate-300">{k}</dt><dd className="font-black tabular-nums text-green-400">{v}</dd></div>
                  ))}
                </dl>
                {series.length > 1 && <Lines series={[{ name: "Running hit rate", color: "#22c55e", points: series.map((x) => x * 100) }]} />}
                <p className="text-[10px] text-slate-500">Backtest of {ensemble.n.toLocaleString("en-GB")} matches this season (1X2).</p>
              </>
            ) : <p className="mt-2 text-xs text-slate-400">Not enough finished matches yet.</p>}
            <Link href="/engine" className="mt-1 block text-center text-[11px] font-bold text-sky-300">Model insights →</Link>
          </section>
        </aside>
      </div>

      {[
        { title: "Strongest picks", sub: "Highest win probability", list: strongest },
        { title: "Best value", sub: `Biggest gaps between price and our odds. Warning: 1X2 gaps like these returned ${(roi * 100).toFixed(1)}% in this season's backtest, which is not proof of an edge.`, list: valued },
      ].map((sec) => sec.list.length > 0 && (
        <section key={sec.title} className="pt-4">
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-black text-white">{sec.title}</h2>
              <p className="text-xs text-slate-400">{sec.sub}</p>
            </div>
            <Link href="/matches" className="whitespace-nowrap text-sm font-bold text-sky-300">All matches →</Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {sec.list.map((x, i) => <MatchCard key={x.fixture.id} m={toCard(x)} delay={i * 0.06} />)}
          </div>
        </section>
      ))}
    </div>
  );
}
