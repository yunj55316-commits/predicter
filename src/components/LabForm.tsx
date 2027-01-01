"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { LEAGUES } from "@/lib/leagues";

export function LabForm({ teams, league, home, away }: {
  teams: Record<string, string[]>; league: string; home: string; away: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [l, setL] = useState(league);
  const [h, setH] = useState(home);
  const [a, setA] = useState(away);
  const options = (teams[l] ?? []).map((t) => <option key={t}>{t}</option>);
  return (
    <form
      className="card mb-4 flex flex-wrap items-end gap-3 p-4 text-xs text-slate-400"
      onSubmit={(e) => {
        e.preventDefault();
        start(() => router.push(`/lab?${new URLSearchParams({ league: l, home: h, away: a })}`, { scroll: false }));
      }}
    >
      <label className="grid gap-1">League
        <select value={l} onChange={(e) => { const v = e.target.value; setL(v); setH(teams[v]?.[0] ?? ""); setA(teams[v]?.[1] ?? ""); }}>
          {LEAGUES.filter((x) => teams[x.code]?.length).map((x) => <option key={x.code} value={x.code}>{x.country} · {x.name}</option>)}
        </select>
      </label>
      <label className="grid gap-1">Home team<select value={h} onChange={(e) => setH(e.target.value)}>{options}</select></label>
      <label className="grid gap-1">Away team<select value={a} onChange={(e) => setA(e.target.value)}>{options}</select></label>
      <button disabled={pending || h === a} className="rounded-xl bg-emerald-400 px-5 py-2.5 text-sm font-black text-slate-950 disabled:opacity-40">
        {pending ? "Simulating…" : "Simulate match"}
      </button>
    </form>
  );
}
