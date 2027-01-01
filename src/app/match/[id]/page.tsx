import Link from "next/link";
import { notFound } from "next/navigation";
import LocalTime from "@/components/LocalTime";
import LineupPitch, { type PitchTeam } from "@/components/three/LineupPitch";
import ScoreCity from "@/components/three/ScoreCity";
import { Bars, Compare, Crest, FormPills, Gauge, Panel, ProbBar, Radar, Stat, TeamLink, dec, pct } from "@/components/ui";
import { RADAR_AXES, motivation, radar, teamScan, type Scan } from "@/lib/analysis";
import { getMatch, getTeamMatches, type Match } from "@/lib/data";
import { getSquad, getSummary, type Lineup } from "@/lib/detail";
import { buildModel, marketProbs, predict } from "@/lib/engine";
import { getModel, predictMany } from "@/lib/model";

export const dynamic = "force-dynamic";

const HOME = "#22d3ee";
const AWAY = "#ff3d81";

/** Official XI if released, otherwise each side's most recent XI. */
async function lineupFor(teamId: string, official: Lineup[], history: Match[], before: Date) {
  const now = official.find((l) => l.teamId === teamId);
  if (now && now.players.filter((p) => p.starter).length >= 11) return { lineup: now, official: true, from: null };
  const recent = history.filter((m) => m.state === "post" && m.date < before).slice(0, 2);
  for (const m of recent) {
    const s = await getSummary(m.league, m.id, false);
    const l = s?.lineups.find((x) => x.teamId === teamId);
    if (l && l.players.filter((p) => p.starter).length >= 11) return { lineup: l, official: false, from: m };
  }
  return null;
}

