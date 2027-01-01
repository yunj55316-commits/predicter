/* Server-safe presentational pieces and SVG charts. */
import Link from "next/link";
import type { ReactNode } from "react";

export const pct = (v: number) => `${Math.round(v * 100)}%`;
export const dec = (v: number | null | undefined, d = 1) => (v === null || v === undefined ? "—" : v.toFixed(d));

export function Panel({ title, sub, children, className = "" }: { title?: string; sub?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`panel ${className}`}>
      {title && (
        <header className="mb-4">
          <h2 className="display text-2xl">{title}</h2>
          {sub && <p className="text-sm text-slate-400">{sub}</p>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Crest({ src, name, size = 28 }: { src?: string | null; name: string; size?: number }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" width={size} height={size} loading="lazy" className="shrink-0 object-contain" style={{ width: size, height: size }} />
  ) : (
    <span className="grid shrink-0 place-items-center rounded-full bg-slate-700 text-xs font-bold" style={{ width: size, height: size }}>
      {name.slice(0, 1)}
    </span>
  );
}

export function TeamLink({ id, children, className = "" }: { id: string; children: ReactNode; className?: string }) {
  return (
    <Link href={`/team/${id}`} className={`hover:text-lime-300 ${className}`}>
      {children}
    </Link>
  );
}

export function ProbBar({ home, draw, away, labels = true }: { home: number; draw: number; away: number; labels?: boolean }) {
  return (
    <div>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-800">
        <div className="bg-cyan-400" style={{ width: pct(home) }} />
        <div className="bg-lime-300" style={{ width: pct(draw) }} />
        <div className="bg-pink-500" style={{ width: pct(away) }} />
      </div>
      {labels && (
        <div className="mt-1 flex justify-between text-xs font-semibold">
          <span className="text-cyan-300">1 · {pct(home)}</span>
          <span className="text-lime-300">X · {pct(draw)}</span>
          <span className="text-pink-400">2 · {pct(away)}</span>
        </div>
      )}
    </div>
  );
}

export function FormPills({ form }: { form: string[] }) {
  const c = { W: "bg-lime-400 text-slate-950", D: "bg-slate-500 text-white", L: "bg-pink-600 text-white" } as const;
  return (
    <span className="inline-flex gap-1">
      {form.map((r, i) => (
        <span key={i} className={`grid h-5 w-5 place-items-center rounded text-[11px] font-bold ${c[r as "W"] ?? ""}`}>
          {r}
        </span>
      ))}
    </span>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[.03] p-3">
      <div className="text-xs uppercase tracking-wide text-slate-400">{label}</div>
      <div className="display mt-1 text-3xl">{value}</div>
      {hint && <div className="text-xs text-slate-500">{hint}</div>}
    </div>
  );
}

export function Compare({ label, a, b, suffix = "" }: { label: string; a: number | null; b: number | null; suffix?: string }) {
  const total = (a ?? 0) + (b ?? 0) || 1;
  const fmt = (v: number | null) => (v === null ? "—" : `${Number.isInteger(v) ? v : v.toFixed(1)}${suffix}`);
  return (
    <div className="mb-3">
      <div className="flex justify-between text-sm">
        <b className="text-cyan-300">{fmt(a)}</b>
        <span className="text-slate-400">{label}</span>
        <b className="text-pink-400">{fmt(b)}</b>
      </div>
      <div className="mt-1 flex gap-1">
        <div className="flex h-1.5 flex-1 justify-end rounded bg-slate-800">
          <div className="h-full rounded bg-cyan-400" style={{ width: `${((a ?? 0) / total) * 100}%` }} />
        </div>
        <div className="h-1.5 flex-1 rounded bg-slate-800">
          <div className="h-full rounded bg-pink-500" style={{ width: `${((b ?? 0) / total) * 100}%` }} />
        </div>
      </div>
    </div>
  );
}

export function Radar({ axes, series }: { axes: string[]; series: { name: string; color: string; values: number[] }[] }) {
  const R = 100;
  const pt = (i: number, v: number) => {
    const a = (Math.PI * 2 * i) / axes.length - Math.PI / 2;
    return [Math.cos(a) * R * (v / 100), Math.sin(a) * R * (v / 100)];
  };
  const poly = (vals: number[]) => vals.map((v, i) => pt(i, v).join(",")).join(" ");
  return (
    <figure>
      <svg viewBox="-160 -125 320 250" className="mx-auto w-full max-w-md" role="img" aria-label="Team comparison radar chart">
        {[25, 50, 75, 100].map((v) => (
          <polygon key={v} points={poly(axes.map(() => v))} fill="none" stroke="#25344f" />
        ))}
        {axes.map((label, i) => {
          const [x, y] = pt(i, 118);
          const [lx, ly] = pt(i, 100);
          return (
            <g key={label}>
              <line x1="0" y1="0" x2={lx} y2={ly} stroke="#25344f" />
              <text x={x} y={y + 3} fontSize="11" fill="#9fb2cf" textAnchor={Math.abs(x) < 5 ? "middle" : x > 0 ? "start" : "end"}>
                {label}
              </text>
            </g>
          );
        })}
        {series.map((s) => (
          <polygon key={s.name} points={poly(s.values)} fill={s.color} fillOpacity="0.18" stroke={s.color} strokeWidth="2" />
        ))}
      </svg>
      <Legend items={series} />
    </figure>
  );
}

export function Legend({ items }: { items: { name: string; color: string }[] }) {
  return (
    <figcaption className="mt-2 flex flex-wrap justify-center gap-4 text-xs text-slate-300">
      {items.map((s) => (
        <span key={s.name} className="flex items-center gap-1.5">
          <i className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
          {s.name}
        </span>
      ))}
    </figcaption>
  );
}

export function Bars({
  labels,
  series,
  height = 150,
  suffix = "",
}: {
  labels: string[];
  series: { name: string; color: string; values: number[] }[];
  height?: number;
  suffix?: string;
}) {
  const max = Math.max(1e-9, ...series.flatMap((s) => s.values));
  return (
    <figure>
      <div className="flex items-end gap-1.5" style={{ height: height + 22 }}>
        {labels.map((l, i) => (
          <div key={i} className="flex min-w-0 flex-1 flex-col items-center">
            <div className="flex w-full items-end justify-center gap-0.5" style={{ height }}>
              {series.map((s) => (
                <div
                  key={s.name}
                  title={`${s.name} · ${l}: ${Number(s.values[i].toFixed(1))}${suffix}`}
                  className="w-full max-w-6 rounded-t transition-all hover:brightness-150"
                  style={{ height: Math.max(2, (s.values[i] / max) * height), background: s.color }}
                />
              ))}
            </div>
            <div className="mt-1 w-full truncate text-center text-[10px] text-slate-400">{l}</div>
          </div>
        ))}
      </div>
      {series.length > 1 && <Legend items={series} />}
    </figure>
  );
}

export function Gauge({ value, label, color }: { value: number; label: string; color: string }) {
  return (
    <div className="flex flex-col items-center">
      <div className="grid h-24 w-24 place-items-center rounded-full" style={{ background: `conic-gradient(${color} ${value * 360}deg, #16223a 0)` }}>
        <div className="display grid h-[76px] w-[76px] place-items-center rounded-full bg-[#0a1324] text-2xl">{pct(value)}</div>
      </div>
      <div className="mt-2 text-center text-xs text-slate-400">{label}</div>
    </div>
  );
}
