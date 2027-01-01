import { PlayersTable } from "@/components/PlayersTable";
import { Empty, PageTitle, Panel } from "@/components/ui";
import { getAnalysis } from "@/lib/data";

export default async function PlayersPage() {
  const a = await getAnalysis();
  const out = a.players.filter((p) => p.status !== "a" && p.minutes > 450 && p.news).sort((x, y) => y.minutes - x.minutes).slice(0, 30);
  return (
    <>
      <PageTitle kicker="Players" title="Premier League player stats" sub="Goals, assists, expected goals and injury news. Player data is only available for the Premier League from this free source." />
      {a.players.length ? (
        <div className="space-y-4">
          <PlayersTable players={a.players} />
          <Panel title="🏥 Injury & suspension watch">
            <div className="grid gap-2 sm:grid-cols-2">
              {out.map((p) => (
                <div key={p.photo} className="rounded-xl bg-rose-400/5 px-3 py-2 text-sm">
                  <b className="text-white">{p.name}</b> <span className="text-xs text-slate-500">{p.team}</span>
                  <p className="text-xs text-rose-300">{p.news}</p>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      ) : <Empty text="Player feed unavailable right now. Try Refresh data on the home page." />}
    </>
  );
}
