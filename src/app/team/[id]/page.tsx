import Link from "next/link";
import { notFound } from "next/navigation";
import LocalTime from "@/components/LocalTime";
import { Bars, Crest, FormPills, Panel, ProbBar, Radar, Stat, dec, pct } from "@/components/ui";
import { RADAR_AXES, radar, requestTime, teamScan } from "@/lib/analysis";
import { getTeamMatches } from "@/lib/data";
import { getSquad } from "@/lib/detail";
import { getModel, predictMany } from "@/lib/model";
import { LEAGUE_MAP, leagueName } from "@/lib/leagues";

export const dynamic = "force-dynamic";

export default async function TeamPage({ params }: PageProps<"/team/[id]">) {
  const { id } = await params;
  const list = await getTeamMatches(id, 90);
  if (!list.length) notFound();
  const first = list[0];
  const home = first.homeId === id;
  const name = home ? first.homeName : first.awayName;
  const logo = home ? first.homeLogo : first.awayLogo;

  const { model } = await getModel();
  const league = model.homeLeague.get(id) ?? list.find((m) => LEAGUE_MAP.get(m.league)?.table)?.league ?? first.league;
  const scan = teamScan(list, id);
  const next = await predictMany(
    list.filter((m) => m.state === "pre" && m.date.getTime() > requestTime() - 3600_000).sort((a, b) => a.date.getTime() - b.date.getTime()).slice(0, 5),
  );
  const squad = await getSquad(league, id);
  const recent = scan.games.slice(-15);
  const labels = recent.map((g) => g.opponent.slice(0, 3).toUpperCase());
  const hasShots = recent.some((g) => g.shots !== undefined);
  const s = scan.all;

  return (
    <div className="space-y-5">
      <Panel>
        <div className="flex flex-wrap items-center gap-4">
          <Crest src={logo} name={name} size={88} />
          <div>
            <h1 className="display text-4xl sm:text-5xl">{name}</h1>
            <div className="text-slate-400">
              {leagueName(league)} · Elo {Math.round(model.rating(id))}
            </div>
            <div className="mt-2">
              <FormPills form={scan.games.slice(-10).map((g) => g.res)} />
            </div>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-6">
          <Stat label="Last 15" value={`${s.w}-${s.d}-${s.l}`} hint="W-D-L" />
          <Stat label="Goals for" value={dec(s.gf, 2)} hint="per game" />
          <Stat label="Goals against" value={dec(s.ga, 2)} hint="per game" />
          <Stat label="Shots on target" value={dec(s.sot)} />
          <Stat label="Clean sheets" value={pct(s.cleanSheet)} />
          <Stat label="Over 2.5" value={pct(s.over25)} />
        </div>
      </Panel>

      <Panel title="Next matches">
        {next.length ? (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {next.map(({ match: m, prediction: p }) => (
              <Link key={m.id} href={`/match/${m.id}`} className="card-pop rounded-xl border border-white/10 p-3">
                <div className="text-xs text-slate-400">
                  {m.competition} · <LocalTime iso={m.date.toISOString()} />
                </div>
                <div className="my-2 font-semibold">
                  {m.homeName} v {m.awayName}
                </div>
                <ProbBar {...p.probs} />
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-400">No scheduled matches in the feed.</p>
        )}
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Goals, match by match">
          <Bars labels={labels} series={[{ name: "Scored", color: "#b6ff3c", values: recent.map((g) => g.gf) }, { name: "Conceded", color: "#ff3d81", values: recent.map((g) => g.ga) }]} />
        </Panel>
        {hasShots && (
          <Panel title="Shooting">
            <Bars labels={labels} series={[{ name: "Shots", color: "#3b5b8c", values: recent.map((g) => g.shots ?? 0) }, { name: "On target", color: "#22d3ee", values: recent.map((g) => g.sot ?? 0) }]} />
          </Panel>
        )}
        {hasShots && (
          <Panel title="Possession">
            <Bars suffix="%" labels={labels} series={[{ name: "Possession", color: "#a78bfa", values: recent.map((g) => g.possession ?? 0) }]} />
          </Panel>
        )}
        <Panel title="Goal timing" sub="All scanned matches">
          <Bars labels={["1-15", "16-30", "31-45+", "46-60", "61-75", "76-90+"]} series={[{ name: "Scored", color: "#b6ff3c", values: scan.scored }, { name: "Conceded", color: "#ff3d81", values: scan.conceded }]} />
        </Panel>
        <Panel title="Home vs away" sub="Last 10 of each">
          <Radar axes={RADAR_AXES} series={[{ name: "At home", color: "#22d3ee", values: radar(scan.home) }, { name: "Away", color: "#fbbf24", values: radar(scan.away) }]} />
        </Panel>
        <Panel title="Top scorers" sub="Across scanned matches">
          {scan.scorers.length ? <Bars labels={scan.scorers.map(([n]) => n.split(" ").slice(-1)[0])} series={[{ name: "Goals", color: "#b6ff3c", values: scan.scorers.map(([, g]) => g) }]} /> : <p className="text-sm text-slate-400">No scorer data.</p>}
        </Panel>
      </div>

      <Panel title="Every performance">
        <div className="max-h-[480px] overflow-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="sticky top-0 bg-[#0e1a31] text-left text-slate-400">
              <tr>
                {["Date", "Opponent", "Competition", "Score", "Shots", "On tgt", "Poss.", "Corners", "Cards"].map((h) => (
                  <th key={h} className="p-2">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...scan.games].reverse().map((g) => (
                <tr key={g.id} className="border-t border-white/5 hover:bg-white/5">
                  <td className="p-2 text-slate-400">{g.date.toISOString().slice(0, 10)}</td>
                  <td className="p-2">
                    <Link href={`/match/${g.id}`} className="hover:text-lime-300">
                      {g.venue === "H" ? "vs" : "@"} {g.opponent}
                    </Link>
                  </td>
                  <td className="p-2 text-slate-400">{g.competition}</td>
                  <td className="p-2">
                    <span className="flex items-center gap-2">
                      <FormPills form={[g.res]} /> {g.gf}-{g.ga}
                    </span>
                  </td>
                  <td className="p-2">{g.shots ?? "—"}</td>
                  <td className="p-2">{g.sot ?? "—"}</td>
                  <td className="p-2">{g.possession !== undefined ? `${g.possession}%` : "—"}</td>
                  <td className="p-2">{g.corners ?? "—"}</td>
                  <td className="p-2">{g.cards ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="Squad" sub="Season figures as published by the feed">
        {squad?.length ? (
          <div className="max-h-[420px] overflow-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead className="text-left text-slate-400">
                <tr>
                  {["#", "Player", "Pos", "Age", "Apps", "Goals", "Assists", "Status"].map((h) => (
                    <th key={h} className="p-2">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {squad.map((p) => (
                  <tr key={`${p.name}-${p.jersey}`} className="border-t border-white/5">
                    <td className="p-2 text-slate-500">{p.jersey}</td>
                    <td className="p-2 font-medium">{p.name}</td>
                    <td className="p-2">{p.pos}</td>
                    <td className="p-2">{p.age ?? "—"}</td>
                    <td className="p-2">{p.apps}</td>
                    <td className="p-2">{p.goals}</td>
                    <td className="p-2">{p.assists}</td>
                    <td className={`p-2 ${p.injury ? "text-pink-400" : "text-slate-500"}`}>{p.injury ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-slate-400">Squad list not available for this team.</p>
        )}
      </Panel>
    </div>
  );
}
