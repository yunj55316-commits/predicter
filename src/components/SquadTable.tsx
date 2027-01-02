"use client";

import Link from "next/link";
import { useState } from "react";
import type { SquadPlayer } from "@/lib/teams";

const COLS = [
  ["apps", "Apps"], ["goals", "Goals"], ["assists", "Assists"], ["shots", "Shots"], ["sot", "On target"],
  ["yellows", "Yellow"], ["reds", "Red"], ["fouls", "Fouls"], ["saves", "Saves"],
] as const;
type Key = (typeof COLS)[number][0];

/** Sortable, searchable player stats. Pass a league code to link each club. */
export function SquadTable({ players, league, sortBy = "apps" }: { players: SquadPlayer[]; league?: string; sortBy?: Key }) {
  const [sort, setSort] = useState<Key>(sortBy);
  const [pos, setPos] = useState("");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(50);
  const q = query.trim().toLowerCase();
  const list = players
    .filter((p) => (!pos || p.pos === pos) && (!q || `${p.name} ${p.team}`.toLowerCase().includes(q)))
    .sort((a, b) => b[sort] - a[sort] || b.goals - a.goals || b.apps - a.apps || a.name.localeCompare(b.name));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search player or club…" aria-label="Search players" className="min-w-48 flex-1" />
        {["", "GK", "DEF", "MID", "FWD"].map((p) => (
          <button key={p} onClick={() => setPos(p)} aria-pressed={pos === p} className={`chip ${pos === p ? "chip-on" : ""}`}>{p || "All"}</button>
        ))}
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm tabular-nums">
          <thead className="text-xs uppercase text-slate-500">
            <tr>
              <th className="px-3 py-3 text-left">Player</th>
              <th>Pos</th><th>Age</th>
              {COLS.map(([k, label]) => (
                <th key={k} className="px-2" aria-sort={sort === k ? "descending" : undefined}>
                  <button onClick={() => setSort(k)} className={`uppercase ${sort === k ? "text-sky-300" : ""}`}>{label}{sort === k ? " ▾" : ""}</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="text-center">
            {list.slice(0, limit).map((p) => (
              <tr key={`${p.teamId}-${p.id}`} className="border-t border-white/5 hover:bg-white/5">
                <td className="px-3 py-2 text-left">
                  <span className="font-semibold text-white">{p.jersey && <span className="mr-1.5 inline-block w-5 text-right text-xs text-slate-500">{p.jersey}</span>}{p.name}</span>
                  {p.injury && <span className="ml-2 rounded-full bg-rose-500/20 px-2 text-[10px] font-bold text-rose-300">{p.injury}</span>}
                  {league && <Link href={`/team/${league}/${p.teamId}`} className="block text-xs text-slate-500 hover:text-sky-300">{p.team}</Link>}
                </td>
                <td>{p.pos}</td><td>{p.age ?? "–"}</td>
                {COLS.map(([k]) => <td key={k} className={sort === k ? "font-black text-emerald-300" : ""}>{p[k]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!list.length && <p className="text-sm text-slate-400">No players match.</p>}
      {list.length > limit && <button onClick={() => setLimit(limit + 100)} className="chip">Show more ({list.length - limit} left)</button>}
    </div>
  );
}
