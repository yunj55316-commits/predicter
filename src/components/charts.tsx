"use client";

import { useState } from "react";

const pct = (x: number, d = 0) => `${(x * 100).toFixed(d)}%`;

export function Donut({ h, d, a, names, label, value }: {
  h: number; d: number; a: number; names: [string, string, string]; label: string; value: number;
}) {
  const [on, setOn] = useState<number | null>(null);
  const parts = [
    { v: h, c: "#34d399" },
    { v: d, c: "#64748b" },
    { v: a, c: "#818cf8" },
  ];
  return (
    <div className="relative mx-auto h-56 w-56">
      <svg viewBox="0 0 42 42" className="h-full w-full -rotate-90 overflow-visible">
        <circle cx="21" cy="21" r="19.4" fill="none" stroke="#34d399" strokeOpacity=".25" strokeWidth=".3" strokeDasharray="1 2" className="spin-slow" />
        {parts.map((p, i) => (
          <circle
            key={i} cx="21" cy="21" r="15.9155" fill="none" stroke={p.c} strokeWidth={on === i ? 6 : 4.5}
            strokeDasharray={`${Math.max(0, p.v * 100 - 0.6)} ${100 - p.v * 100 + 0.6}`}
            strokeDashoffset={-parts.slice(0, i).reduce((s, x) => s + x.v * 100, 0)}
            className="ring-in cursor-pointer transition-all" style={{ animationDelay: `${i * 0.2}s` }}
            onPointerEnter={() => setOn(i)} onPointerLeave={() => setOn(null)}
          />
        ))}
      </svg>
      <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
        <div className="text-4xl font-black text-white">{pct(on === null ? value : parts[on].v)}</div>
        <div className="mx-auto max-w-32 text-xs text-slate-400">{on === null ? label : names[on]}</div>
      </div>
    </div>
  );
}

