"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Icon } from "./icons";

const LINKS = [
  ["/", "Home", "home"],
  ["/matches", "Matches", "ball"],
  ["/scanner", "Odds Scanner", "scan"],
  ["/record", "Wins & Record", "trophy"],
  ["/engine", "Engine", "cpu"],
  ["/season", "Season Sim", "route"],
  ["/stats", "Team Stats", "table"],
  ["/players", "Players", "users"],
  ["/lab", "Match Lab", "flask"],
];

export function Nav() {
  const path = usePathname();
  return (
    <nav className="sticky top-0 z-20 border-b border-white/10 bg-[#060a14]/80 backdrop-blur-lg">
      <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3">
        <Link href="/" className="group flex shrink-0 items-center gap-2 text-lg font-black text-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" width={28} height={28} className="transition duration-500 group-hover:rotate-[360deg]" />
          <span className="hidden sm:inline">Pitch<span className="text-gradient">IQ</span></span>
        </Link>
        <div className="flex gap-1 overflow-x-auto">
          {LINKS.map(([href, label, icon]) => {
            const active = href === "/" ? path === "/" : path.startsWith(href) || (href === "/matches" && path.startsWith("/match/"));
            return (
              <Link
                key={href} href={href}
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold transition ${active ? "bg-emerald-400 text-slate-950" : "text-slate-300 hover:bg-white/10"}`}
              >
                <Icon name={icon} size={15} />
                {label}
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}

const noop = () => () => {};
const useMounted = () => useSyncExternalStore(noop, () => true, () => false);

export function LocalTime({ iso, short = false }: { iso: string; short?: boolean }) {
  const mounted = useMounted();
  const text = new Intl.DateTimeFormat("en-GB", {
    ...(short ? {} : { weekday: "short" }),
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
    timeZone: mounted ? undefined : "Europe/London",
  }).format(new Date(iso));
  return <time dateTime={iso}>{text}</time>;
}

export function Countdown({ iso }: { iso: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  if (now === null) return <span className="tabular-nums">…</span>;
  const s = Math.floor((Date.parse(iso) - now) / 1000);
  if (s <= 0) return <span className="animate-pulse font-bold text-rose-400">● Kicked off</span>;
  const d = Math.floor(s / 86400);
  const p = (n: number) => String(n).padStart(2, "0");
  return (
    <span className="tabular-nums">
      {d > 0 && `${d}d `}{p(Math.floor(s / 3600) % 24)}:{p(Math.floor(s / 60) % 60)}:{p(s % 60)}
    </span>
  );
}

export function CountUp({ to, decimals = 0, suffix = "" }: { to: number; decimals?: number; suffix?: string }) {
  const [v, setV] = useState(to);
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - start) / 1200));
      setV(to * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return <>{v.toLocaleString("en-GB", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}{suffix}</>;
}

export function RefreshButton() {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy" | string>("idle");
  return (
    <span className="inline-flex items-center gap-2">
      <button
        disabled={state === "busy"}
        onClick={async () => {
          setState("busy");
          try {
            const r = await fetch("/api/sync", { method: "POST" });
            const d = await r.json();
            setState(d.message ?? "Done");
            router.refresh();
          } catch {
            setState("Refresh failed");
          }
        }}
        className="rounded-full border border-emerald-400/40 px-3 py-1 text-xs font-bold text-emerald-300 hover:bg-emerald-400/10 disabled:opacity-50"
      >
        <Icon name="refresh" size={13} className={`mr-1 ${state === "busy" ? "animate-spin" : ""}`} />
        {state === "busy" ? "Scanning sources…" : "Refresh data"}
      </button>
      {state !== "idle" && state !== "busy" && <span className="text-xs text-slate-400">{state}</span>}
    </span>
  );
}

export type Thought = { icon: string; title: string; text: string };

/** Reveals the model's reasoning one step at a time. */
export function Thinking({ steps }: { steps: Thought[] }) {
  const [shown, setShown] = useState(0);
  const [chars, setChars] = useState(0);
  const done = shown >= steps.length;
  useEffect(() => {
    if (done) return;
    const full = steps[shown].text.length;
    const id = setTimeout(
      () => {
        if (chars < full) setChars(chars + 4);
        else {
          setShown(shown + 1);
          setChars(0);
        }
      },
      chars === 0 ? 350 : 14,
    );
    return () => clearTimeout(id);
  }, [shown, chars, done, steps]);

  return (
    <div>
      <ol className="space-y-3">
        {steps.slice(0, shown + 1).map((s, i) => (
          <li key={s.title} className="rise flex gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-emerald-400/10 text-emerald-300 ring-1 ring-emerald-400/30"><Icon name={s.icon} size={17} /></span>
            <div>
              <p className="text-sm font-bold text-emerald-300">{s.title}</p>
              <p className="text-sm leading-relaxed text-slate-300">
                {i < shown ? s.text : s.text.slice(0, chars)}
                {i === shown && <span className="animate-pulse text-emerald-400">▍</span>}
              </p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
        <span>{done ? "Analysis complete" : "Thinking…"} · generated from the match data by fixed rules</span>
        <button
          onClick={() => (done ? (setShown(0), setChars(0)) : setShown(steps.length))}
          className="font-bold text-slate-300 hover:text-white"
        >
          {done ? "Replay" : "Skip"}
        </button>
      </div>
    </div>
  );
}
