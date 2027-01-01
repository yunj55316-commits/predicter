"use client";

import Link from "next/link";
import { useState } from "react";
import { LocalTime } from "./live";

export type ScanRow = {
  id: string;
  match: string;
  league: string;
  kickoff: string;
  market: string;
  label: string;
  prob: number;
  fair: number;
  best: number;
  avg: number | null;
  model: number;
  implied: number | null;
  edge: number;
};

export function Scanner({ rows }: { rows: ScanRow[] }) {
  const [market, setMarket] = useState("");
  const [minEdge, setMinEdge] = useState("0");
  const [maxOdds, setMaxOdds] = useState("8");
  const [stake, setStake] = useState("10");
  const list = rows
    .filter((r) => (!market || r.market === market) && r.edge >= Number(minEdge) && r.best <= Number(maxOdds))
    .sort((a, b) => b.edge - a.edge);
  const p = (x: number) => `${(x * 100).toFixed(0)}%`;
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-3 text-xs text-slate-400">
        <label className="grid gap-1">Market
          <select value={market} onChange={(e) => setMarket(e.target.value)}>
            <option value="">All markets</option>
            <option value="H">Home win</option>
            <option value="D">Draw</option>
            <option value="A">Away win</option>
            <option value="O">Over 2.5</option>
            <option value="U">Under 2.5</option>
          </select>
        </label>
        <label className="grid gap-1">Minimum edge
          <select value={minEdge} onChange={(e) => setMinEdge(e.target.value)}>
            <option value="-10">Show everything</option>
            <option value="0">Positive only</option>
            <option value="0.02">+2% or better</option>
            <option value="0.05">+5% or better</option>
          </select>
        </label>
        <label className="grid gap-1">Max odds
          <select value={maxOdds} onChange={(e) => setMaxOdds(e.target.value)}>
            {["2", "3.5", "8", "1000"].map((v) => <option key={v} value={v}>{v === "1000" ? "Any" : v}</option>)}
          </select>
        </label>
        <label className="grid gap-1">Stake (£)
          <input type="number" min="0" value={stake} onChange={(e) => setStake(e.target.value)} className="w-24" />
        </label>
        <span className="ml-auto pb-2">{list.length} of {rows.length} prices</span>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="text-left text-xs uppercase text-slate-500">
            <tr>
              {["Match", "Bet", "Best odds", "Average", "Our odds", "Bookies %", "Model %", "Our %", "Edge", "Returns"].map((h) => (
                <th key={h} className="px-3 py-3">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {list.slice(0, 200).map((r) => (
              <tr key={r.id + r.market} className="border-t border-white/5 hover:bg-white/5">
                <td className="px-3 py-2.5">
                  <Link href={`/match/${r.id}`} className="font-semibold text-white hover:text-emerald-300">{r.match}</Link>
                  <div className="text-xs text-slate-500">{r.league} · <LocalTime iso={r.kickoff} short /></div>
                </td>
                <td className="px-3">{r.label}</td>
                <td className="px-3 font-black text-white">{r.best.toFixed(2)}</td>
                <td className="px-3 text-slate-400">{r.avg?.toFixed(2) ?? "–"}</td>
                <td className="px-3 text-emerald-300">{r.fair.toFixed(2)}</td>
                <td className="px-3 text-slate-400">{r.implied === null ? "–" : p(r.implied)}</td>
                <td className="px-3 text-slate-400">{p(r.model)}</td>
                <td className="px-3 font-bold">{p(r.prob)}</td>
                <td className="px-3">
                  <span className={`rounded-md px-2 py-0.5 font-bold ${r.edge >= 0.02 ? "bg-emerald-400/20 text-emerald-300" : r.edge >= 0 ? "bg-amber-400/15 text-amber-300" : "text-slate-500"}`}>
                    {r.edge >= 0 ? "+" : ""}{(r.edge * 100).toFixed(1)}%
                  </span>
                </td>
                <td className="px-3">£{(r.best * Number(stake || 0)).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && <p className="p-8 text-center text-slate-400">No prices pass those filters. Often the right bet is no bet.</p>}
        {list.length > 200 && <p className="p-3 text-center text-xs text-slate-500">Showing the top 200. Narrow the filters to see others.</p>}
      </div>
    </div>
  );
}
