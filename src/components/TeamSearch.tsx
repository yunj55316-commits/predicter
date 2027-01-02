"use client";

import Link from "next/link";
import { useState } from "react";
import { Crest } from "./Crest";

export type TeamCard = {
  league: string; leagueName: string; id: string; name: string;
  rank: number; pts: number; p: number; rating: number; attack: number; defence: number;
};

const SORTS = { rating: "Power rating", attack: "Best attack", defence: "Best defence", ppg: "Points per game" } as const;

export function TeamSearch({ teams }: { teams: TeamCard[] }) {
  const [query, setQuery] = useState("");
  const [league, setLeague] = useState("");
  const [sort, setSort] = useState<keyof typeof SORTS>("rating");
  const [limit, setLimit] = useState(48);
  const ppg = (t: TeamCard) => t.pts / (t.p || 1);
  const list = teams
    .filter((t) => (!league || t.league === league) && t.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => (sort === "ppg" ? ppg(b) - ppg(a) : sort === "defence" ? a.defence - b.defence : b[sort] - a[sort]));
  const leagues = [...new Map(teams.map((t) => [t.league, t.leagueName]))];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search any club…" aria-label="Search clubs" className="min-w-48 flex-1" />
        <select value={league} onChange={(e) => setLeague(e.target.value)} aria-label="League">
          <option value="">All leagues</option>
          {leagues.map(([code, name]) => <option key={code} value={code}>{name} ({code})</option>)}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORTS)} aria-label="Sort by">
          {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <p className="text-xs text-slate-400">{list.length} clubs. Attack and defence compare goals expected for and against with the league average (1.00).</p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {list.slice(0, limit).map((t) => (
          <Link key={`${t.league}-${t.id}`} href={`/team/${t.league}/${t.id}`} className="panel lift block p-3">
            <div className="flex items-center gap-3">
              <Crest name={t.name} size={38} />
              <div className="min-w-0">
                <p className="truncate font-bold text-white">{t.name}</p>
                <p className="truncate text-xs text-slate-400">{t.leagueName} · #{t.rank} · {t.pts} pts</p>
              </div>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-1 text-center text-xs tabular-nums">
              <span className="rounded-lg bg-white/5 py-1"><b className="block text-sm text-sky-300">{t.rating}</b>Rating</span>
              <span className="rounded-lg bg-white/5 py-1"><b className="block text-sm text-green-300">{t.attack.toFixed(2)}</b>Attack</span>
              <span className="rounded-lg bg-white/5 py-1"><b className="block text-sm text-amber-300">{t.defence.toFixed(2)}</b>Conceding</span>
            </div>
          </Link>
        ))}
      </div>
      {list.length > limit && <button onClick={() => setLimit(limit + 96)} className="chip">Show more clubs</button>}
    </div>
  );
}
