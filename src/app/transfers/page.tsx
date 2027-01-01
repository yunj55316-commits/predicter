import Link from "next/link";
import { connection } from "next/server";
import { Crest } from "@/components/Crest";
import { Icon } from "@/components/icons";
import { Empty, PageTitle } from "@/components/ui";
import { getNews, getTransfers, type Article, type Transfer } from "@/lib/espn";
import { LEAGUE_MAP } from "@/lib/leagues";

const CODES = ["E0", "SP1", "I1", "D1", "F1", "E1"];

export default async function TransfersPage({ searchParams }: { searchParams: Promise<{ league?: string; all?: string }> }) {
  await connection();
  const { league: q = "E0", all } = await searchParams;
  const code = CODES.includes(q) ? q : "E0";
  const [list, news] = await Promise.all([
    getTransfers(code).catch((e): Transfer[] => {
      console.error("Transfer feed failed", code, e);
      return [];
    }),
    getNews(code).catch((): Article[] => []),
  ]);
  const limit = all ? list.length : 20;
  const talk = news.filter((n) => /transfer|sign|loan|bid|deal|window|move/i.test(`${n.headline} ${n.description}`)).slice(0, 4);
  // eslint-disable-next-line react-hooks/purity
  const old = list.length > 0 && Date.now() - Date.parse(list[0].date) > 60 * 86_400_000;
  const latest = list.length ? new Date(list[0].date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "";
  return (
    <>
      <PageTitle kicker="Transfers" title={`${LEAGUE_MAP[code].name} transfer centre`} sub="Moves listed by ESPN, newest first, with current transfer headlines." />
      <div className="chips mb-4 flex flex-wrap gap-2">
        {CODES.map((c) => (
          <Link key={c} href={`/transfers?league=${c}`} className={`chip ${c === code ? "chip-on" : ""}`}>{LEAGUE_MAP[c].name}</Link>
        ))}
      </div>
      {talk.length > 0 && (
        <div className="mb-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          {talk.map((n) => (
            <a key={n.headline} href={n.url} target="_blank" rel="noreferrer" className="panel lift rise block p-3.5">
              <p className="text-[10px] font-black uppercase tracking-widest text-amber-300">Latest headline</p>
              <b className="mt-1 block text-sm text-white">{n.headline}</b>
            </a>
          ))}
        </div>
      )}
      {old && (
        <p className="mb-3 rounded-lg bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
          <Icon name="alert" size={14} /> The free feed has no completed moves newer than {latest}. The list below is not up to date.
        </p>
      )}
      {list.length ? (
        <ul className="grid gap-2.5 lg:grid-cols-2">
          {list.slice(0, limit).map((t, i) => (
            <li key={`${t.player}-${t.date}-${i}`} className="panel lift rise p-3.5" style={{ animationDelay: `${Math.min(i, 12) * 0.04}s` }}>
              <div className="flex items-center justify-between gap-2">
                <b className="truncate text-white">{t.player}</b>
                <span className="shrink-0 rounded-full bg-sky-400/15 px-2.5 py-0.5 text-xs font-bold text-sky-200">{t.fee}</span>
              </div>
              <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-xs text-slate-300">
                <span className="flex min-w-0 items-center gap-2"><Crest name={t.from} src={t.fromLogo} size={26} /><span className="truncate">{t.from}</span></span>
                <span className="text-green-400"><Icon name="arrow" size={18} /></span>
                <span className="flex min-w-0 items-center justify-end gap-2"><span className="truncate">{t.to}</span><Crest name={t.to} src={t.toLogo} size={26} /></span>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">{new Date(t.date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" })}</p>
            </li>
          ))}
        </ul>
      ) : <Empty text="The transfer feed has nothing for this league right now." />}
      {list.length > limit && (
        <div className="mt-4 text-center">
          <Link href={`/transfers?league=${code}&all=1`} scroll={false} className="btn-ghost">Show all {list.length} moves</Link>
        </div>
      )}
    </>
  );
}
