"use client";

import { useState } from "react";
import { LEAGUE_MAP, LEAGUES } from "@/lib/leagues";
import { MatchCard, type CardData } from "./MatchCard";

const PAGE = 12;

export function MatchExplorer({ cards }: { cards: CardData[] }) {
  const [league, setLeague] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("time");
  const [day, setDay] = useState("");
  const [shown, setShown] = useState(PAGE);
  const days = [...new Set(cards.map((c) => c.kickoff.slice(0, 10)))];
  const list = cards
    .filter((c) => (!league || c.league === league) && (!day || c.kickoff.startsWith(day)))
    .filter((c) => `${c.home} ${c.away} ${LEAGUE_MAP[c.league].name} ${LEAGUE_MAP[c.league].country}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) =>
      sort === "conf" ? b.confidence - a.confidence
        : sort === "value" ? (b.edge ?? -1) - (a.edge ?? -1)
          : sort === "goals" ? b.over - a.over
            : a.kickoff.localeCompare(b.kickoff),
    );
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2">
        <input placeholder="Search team or country…" value={q} onChange={(e) => setQ(e.target.value)} className="min-w-52 flex-1" />
        <select value={league} onChange={(e) => setLeague(e.target.value)} aria-label="League">
          <option value="">All leagues</option>
          {LEAGUES.filter((l) => cards.some((c) => c.league === l.code)).map((l) => (
            <option key={l.code} value={l.code}>{l.country} · {l.name}</option>
          ))}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
          <option value="time">Kick-off time</option>
          <option value="conf">Most confident</option>
          <option value="value">Best value</option>
          <option value="goals">Most goals likely</option>
        </select>
      </div>
      <div className="chips mb-5 flex flex-wrap gap-2">
        {["", ...days].map((d) => (
          <button
            key={d || "all"} onClick={() => { setDay(d); setShown(PAGE); }}
            className={`rounded-full px-3 py-1.5 text-xs font-bold ${day === d ? "chip-on" : "bg-white/5 text-slate-300"}`}
          >
            {d ? new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }) : `All (${cards.length})`}
          </button>
        ))}
      </div>
      {list.length ? (
        <>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.slice(0, shown).map((c, i) => <MatchCard key={c.id} m={c} delay={Math.min(i % PAGE, 12) * 0.04} />)}
        </div>
        {list.length > shown && (
          <button className="btn-ghost mx-auto mt-5 flex" onClick={() => setShown(shown + PAGE)}>Show more ({list.length - shown} left)</button>
        )}
        </>
      ) : (
        <p className="card p-8 text-center text-slate-400">No matches for that filter.</p>
      )}
    </div>
  );
}
