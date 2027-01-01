"use client";

import { useSyncExternalStore } from "react";
import { Icon } from "./icons";
import { RefreshButton } from "./live";

const EVENT = "fic-settings";
const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
};

export function SettingsPanel() {
  const calm = useSyncExternalStore(subscribe, () => document.documentElement.dataset.calm === "1", () => false);
  const toggle = () => {
    const next = !calm;
    if (next) document.documentElement.dataset.calm = "1";
    else delete document.documentElement.dataset.calm;
    try {
      localStorage.setItem("fic-calm", next ? "1" : "0");
    } catch {}
    window.dispatchEvent(new Event(EVENT));
  };
  return (
    <div className="max-w-xl space-y-3">
      <div className="panel flex items-center justify-between gap-4 p-4">
        <div>
          <p className="font-bold text-white">Reduce effects</p>
          <p className="text-xs text-slate-400">Calms animations and 3D motion. Saved on this device.</p>
        </div>
        <button role="switch" aria-checked={calm} aria-label="Reduce effects" onClick={toggle} className={`h-7 w-12 shrink-0 rounded-full p-1 transition ${calm ? "bg-green-500" : "bg-white/15"}`}>
          <span className={`block h-5 w-5 rounded-full bg-white transition ${calm ? "translate-x-5" : ""}`} />
        </button>
      </div>
      <div className="panel flex items-center justify-between gap-4 p-4">
        <div>
          <p className="font-bold text-white">Opening cut scene</p>
          <p className="text-xs text-slate-400">Play it again the next time you open the dashboard.</p>
        </div>
        <button className="btn-ghost shrink-0" onClick={() => { try { sessionStorage.removeItem("fic-intro"); } catch {} window.location.assign("/"); }}>
          <Icon name="film" /> Replay
        </button>
      </div>
      <div className="panel flex items-center justify-between gap-4 p-4">
        <div>
          <p className="font-bold text-white">Match data</p>
          <p className="text-xs text-slate-400">Download the latest results, fixtures and odds.</p>
        </div>
        <RefreshButton />
      </div>
    </div>
  );
}
