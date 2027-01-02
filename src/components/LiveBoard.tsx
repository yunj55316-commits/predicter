"use client";

import { useEffect, useRef, useState } from "react";
import type { LiveMatch } from "@/lib/espn";
import { Crest } from "./Crest";
import { ProbBar } from "./ui";
import { LEAGUE_MAP } from "@/lib/leagues";
import { Icon } from "./icons";

export function LiveBoard({ leagues }: { leagues: { code: string; name: string; matches: LiveMatch[] }[] }) {
  const [code, setCode] = useState((leagues.find((l) => l.matches.some((m) => m.state === "in")) ?? leagues[0]).code);
  const [data, setData] = useState<Record<string, LiveMatch[]>>(Object.fromEntries(leagues.map((l) => [l.code, l.matches])));
  const [goal, setGoal] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const scores = useRef(new Map(leagues.flatMap((l) => l.matches).map((m) => [m.id, m.home.score + m.away.score])));

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (document.hidden) return;
      try {
        const r = await fetch(`/api/live?league=${code}`);
        if (!r.ok) throw new Error(String(r.status));
        const { matches } = (await r.json()) as { matches: LiveMatch[] };
        if (cancelled) return;
        for (const m of matches) {
          const total = m.home.score + m.away.score;
          const before = scores.current.get(m.id);
          if (before !== undefined && total > before) setGoal(`${m.home.name} ${m.home.score}-${m.away.score} ${m.away.name}`);
          scores.current.set(m.id, total);
        }
        setData((d) => ({ ...d, [code]: matches }));
        setStale(false);
      } catch {
        if (!cancelled) setStale(true);
      }
    };
    load();
    const id = setInterval(load, 30_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [code]);

  useEffect(() => {
    if (!goal) return;
    const id = setTimeout(() => setGoal(null), 4500);
    return () => clearTimeout(id);
  }, [goal]);

  const list = data[code] ?? [];
  return (
    <div className="space-y-3">
      <div className="chips flex flex-wrap gap-2">
        {leagues.map((l) => (
          <button key={l.code} onClick={() => setCode(l.code)} className={`chip ${l.code === code ? "chip-on" : ""}`}>
            {LEAGUE_MAP[l.code].flag} {l.name}
            {(data[l.code] ?? []).some((m) => m.state === "in") && <i className="live-dot ml-1.5 inline-block" />}
          </button>
        ))}
      </div>
      {stale && <p className="text-xs text-amber-300">The live feed did not answer. Showing the last scores received.</p>}
      <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
        {list.map((m, i) => (
          <article key={m.id} className={`panel rise p-4 ${m.state === "in" ? "!border-green-400/60 shadow-[0_0_26px_-8px_#22c55e]" : ""}`} style={{ animationDelay: `${i * 0.04}s` }}>
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" }).format(new Date(m.date))}</span>
              {m.state === "in" ? <span className="flex items-center gap-1.5 font-extrabold text-green-400"><i className="live-dot" /> {m.clock}</span> : <span>{m.state === "post" ? "Full time" : "Upcoming"}</span>}
            </div>
            <div className="mt-3 space-y-2">
              {[m.home, m.away].map((s) => (
                <div key={s.name} className="flex items-center gap-3">
                  <Crest name={s.name} src={s.logo} size={30} />
                  <span className="truncate font-bold text-white">{s.name}</span>
                  <span key={s.score} className="score-digit ml-auto text-2xl font-black tabular-nums text-white">{m.state === "pre" ? "–" : s.score}</span>
                </div>
              ))}
            </div>
            {m.forecast && (
              <div className="mt-3 border-t border-white/10 pt-2">
                <p className="mb-1 text-[11px] font-bold uppercase text-slate-500">{m.forecast.live ? "Live estimate of the final result" : "Pre-match prediction"}</p>
                <ProbBar h={m.forecast.H} d={m.forecast.D} a={m.forecast.A} />
              </div>
            )}
            {m.events.length > 0 && (
              <>
                <button onClick={() => setOpen(open === m.id ? null : m.id)} aria-expanded={open === m.id} className="mt-3 flex items-center gap-1 text-xs font-bold text-sky-300">
                  Match events ({m.events.length}) <Icon name="chevron" size={13} className={open === m.id ? "rotate-180" : ""} />
                </button>
                {open === m.id && (
                  <ul className="mt-2 space-y-1 border-t border-white/10 pt-2 text-xs">
                    {m.events.map((e, k) => (
                      <li key={k} className="event-in flex gap-2">
                        <span className="w-9 tabular-nums text-slate-500">{e.minute}</span>
                        <i className={`mt-0.5 h-3 w-2 shrink-0 rounded-sm ${e.kind === "goal" ? "!h-2 !rounded-full bg-green-400" : e.kind === "red" ? "bg-red-500" : e.kind === "yellow" ? "bg-yellow-400" : "bg-slate-500"}`} />
                        <span className="text-white">{e.title}</span><span className="text-slate-400">{e.detail}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </article>
        ))}
      </div>
      {!list.length && <p className="panel p-8 text-center text-sm text-slate-400">No matches are listed for this league right now.</p>}

      {goal && (
        <div role="status" className="pointer-events-none fixed inset-0 z-50 grid place-items-center">
          <div className="goal-flash absolute inset-0" />
          <div className="slam rounded-2xl bg-[#050b24]/95 px-10 py-6 text-center ring-2 ring-green-400">
            <p className="text-6xl font-black italic text-white">GOAL!</p>
            <p className="mt-2 font-bold text-sky-300">{goal}</p>
          </div>
        </div>
      )}
    </div>
  );
}