export function Heatmap({ matrix, home, away }: { matrix: number[][]; home: string; away: string }) {
  const n = 6;
  const max = Math.max(...matrix.slice(0, n).flatMap((r) => r.slice(0, n)));
  return (
    <div>
      <p className="mb-2 text-center text-xs text-indigo-300">{away} goals →</p>
      <div className="grid grid-cols-[1.5rem_repeat(6,1fr)] gap-1 text-center text-xs tabular-nums">
        <span />
        {Array.from({ length: n }, (_, j) => <b key={j} className="text-slate-400">{j}</b>)}
        {Array.from({ length: n }, (_, i) => (
          <div key={i} className="contents">
            <b className="self-center text-slate-400">{i}</b>
            {Array.from({ length: n }, (_, j) => {
              const v = matrix[i][j];
              const rgb = i > j ? "52,211,153" : i === j ? "148,163,184" : "129,140,248";
              return (
                <div
                  key={j} title={`${i}-${j}: ${pct(v, 1)}`}
                  className={`rise rounded-md py-2.5 transition hover:scale-110 hover:ring-2 hover:ring-white ${v === max ? "font-black ring-2 ring-amber-300" : ""}`}
                  style={{ background: `rgba(${rgb},${0.08 + (v / max) * 0.65})`, animationDelay: `${(i + j) * 0.05}s` }}
                >
                  {(v * 100).toFixed(1)}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-emerald-300">↓ {home} goals · each cell is the % chance of that exact score</p>
    </div>
  );
}

export function Bars({ data, color = "#34d399" }: { data: { label: string; value: number }[]; color?: string }) {
  const max = Math.max(...data.map((d) => d.value), 0.0001);
  return (
    <div className="flex h-44 items-end gap-2">
      {data.map((d, i) => (
        <div key={d.label} className="group flex h-full flex-1 flex-col items-center justify-end gap-1">
          <span className="text-[11px] tabular-nums text-slate-300 group-hover:font-black group-hover:text-white">{pct(d.value)}</span>
          <div
            className="grow-y w-full rounded-t-lg transition group-hover:brightness-150"
            style={{ height: `${(d.value / max) * 75}%`, background: `linear-gradient(${color}, ${color}33)`, boxShadow: `0 0 18px -6px ${color}`, animationDelay: `${i * 0.06}s` }}
          />
          <span className="text-center text-[11px] text-slate-400">{d.label}</span>
        </div>
      ))}
    </div>
  );
}

export function Radar({
  axes, a, b, aName, bName,
}: { axes: string[]; a: number[]; b: number[]; aName: string; bName: string }) {
  const [only, setOnly] = useState<"a" | "b" | null>(null);
  const pt = (i: number, v: number) => {
    const ang = (Math.PI * 2 * i) / axes.length - Math.PI / 2;
    return [150 + Math.cos(ang) * 90 * v, 125 + Math.sin(ang) * 90 * v];
  };
  const poly = (vs: number[]) => vs.map((v, i) => pt(i, Math.max(0.08, v)).join(",")).join(" ");
  return (
    <div>
      <svg viewBox="0 0 300 250" className="mx-auto w-full max-w-sm">
        {[0.25, 0.5, 0.75, 1].map((r) => (
          <polygon key={r} points={poly(axes.map(() => r))} fill="none" stroke="#334155" strokeWidth="0.7" />
        ))}
        {axes.map((ax, i) => {
          const [x, y] = pt(i, 1.22);
          const [x2, y2] = pt(i, 1);
          return (
            <g key={ax}>
              <line x1="150" y1="125" x2={x2} y2={y2} stroke="#1e293b" />
              <text x={x} y={y + 3} textAnchor="middle" fontSize="10" fill="#94a3b8">{ax}</text>
            </g>
          );
        })}
        {([["a", a, "#34d399"], ["b", b, "#818cf8"]] as const).map(([k, vs, c]) => (
          <g key={k} className="pop" style={{ opacity: only && only !== k ? 0.15 : 1, transition: "opacity .3s" }}>
            <polygon points={poly(vs)} fill={c} fillOpacity=".25" stroke={c} strokeWidth="2" />
            {vs.map((v, i) => {
              const [x, y] = pt(i, Math.max(0.08, v));
              return <circle key={i} cx={x} cy={y} r="2.8" fill={c} />;
            })}
          </g>
        ))}
      </svg>
      <div className="flex justify-center gap-5 text-xs font-semibold">
        <button onPointerEnter={() => setOnly("a")} onPointerLeave={() => setOnly(null)} className="text-emerald-300">● {aName}</button>
        <button onPointerEnter={() => setOnly("b")} onPointerLeave={() => setOnly(null)} className="text-indigo-300">● {bName}</button>
      </div>
    </div>
  );
}

export function Lines({
  series, zero = false,
}: { series: { name: string; color: string; points: number[] }[]; zero?: boolean }) {
  const [at, setAt] = useState<number | null>(null);
  const all = series.flatMap((s) => s.points);
  if (all.length < 2) return <p className="text-sm text-slate-400">Not enough data yet.</p>;
  let min = Math.min(...all, ...(zero ? [0] : []));
  let max = Math.max(...all, ...(zero ? [0] : []));
  if (max === min) { max++; min--; }
  const y = (v: number) => 150 - ((v - min) / (max - min)) * 140;
  const x = (i: number, len: number) => (i / Math.max(1, len - 1)) * 400;
  return (
    <div>
      <div className="flex gap-2">
        <div className="flex flex-col justify-between py-1 text-right text-[10px] tabular-nums text-slate-500">
          <span>{Math.round(max)}</span>
          <span>{Math.round(min)}</span>
        </div>
        <svg
          viewBox="0 0 400 160" preserveAspectRatio="none" className="reveal h-44 w-full touch-pan-y"
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setAt(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)));
          }}
          onPointerLeave={() => setAt(null)}
        >
          {[10, 45, 80, 115, 150].map((g) => <line key={g} x1="0" x2="400" y1={g} y2={g} stroke="#1e293b" vectorEffect="non-scaling-stroke" />)}
          {zero && <line x1="0" x2="400" y1={y(0)} y2={y(0)} stroke="#475569" strokeDasharray="4 4" />}
          {series.map((s) => {
            const pts = s.points.map((v, i) => `${x(i, s.points.length)},${y(v)}`).join(" ");
            return (
              <g key={s.name}>
                <polygon points={`0,160 ${pts} 400,160`} fill={s.color} opacity=".08" />
                <polyline fill="none" stroke={s.color} strokeWidth="2.5" vectorEffect="non-scaling-stroke" points={pts} />
              </g>
            );
          })}
          {at !== null && <line x1={at * 400} x2={at * 400} y1="0" y2="160" stroke="#fff" opacity=".5" vectorEffect="non-scaling-stroke" />}
        </svg>
      </div>
      <div className="mt-2 flex flex-wrap gap-4 text-xs font-semibold tabular-nums">
        {series.map((s) => (
          <span key={s.name} style={{ color: s.color }}>
            ● {s.name}
            {s.points.length > 0 && `: ${Math.round(s.points[at === null ? s.points.length - 1 : Math.round(at * (s.points.length - 1))])}`}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Predicted chance against how often it really happened. Dots on the diagonal are well calibrated. */
export function Calibration({ points }: { points: { predicted: number; actual: number; n: number }[] }) {
  const [on, setOn] = useState<number | null>(null);
  const max = Math.max(...points.map((p) => p.n), 1);
  const X = (v: number) => 30 + v * 260;
  const Y = (v: number) => 270 - v * 260;
  const p = on === null ? null : points[on];
  return (
    <div>
      <svg viewBox="0 0 300 300" className="reveal mx-auto w-full max-w-sm">
        {[0, 0.25, 0.5, 0.75, 1].map((v) => (
          <g key={v} stroke="#1e293b">
            <line x1={X(0)} x2={X(1)} y1={Y(v)} y2={Y(v)} />
            <line y1={Y(0)} y2={Y(1)} x1={X(v)} x2={X(v)} />
            <text x={X(v)} y="285" fontSize="9" fill="#64748b" stroke="none" textAnchor="middle">{v * 100}</text>
            <text x="22" y={Y(v) + 3} fontSize="9" fill="#64748b" stroke="none" textAnchor="end">{v * 100}</text>
          </g>
        ))}
        <line x1={X(0)} y1={Y(0)} x2={X(1)} y2={Y(1)} stroke="#475569" strokeDasharray="4 4" />
        <polyline fill="none" stroke="#34d399" strokeWidth="2" points={points.map((q) => `${X(q.predicted)},${Y(q.actual)}`).join(" ")} />
        {points.map((q, i) => (
          <circle key={i} cx={X(q.predicted)} cy={Y(q.actual)} r={4 + (q.n / max) * 6} fill="#34d399" fillOpacity={on === i ? 1 : 0.55} className="cursor-pointer" onPointerEnter={() => setOn(i)} onPointerLeave={() => setOn(null)} />
        ))}
      </svg>
      <p className="text-center text-xs text-slate-400">
        {p ? `Said ${pct(p.predicted)}, happened ${pct(p.actual)} (${p.n} cases)` : "Across: chance we gave (%). Up: how often it happened (%)."}
      </p>
    </div>
  );
}

export function Gauge({ value, label, note }: { value: number; label: string; note?: string }) {
  return (
    <div className="text-center">
      <svg viewBox="0 0 100 58" className="mx-auto w-full max-w-44">
        <path d="M8 52a42 42 0 0 1 84 0" fill="none" stroke="#1e293b" strokeWidth="9" strokeLinecap="round" />
        <path d="M8 52a42 42 0 0 1 84 0" fill="none" stroke="#34d399" strokeWidth="9" strokeLinecap="round" pathLength={100} strokeDasharray={`${value * 100} 100`} className="ring-in" />
        <text x="50" y="50" textAnchor="middle" fontSize="17" fontWeight="900" fill="#fff">{pct(value)}</text>
      </svg>
      <p className="text-sm font-bold text-white">{label}</p>
      {note && <p className="text-xs text-slate-500">{note}</p>}
    </div>
  );
}
