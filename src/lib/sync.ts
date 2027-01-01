import { db } from "@/db";
import { fixtures, matches, meta, type OddsMap } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { LEAGUE_MAP, LEAGUES } from "./leagues";

const BASE = "https://football-data.co.uk";
const FPL = "https://fantasy.premierleague.com/api/bootstrap-static/";

export const ODDS_KEYS = [
  "B365", "BFD", "BV", "BW", "PP", "SKB", "Max", "Avg", "BFE",
].flatMap((b) => [`${b}H`, `${b}D`, `${b}A`]).concat(
  ["B365", "Max", "Avg", "BFE"].flatMap((b) => [`${b}>2.5`, `${b}<2.5`]),
);

export type Player = {
  name: string;
  team: string;
  pos: string;
  minutes: number;
  starts: number;
  goals: number;
  assists: number;
  xg: number;
  xa: number;
  form: number;
  ict: number;
  status: string;
  chance: number | null;
  news: string;
  photo: string;
};

export type SyncInfo = {
  syncedAt: string;
  matches: number;
  fixtures: number;
  players: number;
  oddsUpdated: string | null;
  errors: string[];
};

/** Season codes like "2627" — a new season starts in July. */
export function seasonCodes(now = new Date()): [string, string] {
  const start = now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  const code = (y: number) => `${String(y % 100).padStart(2, "0")}${String((y + 1) % 100).padStart(2, "0")}`;
  return [code(start - 1), code(start)];
}

/** Seasons downloaded for fitting: the current one and the two before it. */
export function historyCodes(now = new Date()): string[] {
  return [seasonCodes(new Date(now.getTime() - 365 * 86_400_000))[0], ...seasonCodes(now)];
}

function parseCsv(text: string): Record<string, string>[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  const split = (line: string) => {
    const out: string[] = [];
    let cur = "";
    let quoted = false;
    for (const ch of line) {
      if (ch === '"') quoted = !quoted;
      else if (ch === "," && !quoted) {
        out.push(cur);
        cur = "";
      } else cur += ch;
    }
    out.push(cur);
    return out;
  };
  const head = split(lines[0]);
  return lines.slice(1).map((l) => {
    const cells = split(l);
    return Object.fromEntries(head.map((h, i) => [h, (cells[i] ?? "").trim()]));
  });
}

