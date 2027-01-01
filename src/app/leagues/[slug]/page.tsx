import { and, asc, eq, gte } from "drizzle-orm";
import { notFound } from "next/navigation";
import MatchBoard from "@/components/MatchBoard";
import { FormPills, Panel, TeamLink } from "@/components/ui";
import { db } from "@/db";
import { matches } from "@/db/schema";
import { requestTime, standings } from "@/lib/analysis";
import { toBoard } from "@/lib/board";
import { LEAGUE_MAP } from "@/lib/leagues";
import { getModel, predictMany } from "@/lib/model";

export const dynamic = "force-dynamic";

export default async function LeaguePage({ params }: PageProps<"/leagues/[slug]">) {
  const { slug } = await params;
  const league = LEAGUE_MAP.get(slug);
  if (!league) notFound();
  const { rows } = await getModel();
  const table = league.table ? standings(rows, slug) : [];
  const upcoming = await db
    .select()
    .from(matches)
    .where(and(eq(matches.league, slug), gte(matches.date, new Date(requestTime() - 12 * 3600_000))))
    .orderBy(asc(matches.date))
    .limit(60);
  const board = (await predictMany(upcoming)).map(toBoard);

  return (
    <div className="space-y-5">
      <h1 className="display text-4xl">{league.name}</h1>
      {table.length > 0 && (
        <Panel title="Table" sub="Calculated from scanned league results; points deductions and tie-break rules are not applied.">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="text-left text-slate-400">
                <tr>
                  {["#", "Team", "P", "W", "D", "L", "GF", "GA", "Pts", "Form"].map((h) => (
                    <th key={h} className="p-2">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.map((t, i) => (
                  <tr key={t.id} className="border-t border-white/5">
                    <td className="p-2 text-slate-500">{i + 1}</td>
                    <td className="p-2 font-medium">
                      <TeamLink id={t.id}>{t.name}</TeamLink>
                    </td>
                    {[t.p, t.w, t.d, t.l, t.gf, t.ga].map((v, k) => (
                      <td key={k} className="p-2">
                        {v}
                      </td>
                    ))}
                    <td className="p-2 font-bold text-lime-300">{t.pts}</td>
                    <td className="p-2">
                      <FormPills form={t.form} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      <h2 className="display text-3xl">Coming up</h2>
      {board.length ? <MatchBoard matches={board} /> : <p className="panel text-slate-400">No scheduled fixtures in the feed right now.</p>}
    </div>
  );
}
