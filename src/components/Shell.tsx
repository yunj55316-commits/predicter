"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { Icon } from "./icons";
import { LocalTime, RefreshButton } from "./live";

const NAV = [
  ["/", "Dashboard", "dashboard"],
  ["/matches", "Match Predictor", "ball"],
  ["/tables", "Live Tables", "table"],
  ["/teams", "Team Scanner", "scan"],
  ["/players", "Player Analytics", "users"],
  ["/live", "Live Scores", "live"],
  ["/stats", "League Stats", "form"],
  ["/transfers", "Transfers", "transfer"],
  ["/injuries", "Injury News", "medical"],
  ["/scanner", "Betting Insights", "coin"],
  ["/engine", "Model Insights", "cpu"],
  ["/record", "Wins & Record", "trophy"],
  ["/season", "Season Sim", "route"],
  ["/lab", "Match Lab", "flask"],
  ["/settings", "Settings", "sliders"],
];

function SideNav({ updated, close }: { updated: string | null; close: () => void }) {
  const path = usePathname();
  return (
    <div className="flex min-h-full flex-col">
      <Link href="/" onClick={close} className="group block px-5 pb-3 pt-4">
        <span className="orb" aria-hidden>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" width={56} height={56} />
        </span>
        <span className="mt-3 block text-[1.35rem] font-black leading-[1.05] tracking-tight text-white">
          Football<br />Intelligence<br />Centre
        </span>
        <span className="mt-1.5 block text-[11px] font-semibold text-sky-300/80">Analyse • Predict • Win</span>
      </Link>

      <nav className="space-y-0.5 pr-3">
        {NAV.map(([href, label, icon]) => {
          const active = href === "/" ? path === "/" : path.startsWith(href) || (href === "/matches" && path.startsWith("/match/"));
          return (
            <Link key={href} href={href} onClick={close} aria-current={active ? "page" : undefined} className={`side-link ${active ? "side-on" : ""}`}>
              <Icon name={icon} size={17} /> {label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto space-y-3 p-3 pt-5">
        <div className="panel premium p-3.5">
          <p className="flex items-center gap-2 text-sm font-extrabold text-amber-300"><Icon name="crown" size={18} /> Premium Mode</p>
          <p className="mt-1 text-xs text-slate-300">Every advanced model and chart is unlocked, free.</p>
          <Link href="/engine" onClick={close} className="btn-gold mt-2.5">Explore models</Link>
        </div>
        <div className="panel p-3.5">
          <p className="flex items-center gap-2 text-xs font-bold text-white"><span className="live-dot" /> Live Data</p>
          <p className="mb-2 mt-1 text-[11px] text-slate-400">
            {updated ? <>Updated: <LocalTime iso={updated} short /></> : "Waiting for first sync"}
          </p>
          <RefreshButton />
        </div>
      </div>
    </div>
  );
}

const TABS = [
  ["/", "Home", "dashboard"],
  ["/matches", "Matches", "ball"],
  ["/live", "Live", "live"],
  ["/tables", "Tables", "table"],
];

function TabBar({ more }: { more: () => void }) {
  const path = usePathname();
  return (
    <nav className="tabbar lg:hidden" aria-label="Quick navigation">
      {TABS.map(([href, label, icon]) => {
        const active = href === "/" ? path === "/" : path.startsWith(href) || (href === "/matches" && path.startsWith("/match/"));
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`tab ${active ? "tab-on" : ""}`}>
            <Icon name={icon} size={21} /> {label}
          </Link>
        );
      })}
      <button className="tab" onClick={more}><Icon name="menu" size={21} /> More</button>
    </nav>
  );
}

function Filters() {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(path === "/" ? params : undefined);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("m");
    router.push(`/?${next}`);
  };
  return (
    <>
      <label className="pill-select">
        <Icon name="globe" size={15} />
        <span className="sr-only">Region</span>
        <select value={params.get("region") ?? ""} onChange={(e) => set("region", e.target.value)}>
          <option value="">Worldwide</option>
          {["England", "Spain", "Italy", "Germany", "France", "Netherlands", "Portugal", "Belgium", "Turkey", "Greece", "Scotland"].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label className="pill-select">
        <Icon name="calendar" size={15} />
        <span className="sr-only">Date</span>
        <select value={params.get("day") ?? ""} onChange={(e) => set("day", e.target.value)}>
          <option value="">Next up</option>
          <option value="today">Today</option>
          <option value="tomorrow">Tomorrow</option>
          <option value="week">7 days</option>
        </select>
      </label>
    </>
  );
}

export function Shell({ children, updated }: { children: ReactNode; updated: string | null }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  // keep the selected chip visible when a chip row scrolls sideways on phones
  useEffect(() => {
    const id = setTimeout(() => {
      document.querySelectorAll<HTMLElement>(".chips").forEach((row) => {
        const on = row.querySelector<HTMLElement>(".chip-on");
        if (on) row.scrollLeft = on.offsetLeft - row.offsetLeft - row.clientWidth / 2 + on.clientWidth / 2;
      });
    }, 150);
    return () => clearTimeout(id);
  });
  return (
    <div className="lg:pl-56">
      {open && <button aria-label="Close menu" className="fixed inset-0 z-30 bg-black/70 lg:hidden" onClick={() => setOpen(false)} />}
      <aside className={`sidebar ${open ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0`}>
        <SideNav updated={updated} close={() => setOpen(false)} />
      </aside>

      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-sky-400/10 bg-[#050b24]/85 px-3 py-3 backdrop-blur-lg sm:px-5">
        <button className="text-white lg:hidden" aria-label="Open menu" onClick={() => setOpen(true)}><Icon name="menu" size={24} /></button>
        <p className="mr-auto flex min-w-0 items-center gap-2.5 text-sm font-bold text-white sm:text-base">
          <svg aria-hidden viewBox="0 0 24 24" className="bolt h-6 w-6 shrink-0"><path d="M14 1 4 14h7l-2 9 11-14h-7l1-8Z" fill="#facc15" /></svg>
          <span className="truncate sm:hidden">Football Intelligence</span>
          <span className="hidden truncate sm:inline">The Ultimate Football Prediction Engine</span>
        </p>
        <div className="hidden items-center gap-2 sm:flex">
          <Suspense><Filters /></Suspense>
        </div>
        <Link href="/settings" aria-label="Settings" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sky-300/10 text-sky-100 ring-1 ring-sky-300/25 hover:bg-sky-300/20">
          <Icon name="user" size={18} />
        </Link>
      </header>
      {path === "/" && <div className="flex gap-2 px-3 pt-3 sm:hidden"><Suspense><Filters /></Suspense></div>}

      <main className="mx-auto max-w-[1500px] overflow-x-clip px-3 py-4 sm:px-5">{children}</main>
      <footer className="mx-auto max-w-[1500px] px-5 pb-28 text-xs leading-relaxed lg:pb-10 leading-relaxed text-slate-500">
        Predictions are statistical estimates, not guarantees. Odds are a snapshot and change — check the bookmaker before betting.
        18+ only. Only bet what you can afford to lose. Help: BeGambleAware.org · 0808 8020 133 (GB).
        <br />Data: football-data.co.uk, ESPN and the Fantasy Premier League feed. Club badges belong to their owners.
      </footer>
      <TabBar more={() => setOpen(true)} />
    </div>
  );
}
