import type { ReactNode } from "react";
import { Icon } from "./icons";

export const pct = (x: number, d = 0) => `${(x * 100).toFixed(d)}%`;

function hue(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

export function Crest({ name, size = 36 }: { name: string; size?: number }) {
  const h = hue(name);
  const words = name.split(/\s+/);
  const initials = (words.length > 1 ? words[0][0] + words[1][0] : name.slice(0, 2)).toUpperCase();
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center rounded-full font-black text-white ring-2 ring-white/10"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.34,
        background: `linear-gradient(135deg, hsl(${h} 70% 45%), hsl(${(h + 45) % 360} 70% 28%))`,
      }}
    >
      {initials}
    </span>
  );
}

export function ProbBar({ h, d, a, labels = true }: { h: number; d: number; a: number; labels?: boolean }) {
  return (
    <div>
      <div className="grow flex h-2.5 overflow-hidden rounded-full bg-slate-800">
        <div className="bg-emerald-400" style={{ width: pct(h, 2) }} />
        <div className="bg-slate-500" style={{ width: pct(d, 2) }} />
        <div className="bg-indigo-400" style={{ width: pct(a, 2) }} />
      </div>
      {labels && (
        <div className="mt-1.5 flex justify-between text-xs font-semibold tabular-nums">
          <span className="text-emerald-300">Home {pct(h)}</span>
          <span className="text-slate-400">Draw {pct(d)}</span>
          <span className="text-indigo-300">Away {pct(a)}</span>
        </div>
      )}
    </div>
  );
}

export function Form({ form }: { form: ("W" | "D" | "L")[] }) {
  const c = { W: "bg-emerald-500", D: "bg-slate-500", L: "bg-rose-500" };
  return (
    <span className="inline-flex gap-1">
      {form.map((r, i) => (
        <span key={i} className={`grid h-5 w-5 place-items-center rounded-md text-[10px] font-bold text-white ${c[r]}`}>
          {r}
        </span>
      ))}
    </span>
  );
}

export function Panel({
  title, sub, children, className = "",
}: { title?: ReactNode; sub?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`card rise min-w-0 p-5 ${className}`}>
      {title && <h2 className="text-lg font-bold text-white">{title}</h2>}
      {sub && <p className="mt-0.5 text-xs text-slate-400">{sub}</p>}
      <div className={title ? "mt-4" : ""}>{children}</div>
    </section>
  );
}

export function PageTitle({ kicker, title, sub }: { kicker: string; title: string; sub?: string }) {
  return (
    <header className="rise mb-6">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-400">{kicker}</p>
      <h1 className="mt-1 text-3xl font-black tracking-tight text-white sm:text-4xl">{title}</h1>
      {sub && <p className="mt-2 max-w-2xl text-sm text-slate-400">{sub}</p>}
    </header>
  );
}

export function Empty({ text }: { text: string }) {
  return <div className="card p-10 text-center text-slate-400">{text}</div>;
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

/** Splits an icon name off a title, used by panels. */
export function Title({ icon, children }: { icon: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="icon-badge"><Icon name={icon} size={16} /></span>
      {children}
    </span>
  );
}
