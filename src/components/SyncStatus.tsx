"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Status = { running: boolean; done: number; total: number; failed: number; version: number; finishedAt: number };

export default function SyncStatus() {
  const router = useRouter();
  const [s, setS] = useState<Status | null>(null);
  const seen = useRef<number | null>(null);
  const lastRefresh = useRef(0);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let alive = true;
    const poll = async () => {
      let next = 30_000;
      try {
        const d: Status = await (await fetch("/api/sync", { cache: "no-store" })).json();
        if (!alive) return;
        setS(d);
        if (d.running) next = 3000;
        const changed = seen.current !== null && d.version !== seen.current;
        // Refresh page data as history arrives, without hammering the server.
        if (changed && (!d.running || Date.now() - lastRefresh.current > 20_000)) {
          lastRefresh.current = Date.now();
          seen.current = d.version;
          router.refresh();
        }
        if (seen.current === null) seen.current = d.version;
      } catch {
        /* offline: try again later */
      }
      if (alive) timer = setTimeout(poll, next);
    };
    poll();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [router]);

  const rescan = async () => {
    await fetch("/api/sync", { method: "POST" });
    setS((x) => (x ? { ...x, running: true, done: 0, total: 0 } : x));
  };
  const progress = s?.total ? Math.round((s.done / s.total) * 100) : 0;

  return (
    <div className="flex items-center gap-2 text-xs">
      {s?.running ? (
        <span className="flex items-center gap-2 rounded-full border border-lime-300/40 px-3 py-1.5 text-lime-200">
          <i className="h-2 w-2 animate-ping rounded-full bg-lime-300" />
          Scanning matches {progress}%
        </span>
      ) : (
        <button onClick={rescan} className="rounded-full border border-white/15 px-3 py-1.5 hover:border-lime-300 hover:text-lime-200">
          ↻ Rescan
        </button>
      )}
    </div>
  );
}
