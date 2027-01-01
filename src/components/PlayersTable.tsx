"use client";

import { useState } from "react";
import type { Player } from "@/lib/sync";

const COLS = [
  ["goals", "Goals"], ["assists", "Assists"], ["xg", "xG"], ["xa", "xA"],
  ["form", "Form"], ["ict", "Threat index"], ["minutes", "Mins"],
] as const;

export function PlayersTable({ players }: { players: Player[] }) {
  const [sort, setSort] = useState<(typeof COLS)[number][0]>("goals");
  const [q, setQ] = useState("");
  const [pos, setPos] = useState("");
  const list = players
    .filter((p) => (!pos || p.pos === pos) && `${p.name} ${p.team}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b[sort] - a[sort])
    .slice(0, 50);
  const max = Math.max(...list.map((p) => p[sort]), 1);
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2">
        <input placeholder="Search player or team…" value={q} onChange={(e) => setQ(e.target.value)} className="min-w-52 flex-1" />
        <select value={pos} onChange={(e) => setPos(e.target.value)} aria-label="Position">
          <option value="">All positions</option>
          {["GK", "DEF", "MID", "FWD"].map((x) => <option key={x}>{x}</option>)}
        </select>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm tabular-nums">
          <thead className="text-xs uppercase text-slate-500">
            <tr>
              <th className="px-3 py-3 text-left">Player</th>
              {COLS.map(([k, label]) => (
                <th key={k} className="px-2">
                  <button onClick={() => setSort(k)} className={`uppercase ${sort === k ? "text-emerald-300" : "hover:text-white"}`}>{label}{sort === k && " ▼"}</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="text-center">
            {list.map((p, i) => (
              <tr key={p.photo} className="border-t border-white/5 hover:bg-white/5">
                <td className="px-3 py-2 text-left">
                  <span className="mr-2 text-slate-500">{i + 1}</span>
                  <b className="text-white">{p.name}</b> <span className="text-xs text-slate-500">{p.team} · {p.pos}</span>
                  <div className="mt-1 h-1 w-48 rounded-full bg-slate-800"><div className="h-full rounded-full bg-emerald-400 transition-all duration-500" style={{ width: `${Math.max(0, p[sort] / max) * 100}%` }} /></div>
                </td>
                {COLS.map(([k]) => <td key={k} className={sort === k ? "font-black text-emerald-300" : "text-slate-300"}>{p[k]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
