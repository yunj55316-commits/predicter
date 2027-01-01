import { pct } from "./ui";

export function Donut({ h, d, a, label, value }: { h: number; d: number; a: number; label: string; value: number }) {
  const parts = [
    { v: h, c: "#34d399" },
    { v: d, c: "#64748b" },
    { v: a, c: "#818cf8" },
  ];
  let offset = 0;
  return (
    <div className="relative mx-auto h-52 w-52">
      <svg viewBox="0 0 42 42" className="h-full w-full -rotate-90">
        {parts.map((p, i) => {
          const el = (
            <circle
              key={i} cx="21" cy="21" r="15.9155" fill="none" stroke={p.c} strokeWidth="4.5"
              strokeDasharray={`${p.v * 100 - 0.6} ${100 - p.v * 100 + 0.6}`}
              strokeDashoffset={-offset}
              className="rise" style={{ animationDelay: `${i * 0.2}s` }}
            />
          );
          offset += p.v * 100;
          return el;
        })}
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <div className="text-4xl font-black text-white">{pct(value)}</div>
        <div className="mx-auto max-w-32 text-xs text-slate-400">{label}</div>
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
                  className={`rise rounded-md py-2.5 ${v === max ? "font-black ring-2 ring-amber-300" : ""}`}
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
        <div key={d.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
          <span className="text-[11px] tabular-nums text-slate-300">{pct(d.value)}</span>
          <div
            className="grow-y w-full rounded-t-lg"
            style={{ height: `${(d.value / max) * 75}%`, background: color, animationDelay: `${i * 0.06}s` }}
          />
          <span className="text-xs text-slate-400">{d.label}</span>
        </div>
      ))}
    </div>
  );
}

export function Radar({
  axes, a, b, aName, bName,
}: { axes: string[]; a: number[]; b: number[]; aName: string; bName: string }) {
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
          return (
            <text key={ax} x={x} y={y + 3} textAnchor="middle" fontSize="10" fill="#94a3b8">{ax}</text>
          );
        })}
        <polygon className="rise" points={poly(a)} fill="rgba(52,211,153,.25)" stroke="#34d399" strokeWidth="2" />
        <polygon className="rise" points={poly(b)} fill="rgba(129,140,248,.25)" stroke="#818cf8" strokeWidth="2" />
      </svg>
      <div className="flex justify-center gap-5 text-xs font-semibold">
        <span className="text-emerald-300">● {aName}</span>
        <span className="text-indigo-300">● {bName}</span>
      </div>
    </div>
  );
}

export function Lines({
  series, zero = false,
}: { series: { name: string; color: string; points: number[] }[]; zero?: boolean }) {
  const all = series.flatMap((s) => s.points);
  if (all.length < 2) return <p className="text-sm text-slate-400">Not enough data yet.</p>;
  let min = Math.min(...all, ...(zero ? [0] : []));
  let max = Math.max(...all, ...(zero ? [0] : []));
  if (max === min) { max++; min--; }
  const y = (v: number) => 150 - ((v - min) / (max - min)) * 140;
  return (
    <div>
      <div className="flex gap-2">
        <div className="flex flex-col justify-between py-1 text-right text-[10px] tabular-nums text-slate-500">
          <span>{Math.round(max)}</span>
          <span>{Math.round(min)}</span>
        </div>
        <svg viewBox="0 0 400 160" preserveAspectRatio="none" className="h-44 w-full">
          {zero && <line x1="0" x2="400" y1={y(0)} y2={y(0)} stroke="#475569" strokeDasharray="4 4" />}
          {series.map((s) => (
            <polyline
              key={s.name} className="draw" pathLength={1} fill="none" stroke={s.color} strokeWidth="2.5"
              vectorEffect="non-scaling-stroke" style={{ strokeDasharray: "none" }}
              points={s.points.map((v, i) => `${(i / Math.max(1, s.points.length - 1)) * 400},${y(v)}`).join(" ")}
            />
          ))}
        </svg>
      </div>
      <div className="mt-2 flex flex-wrap gap-4 text-xs font-semibold">
        {series.map((s) => <span key={s.name} style={{ color: s.color }}>● {s.name}</span>)}
      </div>
    </div>
  );
}

export function Compare({ label, a, b, fmt = (v: number) => v.toFixed(1) }: {
  label: string; a: number; b: number; fmt?: (v: number) => string;
}) {
  const t = a + b || 1;
  return (
    <div className="mb-3">
      <div className="flex justify-between text-sm tabular-nums">
        <b className="text-emerald-300">{fmt(a)}</b>
        <span className="text-slate-400">{label}</span>
        <b className="text-indigo-300">{fmt(b)}</b>
      </div>
      <div className="mt-1 flex h-1.5 gap-1">
        <div className="flex flex-1 justify-end rounded-full bg-slate-800">
          <div className="grow rounded-full bg-emerald-400" style={{ width: pct(a / t, 1), transformOrigin: "right" }} />
        </div>
        <div className="flex-1 rounded-full bg-slate-800">
          <div className="grow h-full rounded-full bg-indigo-400" style={{ width: pct(b / t, 1) }} />
        </div>
      </div>
    </div>
  );
}
