import { Crest } from "@/components/Crest";
import { PlayerPhoto } from "@/components/dashboard/widgets";
import { PlayersTable } from "@/components/PlayersTable";
import { Empty, PageTitle, Panel } from "@/components/ui";
import { getAnalysis } from "@/lib/data";

export default async function PlayersPage() {
  const a = await getAnalysis();
  const out = a.players.filter((p) => p.status !== "a" && p.minutes > 450 && p.news).sort((x, y) => y.minutes - x.minutes).slice(0, 30);
  const stars = [...a.players].sort((x, y) => y.goals + y.assists - (x.goals + x.assists) || y.xg - x.xg).slice(0, 4);
  const top = Math.max(1, ...stars.map((p) => p.goals + p.assists));
  return (
    <>
      <PageTitle kicker="Players" title="Premier League player stats" sub="Goals, assists, expected goals and injury news. Player data is only available for the Premier League from this free source." />
      {a.players.length ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {stars.map((p, i) => (
              <article key={p.photo} className="panel lift rise overflow-hidden p-3" style={{ animationDelay: `${i * 0.1}s` }}>
                <p className="flex items-center gap-2 text-xs font-bold text-slate-300"><Crest name={p.team} size={24} /> #{i + 1} · {p.team}</p>
                <div className="crest-float mx-auto my-1 h-32"><PlayerPhoto name={p.name} src={`https://resources.premierleague.com/premierleague25/photos/players/110x140/${p.photo}.png`} /></div>
                <p className="truncate text-lg font-black text-white">{p.name}</p>
                <p className="text-xs text-slate-400">{p.goals} goals · {p.assists} assists · {p.xg.toFixed(1)} xG</p>
                <div className="mt-2 h-1.5 rounded-full bg-white/10"><div className="grow h-full rounded-full bg-gradient-to-r from-blue-600 to-sky-300" style={{ width: `${((p.goals + p.assists) / top) * 100}%` }} /></div>
              </article>
            ))}
          </div>
          <PlayersTable players={a.players} />
          <Panel title="Injury & suspension watch">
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
      ) : <Empty text="Player feed unavailable right now. Try Refresh data in the menu." />}
    </>
  );
}
