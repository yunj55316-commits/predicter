"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { LiveTable as Table, Split } from "@/lib/teams";
import { Crest } from "./Crest";
import { LocalTime } from "./live";
import { Form } from "./ui";

type Props = { league: string; initial: Table; home: Split[]; away: Split[] };

export function LiveTable({ league, initial, home, away }: Props) {
  const [table, setTable] = useState(initial);
  const [view, setView] = useState<"overall" | "home" | "away">("overall");
  const [stale, setStale] = useState(false);

  useEffect(() => {
    const load = async () => {
      if (document.hidden) return;
      try {
        const r = await fetch(`/api/standings?league=${league}`);
        if (!r.ok) throw new Error(String(r.status));
        setTable(await r.json());
        setStale(false);
      } catch {
        setStale(true);
      }
    };
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, [league]);

  const all = table.groups.flatMap((g) => g.rows);
  const byTeam = new Map(all.filter((r) => r.team).map((r) => [r.team!, r]));
  const head = ["#", "Team", "P", "W", "D", "L", "GF", "GA", "GD", "Pts"];

  const groups =
    view === "overall"
      ? table.groups.map((g) => ({ name: g.name, rows: g.rows }))
      : [{
          name: view === "home" ? "Home matches only" : "Away matches only",
          rows: (view === "home" ? home : away).map((s, i) => {
            const base = byTeam.get(s.team);
            return {
              ...s, rank: i + 1, gd: s.gf - s.ga, name: base?.name ?? s.team, logo: base?.logo ?? null,
              espnId: base?.espnId ?? null, form: base?.form ?? [], note: null, noteColor: null, playing: base?.playing ?? null,
            };
          }),
        }];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {(["overall", "home", "away"] as const).map((v) => (
          <button key={v} onClick={() => setView(v)} aria-pressed={view === v} className={`chip capitalize ${view === v ? "chip-on" : ""}`}>{v}</button>
        ))}
        <p className="ml-auto flex items-center gap-2 text-xs text-slate-400">
          <i className="live-dot" /> Checked <LocalTime iso={table.fetchedAt} short />
        </p>
      </div>
      {stale && <p className="text-xs text-amber-300">The table feed did not answer. Showing the last one received.</p>}
      {view === "overall" && table.source === "results" && (
        <p className="text-xs text-amber-300">ESPN has no current table for this league, so this one is calculated from results. Points deductions are not included.</p>
      )}
      {groups.map((g) => (
        <div key={g.name} className="card rise overflow-x-auto">
          {g.name && <h2 className="px-4 pt-3 text-sm font-bold text-white">{g.name}</h2>}
          <table className="w-full min-w-[720px] text-sm tabular-nums">
            <thead className="text-xs uppercase text-slate-500">
              <tr>
                {head.map((h) => <th key={h} className={`px-2 py-3 ${h === "Team" ? "text-left" : ""}`}>{h}</th>)}
                <th className="px-2 py-3">Form</th>
              </tr>
            </thead>
            <tbody className="text-center">
              {g.rows.map((r) => (
                <tr key={r.name} className="border-t border-white/5 hover:bg-white/5">
                  <td className="px-2 text-slate-400" title={r.note ?? undefined} style={r.noteColor ? { boxShadow: `inset 3px 0 0 ${r.noteColor}` } : undefined}>{r.rank}</td>
                  <td className="px-2 py-2 text-left">
                    <span className="flex items-center gap-2 whitespace-nowrap font-semibold text-white">
                      <Crest name={r.name} src={r.logo ?? undefined} size={24} />
                      {r.espnId ? <Link href={`/team/${league}/${r.espnId}`} className="hover:text-sky-300">{r.name}</Link> : r.name}
                      {r.playing && <span className="rounded-full bg-green-500/20 px-2 py-0.5 text-[10px] font-black text-green-300">LIVE {r.playing}</span>}
                    </span>
                  </td>
                  <td>{r.p}</td><td>{r.w}</td><td>{r.d}</td><td>{r.l}</td><td>{r.gf}</td><td>{r.ga}</td>
                  <td>{r.gd > 0 ? `+${r.gd}` : r.gd}</td>
                  <td className="font-black text-emerald-300">{r.pts}</td>
                  <td className="whitespace-nowrap px-2"><Form form={r.form} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {!all.length && <p className="panel p-8 text-center text-sm text-slate-400">No table is available for this league yet.</p>}
    </div>
  );
}
