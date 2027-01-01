import { Crest } from "@/components/Crest";
import { Empty, PageTitle, Panel } from "@/components/ui";
import { getAnalysis } from "@/lib/data";
import { getNews, type Article } from "@/lib/espn";

export default async function InjuriesPage() {
  const a = await getAnalysis();
  const news = await getNews("E0").catch((): Article[] => []);
  const hurt = a.players.filter((p) => p.news && p.status !== "a" && p.status !== "u" && p.minutes > 0);
  const teams = [...Map.groupBy(hurt, (p) => p.team)].sort((x, y) => x[0].localeCompare(y[0]));
  const tone = (chance: number | null) => (chance === null || chance === 0 ? "bg-red-500" : chance < 75 ? "bg-amber-400" : "bg-green-500");
  return (
    <>
      <PageTitle kicker="Injury news" title="Who is fit and who is not" sub="Premier League fitness flags from the Fantasy Premier League feed, with the latest ESPN headlines. Other leagues have no free injury feed." />
      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_22rem]">
        {teams.length ? (
          <div className="grid gap-3 md:grid-cols-2">
            {teams.map(([team, players]) => (
              <section key={team} className="panel rise p-3.5">
                <h2 className="panel-title mb-2 flex items-center gap-2"><Crest name={team} size={28} />{team}<span className="ml-auto text-xs text-slate-400">{players.length}</span></h2>
                <ul className="space-y-2">
                  {players.sort((x, y) => y.minutes - x.minutes).map((p) => (
                    <li key={p.photo} className="text-xs">
                      <div className="flex justify-between gap-2"><b className="text-white">{p.name}</b><span className="text-slate-400">{p.chance === null ? "No date" : `${p.chance}% to play`}</span></div>
                      <p className="text-slate-400">{p.news}</p>
                      <div className="mt-1 h-1 rounded-full bg-white/10"><div className={`grow h-full rounded-full ${tone(p.chance)}`} style={{ width: `${Math.max(4, p.chance ?? 0)}%` }} /></div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : <Empty text="No injury flags are available right now." />}
        <Panel title="Latest headlines">
          <ul className="space-y-3">
            {news.map((n) => (
              <li key={n.url + n.headline}>
                <a href={n.url} target="_blank" rel="noreferrer" className="group block">
                  {n.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={n.image} alt="" loading="lazy" className="mb-1.5 aspect-video w-full rounded-lg object-cover transition group-hover:brightness-125" />
                  )}
                  <b className="text-sm text-white group-hover:text-sky-300">{n.headline}</b>
                  <p className="text-xs text-slate-400">{n.description}</p>
                </a>
              </li>
            ))}
            {!news.length && <li className="text-xs text-slate-400">Headlines are unavailable right now.</li>}
          </ul>
        </Panel>
      </div>
    </>
  );
}
