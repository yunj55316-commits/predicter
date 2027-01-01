"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import type { LiveEvent, LiveMatch, MatchExtra } from "@/lib/espn";
import type { StatGroup } from "@/lib/insights";
import { Crest } from "../Crest";
import { Icon } from "../icons";

export function Tabs({ tabs }: { tabs: { label: string; icon: string; content: ReactNode }[] }) {
  const [on, setOn] = useState(0);
  return (
    <div className="space-y-3">
      <div role="tablist" className="panel flex overflow-x-auto">
        {tabs.map((t, i) => (
          <button
            key={t.label} role="tab" aria-selected={on === i} onClick={() => setOn(i)}
            className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap border-b-2 px-4 py-3 text-xs font-bold transition ${on === i ? "border-sky-400 bg-sky-400/10 text-white" : "border-transparent text-slate-400 hover:text-white"}`}
          >
            <Icon name={t.icon} size={16} /> {t.label}
          </button>
        ))}
      </div>
      <div key={on} role="tabpanel" className="page-in">{tabs[on].content}</div>
    </div>
  );
}

const Pill = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) => (
  <button onClick={onClick} aria-pressed={on} className={`rounded-md px-3 py-1 text-[11px] font-bold transition ${on ? "bg-blue-600 text-white shadow-[0_0_14px_-2px_#2563eb]" : "bg-white/5 text-slate-300 hover:bg-white/10"}`}>
    {children}
  </button>
);

type Series = { last5: number[]; last10: number[]; season: number[] };

export function FormChart({ home, away }: { home: Series & { name: string }; away: Series & { name: string } }) {
  const [range, setRange] = useState<keyof Series>("last5");
  const [hover, setHover] = useState<number | null>(null);
  const n = Math.max(home[range].length, away[range].length);
  const W = 300, H = 150, L = 22, B = 16;
  const x = (i: number) => L + (n > 1 ? (i / (n - 1)) * (W - L - 8) : (W - L) / 2);
  const y = (v: number) => 8 + (1 - v / 3) * (H - B - 8);
  const lines = [
    { ...home, color: "#3b9dff" },
    { ...away, color: "#facc15" },
  ];
  return (
    <div>
      <div className="flex gap-1.5">
        {([["last5", "Last 5"], ["last10", "Last 10"], ["season", "Season"]] as const).map(([k, label]) => (
          <Pill key={k} on={range === k} onClick={() => { setRange(k); setHover(null); }}>{label}</Pill>
        ))}
      </div>
      <div className="mt-2 flex justify-center gap-4 text-[11px] font-semibold">
        {lines.map((l) => (
          <span key={l.name} className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ background: l.color }} />{l.name}{hover !== null && l[range][hover] !== undefined && ` ${l[range][hover].toFixed(2)}`}</span>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 w-full" role="img" aria-label="Rolling points per game">
        {[0, 1, 2, 3].map((v) => (
          <g key={v}>
            <line x1={L} x2={W - 4} y1={y(v)} y2={y(v)} stroke="#ffffff" strokeOpacity=".09" />
            <text x={6} y={y(v) + 3} fill="#8ea0c8" fontSize="9">{v}</text>
          </g>
        ))}
        {lines.map((l) => (
          <g key={`${l.name}-${range}`}>
            <polyline points={l[range].map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" stroke={l.color} strokeWidth="2.2" strokeLinejoin="round" pathLength={1} className="draw" style={{ filter: `drop-shadow(0 0 5px ${l.color})` }} />
            {n <= 10 && l[range].map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={hover === i ? 5 : 3} fill={l.color} />)}
          </g>
        ))}
        {Array.from({ length: n }, (_, i) => (
          <g key={i}>
            <rect x={x(i) - (W - L) / n / 2} y={0} width={(W - L) / n} height={H - B} fill="transparent" onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} />
            {(n <= 10 || i % 5 === 0) && <text x={x(i)} y={H - 3} fill="#8ea0c8" fontSize="9" textAnchor="middle">{i + 1}</text>}
          </g>
        ))}
      </svg>
      <p className="text-center text-[10px] text-slate-500">Points per game, rolling five matches</p>
    </div>
  );
}

export function StatTabs({ groups }: { groups: StatGroup[] }) {
  const [on, setOn] = useState(0);
  const group = groups[on];
  if (!group) return <p className="text-xs text-slate-400">No match statistics are published for this league yet.</p>;
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {groups.map((g, i) => <Pill key={g.id} on={on === i} onClick={() => setOn(i)}>{g.label}</Pill>)}
      </div>
      <div key={group.id} className="mt-3 flex items-end justify-around gap-2">
        {group.stats.map((s) => {
          const max = Math.max(s.h!, s.a!, 0.01);
          return (
            <div key={s.label} className="flex min-w-0 flex-1 flex-col items-center">
              <div className="flex h-28 items-end gap-1.5">
                {[[s.h!, "from-blue-700 to-sky-400"], [s.a!, "from-amber-600 to-yellow-300"]].map(([v, grad], i) => (
                  <div key={i} className="flex h-full w-6 flex-col justify-end text-center">
                    <span className="mb-1 text-[10px] font-bold tabular-nums text-white">{(v as number) < 10 ? (v as number).toFixed(1) : Math.round(v as number)}</span>
                    <div className={`grow-y rounded-t bg-gradient-to-t ${grad}`} style={{ height: `${((v as number) / max) * 78}%`, animationDelay: `${i * 0.1}s` }} />
                  </div>
                ))}
              </div>
              <p className="mt-1.5 text-center text-[10px] text-slate-400">{s.label}</p>
            </div>
          );
        })}
      </div>
      <p className="mt-1 text-center text-[10px] text-slate-500">Per match, this season{group.id === "xg" ? " (Model xG is this fixture)" : ""}</p>
    </div>
  );
}

export function Ring({ value, color = "#22c55e", size = 132 }: { value: number; color?: string; size?: number }) {
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <svg viewBox="0 0 42 42" className="h-full w-full -rotate-90">
        <circle cx="21" cy="21" r="15.9155" fill="none" stroke="#ffffff" strokeOpacity=".1" strokeWidth="4" />
        <circle cx="21" cy="21" r="15.9155" fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${value * 100} 100`} className="ring-in" style={{ filter: `drop-shadow(0 0 4px ${color})` }} />
        <circle cx="21" cy="21" r="19.6" fill="none" stroke={color} strokeOpacity=".45" strokeWidth=".4" strokeDasharray="2 3" className="spin-slow" />
      </svg>
      <span className="absolute inset-0 grid place-content-center text-3xl font-black text-white">{Math.round(value * 100)}%</span>
    </div>
  );
}

export function PlayerPhoto({ src, name }: { src: string | null; name: string }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken)
    return (
      <svg viewBox="0 0 24 24" className="h-full w-full text-sky-300/30" aria-label={name}>
        <path fill="currentColor" d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm-9 12a9 9 0 0 1 18 0H3Z" />
      </svg>
    );
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={name} onError={() => setBroken(true)} className="h-full w-full object-contain object-bottom" />;
}

const MARK: Record<LiveEvent["kind"], ReactNode> = {
  goal: <span className="text-white"><Icon name="ball" size={18} /></span>,
  yellow: <i className="block h-4 w-3 rounded-sm bg-yellow-400" />,
  red: <i className="block h-4 w-3 rounded-sm bg-red-500" />,
  sub: <span className="text-emerald-300"><Icon name="transfer" size={17} /></span>,
  info: <span className="text-slate-400"><Icon name="whistle" size={17} /></span>,
};

type Feed = { match: LiveMatch | null; extra: MatchExtra | null; others: LiveMatch[] };

export function LiveUpdates({ fixtureId, initial }: { fixtureId: string; initial: Feed }) {
  const [feed, setFeed] = useState(initial);
  useEffect(() => {
    const id = setInterval(async () => {
      if (document.hidden) return;
      try {
        const r = await fetch(`/api/live?fixture=${encodeURIComponent(fixtureId)}`);
        if (r.ok) setFeed(await r.json());
      } catch {
        // keep showing the last good data
      }
    }, 30_000);
    return () => clearInterval(id);
  }, [fixtureId]);

  const events = feed.match && feed.match.state !== "pre" ? (feed.extra?.events.length ? feed.extra.events : [...feed.match.events].reverse()) : [];
  const rank = { in: 0, post: 1, pre: 2 };
  const others = [...feed.others].sort((a, b) => rank[a.state] - rank[b.state] || (a.state === "post" ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));
  const live = feed.others.some((m) => m.state === "in") || feed.match?.state === "in";

  return (
    <section className="panel min-w-0 p-3.5">
      <div className="flex items-center justify-between">
        <h2 className="panel-title">Live Updates</h2>
        <span className={`flex items-center gap-1.5 text-[11px] font-extrabold ${live ? "text-green-400" : "text-slate-500"}`}>
          <i className={live ? "live-dot" : "h-2 w-2 rounded-full bg-slate-600"} /> {live ? "LIVE" : "No live games"}
        </span>
      </div>
      {events.length > 0 ? (
        <ul className="mt-2 max-h-64 divide-y divide-white/5 overflow-y-auto" aria-live="polite">
          {events.map((e, i) => (
            <li key={`${e.minute}-${e.title}-${i}`} className="event-in flex items-center gap-2.5 py-2 text-xs">
              <span className="grid w-5 place-items-center">{MARK[e.kind]}</span>
              <span className="w-9 tabular-nums text-slate-400">{e.minute}</span>
              <span className="min-w-0"><b className="block text-white">{e.title}</b><span className="text-slate-400">{e.detail}</span></span>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="mt-2 divide-y divide-white/5" aria-live="polite">
          {others.slice(0, 5).map((m) => (
            <li key={m.id} className="event-in flex items-center gap-2 py-2 text-xs">
              <span className={`w-11 shrink-0 text-[10px] font-bold ${m.state === "in" ? "text-green-400" : "text-slate-500"}`}>
                {m.state === "pre" ? new Date(m.date).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" }) : m.clock}
              </span>
              <span className="min-w-0 flex-1 space-y-1">
                {[m.home, m.away].map((s) => (
                  <span key={s.name} className="flex items-center gap-1.5">
                    <Crest name={s.name} src={s.logo} size={15} />
                    <span className="truncate font-semibold text-white">{s.name}</span>
                    <b className="ml-auto tabular-nums">{m.state === "pre" ? "" : s.score}</b>
                  </span>
                ))}
              </span>
            </li>
          ))}
          {!others.length && <li className="py-3 text-xs text-slate-400">The live feed is quiet or unreachable right now.</li>}
        </ul>
      )}
      <Link href="/live" className="mt-2 block text-center text-[11px] font-bold text-sky-300 hover:text-white">All live scores →</Link>
    </section>
  );
}
