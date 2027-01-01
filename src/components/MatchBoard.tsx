"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import LocalTime from "./LocalTime";
import { Crest, ProbBar, pct } from "./ui";

export type BoardMatch = {
  id: string;
  date: string;
  league: string;
  competition: string;
  state: string;
  status: string;
  home: string;
  away: string;
  homeLogo: string | null;
  awayLogo: string | null;
  score: string | null;
  p: { home: number; draw: number; away: number };
  pick: string;
  tip: string;
  confidence: string;
  over25: number;
  btts: number;
  thin: boolean;
};

const noop = () => () => {};
export const confidenceStyle: Record<string, string> = {
  High: "bg-lime-300 text-slate-950",
  Medium: "bg-cyan-300 text-slate-950",
  Low: "bg-slate-700 text-slate-200",
};

export default function MatchBoard({ matches }: { matches: BoardMatch[] }) {
  // Dates are grouped in the visitor's time zone once hydrated.
  const local = useSyncExternalStore(noop, () => true, () => false);
  const dayKey = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: local ? undefined : "UTC" }).format(new Date(iso));
  const days = [...new Set(matches.map((m) => dayKey(m.date)))].sort();
  const [picked, setDay] = useState<string | null>(null);
  const [league, setLeague] = useState("all");
  const [q, setQ] = useState("");
  const [conf, setConf] = useState("all");
  const [sort, setSort] = useState("time");
  const [limit, setLimit] = useState(45);
  const today = dayKey(new Date().toISOString());
  const day = picked ?? (days.find((d) => d >= today) || days[0]);
  const leagues = useMemo(() => [...new Map(matches.map((m) => [m.competition, m.competition])).keys()].sort(), [matches]);

  const list = matches
    .filter((m) => (q ? `${m.home} ${m.away} ${m.competition}`.toLowerCase().includes(q.toLowerCase()) : day === "week" || dayKey(m.date) === day))
    .filter((m) => league === "all" || m.competition === league)
    .filter((m) => conf === "all" || (m.confidence === conf && !m.thin));
  const order: Record<string, number> = { in: 0, pre: 1, post: 2, off: 3 };
  if (sort === "time") list.sort((a, b) => order[a.state] - order[b.state] || a.date.localeCompare(b.date));
  if (sort === "prob") list.sort((a, b) => Number(a.thin) - Number(b.thin) || Math.max(b.p.home, b.p.away) - Math.max(a.p.home, a.p.away));
  if (sort === "over") list.sort((a, b) => Number(a.thin) - Number(b.thin) || b.over25 - a.over25);
  if (sort === "btts") list.sort((a, b) => Number(a.thin) - Number(b.thin) || b.btts - a.btts);

  const label = (d: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

  return (
    <div>
      <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
        {[...days, "week"].map((d) => (
          <button
            key={d}
            onClick={() => (setDay(d), setLimit(45))}
            className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold ${d === day ? "bg-lime-300 text-slate-950" : "border border-white/15 text-slate-300"}`}
          >
            {d === "week" ? "All upcoming" : d === today ? "Today" : label(d)}
          </button>
        ))}
      </div>
      <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-4">
        <input className="field" placeholder="Search team or league…" aria-label="Search matches" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="field" aria-label="Competition" value={league} onChange={(e) => setLeague(e.target.value)}>
          <option value="all">All competitions</option>
          {leagues.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
        <select className="field" aria-label="Confidence" value={conf} onChange={(e) => setConf(e.target.value)}>
          <option value="all">Any confidence</option>
          <option value="High">High confidence</option>
          <option value="Medium">Medium confidence</option>
          <option value="Low">Low confidence</option>
        </select>
        <select className="field" aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="time">Sort: kick-off</option>
          <option value="prob">Sort: strongest favourite</option>
          <option value="over">Sort: over 2.5 goals</option>
          <option value="btts">Sort: both teams score</option>
        </select>
      </div>
      {!list.length && <p className="panel text-slate-400">No matches for these filters yet.</p>}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {list.slice(0, limit).map((m) => (
          <Link key={m.id} href={`/match/${m.id}`} className="panel card-pop block !p-4">
            <div className="mb-3 flex items-center justify-between gap-2 text-xs text-slate-400">
              <span className="truncate">{m.competition}</span>
              <span className="shrink-0">
                {m.state === "in" ? <b className="text-pink-400">● LIVE {m.status}</b> : m.state === "post" ? "Full time" : m.state === "off" ? m.status : <LocalTime iso={m.date} mode={day === "week" || q ? "full" : "time"} />}
              </span>
            </div>
            {[
              [m.home, m.homeLogo, 0],
              [m.away, m.awayLogo, 1],
            ].map(([name, logo, i]) => (
              <div key={i as number} className="mb-1.5 flex items-center gap-2.5">
                <Crest src={logo as string | null} name={name as string} size={24} />
                <span className="truncate font-semibold">{name}</span>
                {m.score && <b className="display ml-auto text-2xl">{m.score.split("-")[i as number]}</b>}
              </div>
            ))}
            {m.thin ? (
              <p className="mt-3 text-xs text-slate-500">Not enough history for a reliable forecast.</p>
            ) : (
              <>
                <div className="mt-3">
                  <ProbBar {...m.p} />
                </div>
                <div className="mt-3 flex items-center justify-between gap-2 text-xs">
                  <span className="truncate">
                    Tip: <b>{m.pick}</b> · {m.tip}
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 font-bold ${confidenceStyle[m.confidence]}`}>{m.confidence}</span>
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  Over 2.5: {pct(m.over25)} · Both score: {pct(m.btts)}
                </div>
              </>
            )}
          </Link>
        ))}
      </div>
      {list.length > limit && (
        <button onClick={() => setLimit(limit + 60)} className="mx-auto mt-5 block rounded-full bg-lime-300 px-6 py-2 font-bold text-slate-950">
          Show more ({list.length - limit})
        </button>
      )}
    </div>
  );
}
