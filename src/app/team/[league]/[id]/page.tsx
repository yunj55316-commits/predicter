import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/AutoRefresh";
import { LocalTime } from "@/components/live";
import { SquadTable } from "@/components/SquadTable";
import { Crest, Form, Panel, ProbBar, Title, pct } from "@/components/ui";
import { getAnalysis, teamStats } from "@/lib/data";
import { teamKey } from "@/lib/engines";
import { getBoard, getTeamBook, type LiveMatch, type TeamBook } from "@/lib/espn";
import { forecastFor } from "@/lib/forecast";
import { teamGames } from "@/lib/insights";
import { LEAGUE_MAP } from "@/lib/leagues";
import { getSquad, liveTable, namesById, splitTable, type Squad, type SquadPlayer } from "@/lib/teams";

/** This month's and next month's matches (ESPN accepts YYYYMM more reliably than date ranges). */
async function schedule(league: string): Promise<LiveMatch[]> {
  const now = new Date();
  const months = [0, 1].map((n) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + n, 1)).toISOString().slice(0, 7).replace("-", ""));
  const boards = await Promise.all(months.map((m) => getBoard(league, m).catch((): LiveMatch[] => [])));
  return boards.flat();
}

const ordinal = (n: number) => `${n}${[11, 12, 13].includes(n % 100) ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;

export default async function TeamPage({ params }: { params: Promise<{ league: string; id: string }> }) {
  const { league, id } = await params;
  if (!Object.hasOwn(LEAGUE_MAP, league) || !/^\d+$/.test(id)) notFound();
  const a = await getAnalysis();
  const book = await getTeamBook().catch((): TeamBook => ({}));
  const names = namesById(book);
  const name = names.get(id);
  const [squad, table, board] = await Promise.all([
    getSquad(league, id).catch((): Squad | null => null),
    liveTable(a, league),
    schedule(league),
  ]);
  const row = table.groups.flatMap((g) => g.rows).find((r) => r.espnId === id);
  if (!name && !squad && !row) notFound();
  const title = squad?.teamName || row?.name || name!;

  const upcoming = board
    .filter((m) => m.state !== "post" && (m.home.id === id || m.away.id === id))
    .sort((x, y) => x.date.localeCompare(y.date))
    .slice(0, 5);
  const stats = name ? teamStats(a, league, name) : null;
  const fit = name ? a.fits.get(league)?.teams.get(name) : undefined;
  const pi = name ? a.pi.get(teamKey(league, name)) : undefined;
  const results = name ? teamGames(a, league, name).slice(-8).reverse() : [];
  const splits = name ? (["home", "away"] as const).map((v) => ({ v, s: splitTable(a, league, v).find((s) => s.team === name) })) : [];
  const players = squad?.players ?? [];
  const leader = (key: "goals" | "assists" | "sot" | "yellows") => [...players].sort((x, y) => y[key] - x[key]).filter((p) => p[key] > 0).slice(0, 3);
  const used = players.filter((p) => p.apps > 0);
  const age = used.filter((p) => p.age).reduce((s, p) => s + p.age! * p.apps, 0) / (used.filter((p) => p.age).reduce((s, p) => s + p.apps, 0) || 1);
  const goals = used.reduce((s, p) => s + p.goals, 0);
  const topShare = goals ? Math.max(0, ...used.map((p) => p.goals)) / goals : 0;

  const tile = (label: string, value: string, hint?: string) => (
    <div className="panel p-3" title={hint}>
      <p className="text-[11px] font-semibold uppercase text-slate-500">{label}</p>
      <p className="text-xl font-black tabular-nums text-white">{value}</p>
    </div>
  );

  return (
    <div className="space-y-4">
      <AutoRefresh seconds={90} />
      <header className="card rise flex flex-wrap items-center gap-4 p-5">
        <Crest name={name ?? title} src={row?.logo ?? undefined} size={72} />
        <div className="mr-auto">
          <h1 className="text-3xl font-black text-white">{title}</h1>
          <p className="text-sm text-slate-400">
            <Link href={`/tables?league=${league}`} className="hover:text-sky-300">{LEAGUE_MAP[league].name}</Link>
            {row && ` · ${ordinal(row.rank)} place · ${row.pts} pts from ${row.p}`}
          </p>
        </div>
        {row && <Form form={row.form} />}
      </header>

      {stats && fit && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
          {tile("Power rating", String(stats.elo))}
          {tile("Home pi", pi ? pi.home.toFixed(2) : "–", "Expected goal difference at home against an average side")}
          {tile("Away pi", pi ? pi.away.toFixed(2) : "–", "Expected goal difference away against an average side")}
          {tile("Attack", fit.att.toFixed(2), "1.00 is the league average; higher is better")}
          {tile("Conceding", fit.def.toFixed(2), "1.00 is the league average; lower is better")}
          {tile("Shots on target", stats.sot.toFixed(1), "Per match")}
          {tile("Clean sheets", pct(stats.cleanSheets))}
          {tile("Over 2.5", pct(stats.over25))}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={<Title icon="calendar">Next matches and predictions</Title>}>
          <div className="space-y-3">
            {upcoming.map((m) => {
              const home = names.get(m.home.id);
              const away = names.get(m.away.id);
              const p = home && away ? forecastFor(a, league, home, away, m.date) : null;
              return (
                <div key={m.id} className="border-b border-white/5 pb-3 last:border-0">
                  <p className="mb-1.5 flex justify-between gap-2 text-sm">
                    <b className="text-white">{m.home.name} v {m.away.name}</b>
                    <span className="whitespace-nowrap text-xs text-slate-400">{m.state === "in" ? <span className="font-bold text-green-400">LIVE {m.home.score}-{m.away.score}</span> : <LocalTime iso={m.date} />}</span>
                  </p>
                  {p ? (
                    <>
                      <ProbBar h={p.ours.H} d={p.ours.D} a={p.ours.A} />
                      <p className="mt-1 text-xs text-slate-500">
                        {m.state === "in" ? "Pre-match view · " : ""}Likely score {p.likely} · Over 2.5 {pct(p.ours.O)} · Both score {pct(p.ours.btts)}
                        {p.market.H === undefined ? " · no bookmaker price yet" : ""}
                      </p>
                    </>
                  ) : <p className="text-xs text-slate-500">Not enough data on the opponent for a prediction.</p>}
                </div>
              );
            })}
            {!upcoming.length && <p className="text-sm text-slate-400">No upcoming league match is listed for this month or next.</p>}
          </div>
        </Panel>

        <Panel title={<Title icon="form">Recent results and splits</Title>}>
          <div className="mb-3 grid grid-cols-2 gap-2 text-sm">
            {splits.map(({ v, s }) => s && (
              <div key={v} className="rounded-xl bg-white/5 px-3 py-2">
                <p className="text-xs font-bold uppercase text-slate-500">{v}</p>
                <p className="text-white">{s.w}W {s.d}D {s.l}L · {s.gf}:{s.ga}</p>
                <p className="text-xs text-slate-400">{(s.pts / (s.p || 1)).toFixed(2)} points per game</p>
              </div>
            ))}
          </div>
          {results.map((m) => (
            <p key={m.id} className="flex items-center justify-between gap-2 border-t border-white/5 py-1.5 text-sm">
              <span className="w-20 shrink-0 text-xs text-slate-500">{m.date.slice(5).split("-").reverse().join("/")}</span>
              <span className={`flex-1 truncate text-right ${m.home === name ? "font-bold text-white" : "text-slate-400"}`}>{m.home}</span>
              <b className="tabular-nums text-sky-300">{m.hg}-{m.ag}</b>
              <span className={`flex-1 truncate ${m.away === name ? "font-bold text-white" : "text-slate-400"}`}>{m.away}</span>
            </p>
          ))}
          {!results.length && <p className="text-sm text-slate-400">No results stored for this club.</p>}
        </Panel>
      </div>

      {players.length > 0 ? (
        <>
          <Panel title={<Title icon="scan">Squad scan</Title>} sub={`${players.length} players · ${used.length} used · average age ${age ? age.toFixed(1) : "–"} (weighted by appearances) · top scorer has ${pct(topShare)} of squad goals`}>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {([["Goals", "goals"], ["Assists", "assists"], ["Shots on target", "sot"], ["Bookings", "yellows"]] as const).map(([label, key]) => (
                <div key={key}>
                  <p className="mb-1 text-xs font-bold uppercase text-slate-500">{label}</p>
                  {leader(key).map((p: SquadPlayer) => (
                    <p key={p.id} className="flex justify-between border-t border-white/5 py-1 text-sm"><span className="truncate text-white">{p.name}</span><b className="tabular-nums text-sky-300">{p[key]}</b></p>
                  ))}
                  {!leader(key).length && <p className="text-sm text-slate-500">None yet</p>}
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-slate-500">Squad stats are for information. The engines rate teams on results and shots, not on which players are available.</p>
          </Panel>
          <SquadTable players={players} />
        </>
      ) : <Panel><p className="text-sm text-slate-400">The squad feed is unavailable for this club right now.</p></Panel>}
    </div>
  );
}
