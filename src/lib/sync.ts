import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { matches, syncLog } from "@/db/schema";
import { ESPN, getJson, parseEvent, type MatchInsert } from "./espn";
import { LEAGUES } from "./leagues";

type Job = { key: string; url: string; league: string; other?: boolean };
type State = {
  running: boolean;
  done: number;
  total: number;
  failed: number;
  startedAt: number;
  finishedAt: number;
  version: number;
};

const g = globalThis as typeof globalThis & { __sync?: State; __syncTimer?: NodeJS.Timeout };
export const syncState: State = (g.__sync ??= {
  running: false,
  done: 0,
  total: 0,
  failed: 0,
  startedAt: 0,
  finishedAt: 0,
  version: 0,
});

const ym = (d: Date) => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
const ymd = (d: Date) => `${ym(d)}${String(d.getUTCDate()).padStart(2, "0")}`;
const monthShift = (n: number) => {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
};

const HISTORY_MONTHS = 17;
const AHEAD_MONTHS = 2;

/** Decide which league-months are stale. Current data first, history afterwards. */
async function plan(force: boolean): Promise<Job[]> {
  const logs = new Map((await db.select().from(syncLog)).map((l) => [l.key, l.fetchedAt.getTime()]));
  const now = Date.now();
  const offsets = [0, 1, -1];
  for (let i = 2; i <= AHEAD_MONTHS; i++) offsets.push(i);
  for (let i = 2; i <= HISTORY_MONTHS; i++) offsets.push(-i);

  const jobs: Job[] = [];
  for (const off of offsets) {
    const start = monthShift(off);
    const end = monthShift(off + 1).getTime();
    const month = ym(start);
    for (const l of LEAGUES) {
      const key = `${l.slug}:${month}`;
      const last = logs.get(key);
      let stale = !last;
      if (last) {
        if (off === 0) stale = now - last > (force ? 60_000 : 10 * 60_000);
        else if (off > 0) stale = now - last > 3 * 3600_000;
        else stale = last < end + 2 * 86400_000 && now - last > 3600_000;
      }
      if (stale) {
        jobs.push({ key, league: l.slug, url: `${ESPN}/${l.slug}/scoreboard?dates=${month}&limit=500` });
      }
    }
  }

  // Worldwide sweep: picks up matches from competitions not listed above.
  for (let i = -2; i < 8; i++) {
    const day = ymd(new Date(now + i * 86400_000));
    const key = `all:${day}`;
    const last = logs.get(key);
    if (!last || now - last > 3 * 3600_000) {
      jobs.push({ key, league: "other", other: true, url: `${ESPN}/all/scoreboard?dates=${day}&limit=1000` });
    }
  }
  return jobs;
}

async function upsert(rows: MatchInsert[], keepLeague: boolean) {
  const unique = [...new Map(rows.map((r) => [r.id, r])).values()];
  const ex = (c: string) => sql.raw(`excluded.${c}`);
  for (let i = 0; i < unique.length; i += 200) {
    const q = db.insert(matches).values(unique.slice(i, i + 200));
    await q.onConflictDoUpdate({
      target: matches.id,
      // The worldwide sweep must never relabel a match owned by a listed league.
      setWhere: keepLeague ? eq(matches.league, "other") : undefined,
      set: {
        league: ex("league"),
        competition: ex("competition"),
        date: ex("date"),
        state: ex("state"),
        statusText: ex("status_text"),
        homeGoals: ex("home_goals"),
        awayGoals: ex("away_goals"),
        venue: ex("venue"),
        homeStats: ex("home_stats"),
        awayStats: ex("away_stats"),
        events: ex("events"),
        odds: sql`coalesce(excluded.odds, ${matches.odds})`,
        updatedAt: ex("updated_at"),
      },
    });
  }
}

async function runJob(job: Job) {
  const data = await getJson(job.url);
  const rows: MatchInsert[] = [];
  for (const ev of data.events ?? []) {
    const row = parseEvent(ev, job.league);
    if (row) rows.push(row);
  }
  if (rows.length) await upsert(rows, Boolean(job.other));
  await db
    .insert(syncLog)
    .values({ key: job.key, fetchedAt: new Date(), count: rows.length })
    .onConflictDoUpdate({ target: syncLog.key, set: { fetchedAt: new Date(), count: rows.length } });
}

async function run(force: boolean) {
  const jobs = await plan(force);
  syncState.total = jobs.length;
  syncState.done = 0;
  syncState.failed = 0;
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      try {
        await runJob(job);
      } catch (e) {
        syncState.failed++;
        console.warn("[sync]", job.key, e instanceof Error ? e.message : e);
      }
      syncState.done++;
      if (syncState.done % 20 === 0) syncState.version++;
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  if (jobs.length) syncState.version++;
}

/** Fire-and-forget background refresh. Safe to call on every request. */
export function ensureSync(force = false) {
  if (syncState.running) return;
  if (!force && Date.now() - syncState.finishedAt < 5 * 60_000) return;
  syncState.running = true;
  syncState.startedAt = Date.now();
  run(force)
    .catch((e) => console.error("[sync] failed", e))
    .finally(() => {
      syncState.running = false;
      syncState.finishedAt = Date.now();
    });
}

export function startScheduler() {
  if (g.__syncTimer) return;
  ensureSync();
  g.__syncTimer = setInterval(() => ensureSync(), 6 * 60_000);
  g.__syncTimer.unref?.();
}
