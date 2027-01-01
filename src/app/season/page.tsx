import Link from "next/link";
import { Crest, Empty, PageTitle, Panel, Title, pct } from "@/components/ui";
import { getAnalysis, leagueTeams, teamStats } from "@/lib/data";
import { LEAGUE_MAP, LEAGUES } from "@/lib/leagues";
import { scoreModel } from "@/lib/model";
import { projectSeason } from "@/lib/sim";

// Leagues where every pair meets home and away once. Split-season formats are left out.
const SUPPORTED = LEAGUES.filter((l) => !["SC0", "SC1", "SC2", "SC3", "B1", "G1"].includes(l.code));
const RUNS = 4000;

export default async function SeasonPage({ searchParams }: { searchParams: Promise<{ league?: string }> }) {
  const q = (await searchParams).league;
  const league = SUPPORTED.some((l) => l.code === q) ? q! : "E0";
  const a = await getAnalysis();
  const teams = leagueTeams(a, league);
  const fit = a.fits.get(league)!;
  const table = teams.map((t) => {
    const s = teamStats(a, league, t);
    return { team: t, pts: s.pts, gd: s.gf - s.ga, gf: s.gf, played: s.p };
  });
  const played = new Set(a.matches.filter((m) => m.league === league && m.season === a.season).map((m) => `${m.home}|${m.away}`));
  const remaining = teams.flatMap((h, i) =>
    teams.flatMap((aw, j) => {
      if (i === j || played.has(`${h}|${aw}`)) return [];
      const m = scoreModel(fit, h, aw);
      return [{ home: i, away: j, lh: m.lh, la: m.la }];
    }),
  );
  const rows = teams.length > 3 ? projectSeason(table, remaining, RUNS) : [];
  const favourites = [...rows].sort((x, y) => y.title - x.title).slice(0, 3);
  const n = rows.length;

  return (
    <div className="space-y-4">
      <PageTitle kicker="Season simulator" title={`How ${LEAGUE_MAP[league].name} could finish`} sub={`The remaining ${remaining.length} fixtures played ${RUNS.toLocaleString("en-GB")} times with the goal model. Playoffs and points deductions are not included.`} />
      <div className="chips flex flex-wrap gap-2">
        {SUPPORTED.map((l) => (
          <Link key={l.code} href={`/season?league=${l.code}`} className={`chip ${l.code === league ? "chip-on" : ""}`}>{l.flag} {l.name}</Link>
        ))}
      </div>
      {!n ? <Empty text="No results for this league yet." /> : (
        <>
          <div className="grid items-end gap-3 sm:grid-cols-3">
            {favourites.map((t, i) => (
              <div key={t.team} className={`card spot lift rise grid justify-items-center gap-2 p-5 text-center ${i === 0 ? "sm:order-2 sm:py-9" : i === 1 ? "sm:order-1" : "sm:order-3"}`}>
                <Crest name={t.team} size={i === 0 ? 72 : 52} />
                <p className="font-black text-white">{t.team}</p>
                <p className={`text-3xl font-black tabular-nums ${i === 0 ? "text-gradient" : "text-slate-300"}`}>{pct(t.title, t.title < 0.1 ? 1 : 0)}</p>
                <p className="text-xs text-slate-400">title chance · {t.expected.toFixed(0)} expected points</p>
              </div>
            ))}
          </div>
          <Panel title={<Title icon="table">Projected table</Title>}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm tabular-nums">
                <thead className="text-xs uppercase text-slate-500">
                  <tr>{["#", "Team", "Played", "Now", "Expected", "Title", "Top 4", "Bottom 3"].map((h) => <th key={h} className="px-2 py-2">{h}</th>)}</tr>
                </thead>
                <tbody className="text-center">
                  {rows.map((t, i) => (
                    <tr key={t.team} className="border-t border-white/5 hover:bg-white/5">
                      <td className="text-slate-500">{i + 1}</td>
                      <td className="py-2 text-left"><span className="flex items-center gap-2 whitespace-nowrap font-semibold text-white"><Crest name={t.team} size={24} />{t.team}</span></td>
                      <td>{t.played}</td>
                      <td>{t.now}</td>
                      <td className="font-black text-emerald-300">{t.expected.toFixed(1)}</td>
                      {([[t.title, "251,191,36"], [t.top4, "59,157,255"], [t.bottom3, "251,113,133"]] as const).map(([v, rgb], k) => (
                        <td key={k} className="px-1"><span className="block rounded-md py-1" style={{ background: `rgba(${rgb},${v * 0.6})` }}>{v === 0 ? "–" : v < 0.001 ? "<0.1%" : pct(v, 1)}</span></td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
          <Panel title={<Title icon="route">Finishing position map</Title>} sub="Brighter cell, more often the team finished there. Columns are positions 1 to last.">
            <div className="overflow-x-auto">
              <div className="min-w-[640px] space-y-0.5">
                {rows.map((t) => (
                  <div key={t.team} className="flex items-center gap-0.5">
                    <span className="w-28 shrink-0 truncate pr-2 text-right text-xs text-slate-400">{t.team}</span>
                    {t.positions.map((v, i) => (
                      <span key={i} title={`${t.team} finishes ${i + 1}: ${pct(v, 1)}`} className="rise h-5 flex-1 rounded-sm transition hover:ring-1 hover:ring-white" style={{ background: `rgba(59,157,255,${0.05 + Math.sqrt(v) * 0.95})`, animationDelay: `${i * 0.03}s` }} />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