const num = (v: string | undefined) => {
  if (v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

function isoDate(d: string): string | null {
  const m = d?.match(/^(\d{2})\/(\d{2})\/(\d{2}|\d{4})$/);
  if (!m) return null;
  return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[2]}-${m[1]}`;
}

/** Source kick-off times are UK local time; convert to a real instant. */
function ukToDate(date: string, time: string): Date {
  const guess = new Date(`${date}T${time || "15:00"}:00Z`);
  const ukHour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", hourCycle: "h23" }).format(guess),
  );
  const diff = (ukHour - guess.getUTCHours() + 24) % 24;
  return new Date(guess.getTime() - diff * 3600_000);
}

const oddsFrom = (row: Record<string, string>): OddsMap => {
  const o: OddsMap = {};
  for (const k of ODDS_KEYS) {
    const v = num(row[k]);
    if (v && v > 1) o[k] = v;
  }
  return o;
};

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

async function get(url: string) {
  const res = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(25_000),
    headers: { "User-Agent": "FootballIntelligenceCentre/1.0" },
  });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res;
}

async function pool<T>(items: T[], size: number, fn: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (queue.length) await fn(queue.shift()!);
    }),
  );
}

async function setMeta(key: string, value: unknown) {
  await db
    .insert(meta)
    .values({ key, value, updatedAt: new Date() })
    .onConflictDoUpdate({ target: meta.key, set: { value, updatedAt: new Date() } });
}

export async function getMeta<T>(key: string): Promise<T | null> {
  const [row] = await db.select().from(meta).where(eq(meta.key, key));
  return row ? (row.value as T) : null;
}

async function runSync(): Promise<SyncInfo> {
  const errors: string[] = [];
  const jobs = LEAGUES.flatMap((l) => historyCodes().map((season) => ({ league: l.code, season })));
  const results: (typeof matches.$inferInsert)[] = [];

  await pool(jobs, 8, async ({ league, season }) => {
    try {
      const text = await (await get(`${BASE}/mmz4281/${season}/${league}.csv`)).text();
      for (const r of parseCsv(text)) {
        const date = isoDate(r.Date);
        const hg = num(r.FTHG);
        const ag = num(r.FTAG);
        if (!date || hg === null || ag === null || !r.HomeTeam || !r.AwayTeam) continue;
        results.push({
          id: `${league}-${date}-${slug(r.HomeTeam)}-${slug(r.AwayTeam)}`,
          league, season, date, home: r.HomeTeam, away: r.AwayTeam, hg, ag,
          hxg: num(r.HxG), axg: num(r.AxG), hs: num(r.HS), as: num(r.AS),
          hst: num(r.HST), ast: num(r.AST), hc: num(r.HC), ac: num(r.AC),
          hy: num(r.HY), ay: num(r.AY), hr: num(r.HR), ar: num(r.AR),
          odds: oddsFrom(r),
        });
      }
    } catch (e) {
      errors.push(`${league} ${season}: ${(e as Error).message}`);
    }
  });

  const unique = [...new Map(results.map((m) => [m.id!, m])).values()];
  for (let i = 0; i < unique.length; i += 500) {
    await db
      .insert(matches)
      .values(unique.slice(i, i + 500))
      .onConflictDoUpdate({
        target: matches.id,
        set: {
          hg: sql`excluded.hg`,
          ag: sql`excluded.ag`,
          hxg: sql`excluded.hxg`,
          axg: sql`excluded.axg`,
          hs: sql`excluded.hs`,
          as: sql`excluded.away_shots`,
          hst: sql`excluded.hst`,
          ast: sql`excluded.ast`,
          hc: sql`excluded.hc`,
          ac: sql`excluded.ac`,
          hy: sql`excluded.hy`,
          ay: sql`excluded.ay`,
          hr: sql`excluded.hr`,
          ar: sql`excluded.ar`,
          odds: sql`excluded.odds`,
        },
      });
  }

  let oddsUpdated: string | null = null;
  try {
    const res = await get(`${BASE}/fixtures.csv`);
    const lm = res.headers.get("last-modified");
    oddsUpdated = lm ? new Date(lm).toISOString() : null;
    const rows: (typeof fixtures.$inferInsert)[] = [];
    for (const r of parseCsv(await res.text())) {
      const date = isoDate(r.Date);
      if (!date || !LEAGUE_MAP[r.Div] || !r.HomeTeam || !r.AwayTeam) continue;
      rows.push({
        id: `${r.Div}-${date}-${slug(r.HomeTeam)}-${slug(r.AwayTeam)}`,
        league: r.Div,
        kickoff: ukToDate(date, r.Time),
        home: r.HomeTeam,
        away: r.AwayTeam,
        referee: r.Referee || null,
        odds: oddsFrom(r),
      });
    }
    const list = [...new Map(rows.map((f) => [f.id, f])).values()];
    if (list.length) {
      await db.transaction(async (tx) => {
        await tx.delete(fixtures);
        await tx.insert(fixtures).values(list);
      });
    }
  } catch (e) {
    errors.push(`fixtures: ${(e as Error).message}`);
  }

  try {
    const data = (await (await get(FPL)).json()) as {
      teams: { id: number; name: string }[];
      elements: Record<string, string | number | null>[];
    };
    const rename: Record<string, string> = {
      "Man Utd": "Man United", Spurs: "Tottenham", "Coventry City": "Coventry",
      "Hull City": "Hull", "Ipswich Town": "Ipswich",
    };
    const teams = new Map(data.teams.map((t) => [t.id, rename[t.name] ?? t.name]));
    const pos = ["", "GK", "DEF", "MID", "FWD", "MGR"];
    const players: Player[] = data.elements
      .filter((p) => Number(p.minutes) > 0 || p.status !== "a")
      .map((p) => ({
        name: String(p.web_name),
        team: teams.get(Number(p.team)) ?? "?",
        pos: pos[Number(p.element_type)] ?? "",
        minutes: Number(p.minutes),
        starts: Number(p.starts),
        goals: Number(p.goals_scored),
        assists: Number(p.assists),
        xg: Number(p.expected_goals),
        xa: Number(p.expected_assists),
        form: Number(p.form),
        ict: Number(p.ict_index),
        status: String(p.status),
        chance: p.chance_of_playing_next_round === null ? null : Number(p.chance_of_playing_next_round),
        news: String(p.news ?? ""),
        photo: String(p.code),
      }));
    await setMeta("players", players);
  } catch (e) {
    errors.push(`players: ${(e as Error).message}`);
  }

  const [m] = await db.select({ n: sql<number>`count(*)::int` }).from(matches);
  const [f] = await db.select({ n: sql<number>`count(*)::int` }).from(fixtures);
  const players = (await getMeta<Player[]>("players")) ?? [];
  const info: SyncInfo = {
    syncedAt: new Date().toISOString(),
    matches: m.n,
    fixtures: f.n,
    players: players.length,
    oddsUpdated,
    errors,
  };
  if (m.n > 0) await setMeta("sync", info);
  return info;
}

const g = globalThis as typeof globalThis & { __sync?: Promise<SyncInfo> | null };

/** Single-flight sync so concurrent visitors share one download. */
export function syncAll(): Promise<SyncInfo> {
  g.__sync ??= runSync().finally(() => {
    g.__sync = null;
  });
  return g.__sync;
}
