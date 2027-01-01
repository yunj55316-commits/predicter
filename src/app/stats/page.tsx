import Link from "next/link";
import { Crest, Empty, Form, PageTitle, pct } from "@/components/ui";
import { getAnalysis, leagueTeams, teamStats } from "@/lib/data";
import { LEAGUE_MAP, LEAGUES } from "@/lib/leagues";

export default async function StatsPage({ searchParams }: { searchParams: Promise<{ league?: string }> }) {
  const q = (await searchParams).league ?? "E0";
  const league = Object.hasOwn(LEAGUE_MAP, q) ? q : "E0";
  const a = await getAnalysis();
  const table = leagueTeams(a, league)
    .map((t) => teamStats(a, league, t))
    .sort((x, y) => y.pts - x.pts || y.gf - y.ga - (x.gf - x.ga) || y.gf - x.gf);
  return (
    <>
      <PageTitle kicker="Team stats" title={`${LEAGUE_MAP[league].name} table`} sub="This season, calculated from results. Points deductions are not included." />
      <div className="chips mb-4 flex flex-wrap gap-2">
        {LEAGUES.map((l) => (
          <Link key={l.code} href={`/stats?league=${l.code}`} className={`rounded-full px-3 py-1 text-xs font-bold ${l.code === league ? "bg-emerald-400 text-slate-950" : "bg-white/5 text-slate-300 hover:bg-white/15"}`}>
            {l.flag} {l.name}
          </Link>
        ))}
      </div>
      {table.length ? (
        <div className="card rise overflow-x-auto">
          <table className="w-full min-w-[980px] text-sm tabular-nums">
            <thead className="text-xs uppercase text-slate-500">
              <tr>{["#", "Team", "P", "W", "D", "L", "GF", "GA", "Pts", "xG", "xGA", "Shots", "Corners", "Cards", "CS", "BTTS", "O2.5", "Elo", "Form"].map((h) => <th key={h} className="px-2 py-3">{h}</th>)}</tr>
            </thead>
            <tbody className="text-center">
              {table.map((t, i) => (
                <tr key={t.team} className="border-t border-white/5 hover:bg-white/5">
                  <td className="px-2 text-slate-500">{i + 1}</td>
                  <td className="px-2 py-2 text-left"><span className="flex items-center gap-2 whitespace-nowrap font-semibold text-white"><Crest name={t.team} size={26} />{t.team}</span></td>
                  <td>{t.p}</td><td>{t.w}</td><td>{t.d}</td><td>{t.l}</td><td>{t.gf}</td><td>{t.ga}</td>
                  <td className="font-black text-emerald-300">{t.pts}</td>
                  <td>{t.xgf?.toFixed(2) ?? "–"}</td><td>{t.xga?.toFixed(2) ?? "–"}</td>
                  <td>{t.shots.toFixed(1)}</td><td>{t.corners.toFixed(1)}</td><td>{t.cards.toFixed(1)}</td>
                  <td>{pct(t.cleanSheets)}</td><td>{pct(t.btts)}</td><td>{pct(t.over25)}</td><td>{t.elo}</td>
                  <td className="whitespace-nowrap px-2"><Form form={t.form} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty text="No results for this league yet." />}
    </>
  );
}