export default async function MatchPage({ params }: PageProps<"/match/[id]">) {
  const { id } = await params;
  const match = await getMatch(id);
  if (!match) notFound();

  const [{ model, rows }, homeAll, awayAll, summary] = await Promise.all([
    getModel(),
    getTeamMatches(match.homeId),
    getTeamMatches(match.awayId),
    getSummary(match.league, match.id, match.state === "in"),
  ]);
  // For finished or live games, forecast only from what was known beforehand.
  const p = match.state === "pre" ? (await predictMany([match]))[0].prediction : predict(buildModel(rows.filter((r) => r.date < match.date), match.date.getTime()), match);
  const before = (l: Match[]) => l.filter((m) => m.date < match.date);
  const hs = teamScan(before(homeAll), match.homeId);
  const as = teamScan(before(awayAll), match.awayId);
  const mot = [motivation(rows, match, "home"), motivation(rows, match, "away")];
  const [homeXI, awayXI, homeSquad, awaySquad] = await Promise.all([
    lineupFor(match.homeId, summary?.lineups ?? [], homeAll, match.date),
    lineupFor(match.awayId, summary?.lineups ?? [], awayAll, match.date),
    getSquad(match.league, match.homeId),
    getSquad(match.league, match.awayId),
  ]);
  const pitch = (x: NonNullable<typeof homeXI>, color: string): PitchTeam => ({
    color,
    formation: x.lineup.formation,
    players: x.lineup.players.filter((pl) => pl.starter),
  });
  const market = marketProbs(match.odds);
  const thin = Math.min(...p.sample) < 6;
  const short = (s: string) => (s.length > 16 ? `${s.slice(0, 15)}…` : s);

  const teamHead = (side: "home" | "away") => {
    const h = side === "home";
    const scan = h ? hs : as;
    return (
      <TeamLink id={h ? match.homeId : match.awayId} className="flex min-w-0 flex-col items-center gap-2 text-center">
        <Crest src={h ? match.homeLogo : match.awayLogo} name={h ? match.homeName : match.awayName} size={84} />
        <span className="display text-2xl sm:text-4xl">{h ? match.homeName : match.awayName}</span>
        <FormPills form={scan.games.slice(-5).map((g) => g.res)} />
      </TeamLink>
    );
  };

  return (
    <div className="space-y-5">
      <Panel>
        <div className="mb-4 text-center text-sm text-slate-400">
          {match.competition}
          {match.venue ? ` · ${match.venue}` : ""} · <LocalTime iso={match.date.toISOString()} />
        </div>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          {teamHead("home")}
          <div className="text-center">
            {match.homeGoals !== null ? (
              <div className="display text-5xl sm:text-7xl">
                {match.homeGoals}–{match.awayGoals}
              </div>
            ) : (
              <div className="display text-4xl text-slate-500">VS</div>
            )}
            <div className={`text-xs ${match.state === "in" ? "font-bold text-pink-400" : "text-slate-500"}`}>{match.state === "pre" ? "Upcoming" : match.statusText}</div>
          </div>
          {teamHead("away")}
        </div>
        <div className="mx-auto mt-6 max-w-2xl">
          <ProbBar {...p.probs} />
        </div>
        <div className="mt-4 text-center">
          <span className="display text-3xl text-lime-300">{p.pickLabel}</span>
          <div className="text-sm text-slate-400">
            {p.confidence} confidence · {Math.round(p.agreement * 100)}% of engines agree · sample {p.sample[0]} / {p.sample[1]} matches
          </div>
          {thin && <p className="mt-2 text-sm text-amber-300">Limited history for at least one side — treat this forecast with caution.</p>}
          {match.state !== "pre" && <p className="mt-1 text-xs text-slate-500">Rebuilt using only results from before kick-off.</p>}
        </div>
      </Panel>

      {match.events && match.events.length > 0 && (
        <Panel title="Match timeline">
          <ul className="space-y-1.5 text-sm">
            {match.events.map((e, i) => (
              <li key={i} className={`flex gap-2 ${e.team === match.awayId ? "flex-row-reverse text-right" : ""}`}>
                <b className="w-12 shrink-0 text-slate-400">{e.clock}</b>
                <span>{e.kind === "goal" ? "⚽" : e.kind === "red" ? "🟥" : "🟨"}</span>
                <span>
                  {e.player}
                  {e.penalty ? " (pen)" : ""}
                  {e.ownGoal ? " (own goal)" : ""}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {match.homeStats?.totalShots !== undefined && match.awayStats && (
        <Panel title="Match statistics">
          {[
            ["Possession", "possessionPct", "%"],
            ["Shots", "totalShots", ""],
            ["Shots on target", "shotsOnTarget", ""],
            ["Corners", "wonCorners", ""],
            ["Fouls", "foulsCommitted", ""],
          ].map(([label, key, suffix]) => (
            <Compare key={key} label={label} suffix={suffix} a={match.homeStats?.[key] ?? null} b={match.awayStats?.[key] ?? null} />
          ))}
        </Panel>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="3D scoreline skyline" sub="Blue: home win · Green: draw · Pink: away win">
          <ScoreCity matrix={p.matrix} home={match.homeName} away={match.awayName} />
        </Panel>
        <Panel title="Markets" sub="Estimated probabilities from the goal model">
          <div className="grid grid-cols-3 gap-3">
            <Gauge value={p.over15} label="Over 1.5 goals" color="#b6ff3c" />
            <Gauge value={p.over25} label="Over 2.5 goals" color="#22d3ee" />
            <Gauge value={p.over35} label="Over 3.5 goals" color="#a78bfa" />
            <Gauge value={p.btts} label="Both teams score" color="#fbbf24" />
            <Gauge value={p.cleanHome} label={`${short(match.homeName)} clean sheet`} color={HOME} />
            <Gauge value={p.cleanAway} label={`${short(match.awayName)} clean sheet`} color={AWAY} />
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="xG home" value={dec(p.xgHome, 2)} />
            <Stat label="xG away" value={dec(p.xgAway, 2)} />
            <Stat label="Corners" value={dec(p.corners)} />
            <Stat label="Cards" value={dec(p.cards)} />
          </div>
          <div className="mt-4 flex flex-wrap gap-2 text-sm">
            <span className="text-slate-400">Top scores:</span>
            {p.topScores.map((s) => (
              <span key={s.score} className="rounded-lg bg-white/5 px-2 py-1">
                <b>{s.score}</b> {(s.p * 100).toFixed(1)}%
              </span>
            ))}
          </div>
          <div className="mt-2 text-sm text-slate-400">
            Double chance: 1X {pct(p.probs.home + p.probs.draw)} · X2 {pct(p.probs.away + p.probs.draw)} · 12 {pct(p.probs.home + p.probs.away)}
          </div>
        </Panel>
      </div>

      <Panel title="Engine room" sub="How each engine sees the match, and its share of the final blend">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {p.engines.map((e) => (
            <div key={e.key} className="rounded-xl border border-white/10 p-3">
              <div className="flex justify-between">
                <b>{e.name}</b>
                <span className="text-xs text-slate-400">weight {pct(e.weight)}</span>
              </div>
              <p className="mb-2 text-xs text-slate-400">{e.about}</p>
              <ProbBar {...e.probs} />
            </div>
          ))}
        </div>
        <div className="mt-4 text-sm text-slate-400">
          Elo rating: <b className="text-cyan-300">{p.elo[0]}</b> vs <b className="text-pink-400">{p.elo[1]}</b>
        </div>
        {market ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-96 text-sm">
              <thead className="text-left text-slate-400">
                <tr>
                  <th className="py-1">Outcome</th>
                  <th>Model only</th>
                  <th>{match.odds?.provider ?? "Bookmaker"}</th>
                  <th>Difference</th>
                </tr>
              </thead>
              <tbody>
                {(["home", "draw", "away"] as const).map((k) => {
                  const diff = p.modelProbs[k] - market[k];
                  return (
                    <tr key={k} className="border-t border-white/10">
                      <td className="py-1.5 capitalize">{k}</td>
                      <td>{pct(p.modelProbs[k])}</td>
                      <td>{pct(market[k])}</td>
                      <td className={diff > 0.05 ? "font-bold text-lime-300" : "text-slate-400"}>
                        {diff > 0 ? "+" : ""}
                        {(diff * 100).toFixed(1)} pts
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-slate-500">A gap means the model disagrees with the price. It is not proof of value — the market may know about injuries or rotation.</p>
          </div>
        ) : (
          <p className="mt-3 text-xs text-slate-500">No bookmaker prices available for this match.</p>
        )}
      </Panel>

      <Panel title="Motivation scan" sub="Context from table position, streaks, rivalry and rest. Shown for your judgement; not part of the percentages.">
        <div className="grid gap-5 md:grid-cols-2">
          {mot.map((m, i) => (
            <div key={i}>
              <div className="flex items-baseline justify-between">
                <b>{i ? match.awayName : match.homeName}</b>
                <span className="display text-3xl" style={{ color: i ? AWAY : HOME }}>
                  {m.score}
                </span>
              </div>
              <div className="my-1 h-2 rounded-full bg-slate-800">
                <div className="h-full rounded-full" style={{ width: `${m.score}%`, background: i ? AWAY : HOME }} />
              </div>
              <div className="text-sm font-semibold">
                {m.label}
                {m.position ? ` · table position ${m.position}` : ""}
              </div>
              <ul className="mt-1 list-inside list-disc text-sm text-slate-300">
                {m.reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Panel>

      <Panel
        title="3D line-ups"
        sub={
          homeXI && awayXI
            ? `${match.homeName}: ${homeXI.official ? "confirmed XI" : "last used XI"} (${homeXI.lineup.formation ?? "?"}) · ${match.awayName}: ${awayXI.official ? "confirmed XI" : "last used XI"} (${awayXI.lineup.formation ?? "?"})`
            : "Line-up data is not published for this match."
        }
      >
        {homeXI && awayXI && <LineupPitch home={pitch(homeXI, HOME)} away={pitch(awayXI, AWAY)} />}
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Performance radar" sub="Averages over each side's last 15 matches">
          <Radar axes={RADAR_AXES} series={[{ name: match.homeName, color: HOME, values: radar(hs.all) }, { name: match.awayName, color: AWAY, values: radar(as.all) }]} />
        </Panel>
        <Panel title="Head to head numbers">
          <Compare label="Goals scored / game" a={hs.all.gf} b={as.all.gf} />
          <Compare label="Goals conceded / game" a={hs.all.ga} b={as.all.ga} />
          <Compare label="Shots / game" a={hs.all.shots} b={as.all.shots} />
          <Compare label="Shots on target" a={hs.all.sot} b={as.all.sot} />
          <Compare label="Possession" a={hs.all.possession} b={as.all.possession} suffix="%" />
          <Compare label="Corners" a={hs.all.corners} b={as.all.corners} />
          <Compare label="Cards" a={hs.all.cards} b={as.all.cards} />
          <Compare label="Clean sheets" a={Math.round(hs.all.cleanSheet * 100)} b={Math.round(as.all.cleanSheet * 100)} suffix="%" />
          <Compare label="Over 2.5 matches" a={Math.round(hs.all.over25 * 100)} b={Math.round(as.all.over25 * 100)} suffix="%" />
        </Panel>
        <Panel title="When goals happen" sub="Goals scored by 15-minute block">
          <Bars
            labels={["1-15", "16-30", "31-45+", "46-60", "61-75", "76-90+"]}
            series={[{ name: match.homeName, color: HOME, values: hs.scored }, { name: match.awayName, color: AWAY, values: as.scored }]}
          />
        </Panel>
        <Panel title="Previous meetings">
          {summary?.h2h.length ? (
            <ul className="divide-y divide-white/10 text-sm">
              {summary.h2h.map((g) => (
                <li key={g.id} className="grid grid-cols-[5.5rem_1fr_auto_1fr] items-center gap-2 py-2">
                  <span className="text-xs text-slate-500">{g.date.slice(0, 10)}</span>
                  <span className="text-right">{g.home}</span>
                  <b className="rounded bg-white/10 px-2">{g.score}</b>
                  <span>{g.away}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-400">No recent meetings in the feed.</p>
          )}
        </Panel>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {([[match.homeName, match.homeId, hs, homeSquad, HOME], [match.awayName, match.awayId, as, awaySquad, AWAY]] as const).map(([name, tid, scan, squad, color]) => {
          const injured = squad?.filter((s) => s.injury) ?? [];
          return (
            <Panel key={tid} title={name} sub="Recent results, scorers and availability">
              <Results scan={scan} color={color} />
              <h3 className="mt-4 font-semibold">Scorers in scanned matches</h3>
              <p className="text-sm text-slate-300">{scan.scorers.map(([n, g]) => `${n} (${g})`).join(" · ") || "No scorer data."}</p>
              <h3 className="mt-3 font-semibold">Injuries</h3>
              <p className="text-sm text-slate-300">
                {injured.length ? injured.map((i) => `${i.name} — ${i.injury}`).join(" · ") : "None listed by the feed (this does not guarantee everyone is fit)."}
              </p>
              <Link href={`/team/${tid}`} className="mt-3 inline-block text-sm font-bold text-lime-300">
                Full team scan →
              </Link>
            </Panel>
          );
        })}
      </div>

      {summary?.news.length ? (
        <Panel title="Related news">
          <ul className="space-y-2 text-sm">
            {summary.news.map((n) => (
              <li key={n.headline}>
                {n.url ? (
                  <a href={n.url} target="_blank" rel="noreferrer" className="hover:text-lime-300">
                    {n.headline} ↗
                  </a>
                ) : (
                  n.headline
                )}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </div>
  );
}

function Results({ scan, color }: { scan: Scan; color: string }) {
  const games = scan.games.slice(-8).reverse();
  if (!games.length) return <p className="text-sm text-slate-400">No results scanned yet.</p>;
  return (
    <ul className="divide-y divide-white/10 text-sm" style={{ borderTop: `2px solid ${color}` }}>
      {games.map((g) => (
        <li key={g.id}>
          <Link href={`/match/${g.id}`} className="flex items-center gap-2 py-1.5 hover:text-lime-300">
            <FormPills form={[g.res]} />
            <span className="text-slate-500">{g.venue}</span>
            <span className="truncate">{g.opponent}</span>
            <b className="ml-auto">
              {g.gf}-{g.ga}
            </b>
          </Link>
        </li>
      ))}
    </ul>
  );
}
