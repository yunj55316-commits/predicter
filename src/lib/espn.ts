/** ESPN's public (unofficial, keyless) soccer feeds: crests, live scores, match events, transfers, news. */
import { db } from "@/db";
import { fixtures, matches, meta } from "@/db/schema";
import { eq } from "drizzle-orm";
import { countryOf } from "./model";

const SITE = "https://site.api.espn.com/apis/site/v2/sports/soccer";

export const SLUGS: Record<string, string> = {
  E0: "eng.1", E1: "eng.2", E2: "eng.3", E3: "eng.4", EC: "eng.5",
  SP1: "esp.1", SP2: "esp.2", I1: "ita.1", I2: "ita.2", D1: "ger.1", D2: "ger.2",
  F1: "fra.1", F2: "fra.2", N1: "ned.1", P1: "por.1", B1: "bel.1", T1: "tur.1", G1: "gre.1",
  SC0: "sco.1", SC1: "sco.2", SC2: "sco.3", SC3: "sco.4",
};

export const LEAGUE_ESPN_ID: Record<string, number> = { E0: 23, SP1: 15, I1: 12, D1: 10, F1: 9, E1: 24, N1: 11, P1: 14, SC0: 45 };
export const leagueLogo = (code: string) =>
  LEAGUE_ESPN_ID[code] ? `https://a.espncdn.com/i/leaguelogos/soccer/500/${LEAGUE_ESPN_ID[code]}.png` : null;

type Cache = Map<string, { at: number; value: Promise<unknown> }>;
const g = globalThis as typeof globalThis & { __espn?: Cache; __crests?: Promise<TeamBook> | null };
const cache: Cache = (g.__espn ??= new Map());

/** Single-flight in-memory cache so many visitors cost one upstream request. */
export function cached<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.value as Promise<T>;
  const value = load().catch((e) => {
    cache.delete(key);
    throw e;
  });
  cache.set(key, { at: Date.now(), value });
  return value;
}

export async function getJson<T>(url: string, timeout = 9000): Promise<T> {
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(timeout) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return (await res.json()) as T;
}

/* ---------------- team names ---------------- */

const ALIASES: Record<string, string> = {
  "Man United": "Manchester United", "Man City": "Manchester City", "Nott'm Forest": "Nottingham Forest",
  "Sheffield Weds": "Sheffield Wednesday", "Peterboro": "Peterborough United", "Bristol Rvs": "Bristol Rovers",
  "Milton Keynes Dons": "MK Dons", "Oxford": "Oxford United", "Fylde": "AFC Fylde", "Hornchurch": "AFC Hornchurch",
  "Boston Utd": "Boston United", "Ath Bilbao": "Athletic Club", "Ath Madrid": "Atlético Madrid",
  "Sociedad": "Real Sociedad", "Betis": "Real Betis", "Celta": "Celta Vigo", "Espanol": "Espanyol",
  "Vallecano": "Rayo Vallecano", "La Coruna": "Deportivo", "Santander": "Racing Santander",
  "Sp Gijon": "Sporting Gijón", "Sociedad B": "Real Sociedad II", "Celta B": "Celta Fortuna",
  "Inter": "Internazionale", "Milan": "AC Milan", "Roma": "AS Roma", "Verona": "Hellas Verona",
  "Ein Frankfurt": "Eintracht Frankfurt", "FC Koln": "FC Cologne", "M'gladbach": "Borussia Mönchengladbach",
  "Dortmund": "Borussia Dortmund", "Leverkusen": "Bayer Leverkusen", "Mainz": "Mainz", "Paris SG": "Paris Saint-Germain",
  "St Etienne": "Saint-Etienne", "Nijmegen": "NEC Nijmegen", "For Sittard": "Fortuna Sittard", "Zwolle": "PEC Zwolle",
  "Den Haag": "ADO Den Haag", "Sp Lisbon": "Sporting CP", "Sp Braga": "Braga", "Guimaraes": "Vitória de Guimaraes",
  "St. Gilloise": "Union St.-Gilloise", "Oud-Heverlee Leuven": "OH Leuven", "Waregem": "Zulte-Waregem",
  "Beveren": "Waasland-Beveren", "Genk": "Racing Genk", "Buyuksehyr": "Istanbul Basaksehir", "Goztep": "Goztepe",
  "Olympiakos": "Olympiacos", "Dundee": "Dundee", "Raith Rvs": "Raith Rovers", "Inverness C": "Inverness CT",
  "Queen of Sth": "Queen of the South", "Airdrie Utd": "Airdrieonians", "Elgin": "Elgin City", "Spartans": "Spartans FC",
  "Asteras Tripolis": "Asteras Tripoli", "Levadeiakos": "Levadiakos", "Amedspor": "Amed SFK", "Erzurumspor": "Erzurum BB",
  "St Truiden": "Sint-Truidense", "Wealdstone": "Wealdstone", "QPR": "Queens Park Rangers",
};

const STOP = new Set(["fc", "afc", "cf", "sc", "ac", "as", "sv", "ssc", "us", "cd", "ud", "rc", "de", "club", "calcio", "1", "04", "05", "07"]);
const words = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter((w) => !STOP.has(w));
export const normName = (s: string) => words(s).join("");

export type TeamBrand = { logo: string; color: string; espnId: string };
export type TeamBook = Record<string, TeamBrand>;

type EspnTeam = {
  id: string; displayName: string; shortDisplayName: string; color?: string; alternateColor?: string;
  logos?: { href: string }[]; logo?: string;
};

function findTeam(name: string, list: EspnTeam[]): EspnTeam | undefined {
  const wanted = normName(ALIASES[name] ?? name);
  const raw = normName(name);
  const names = (t: EspnTeam) => [normName(t.displayName), normName(t.shortDisplayName)];
  const exact = list.find((t) => names(t).some((n) => n === wanted || n === raw));
  if (exact) return exact;
  const parts = words(ALIASES[name] ?? name);
  const loose = list.filter((t) => {
    const full = words(t.displayName);
    return parts.every((p) => full.some((w) => w.startsWith(p)));
  });
  return loose.length === 1 ? loose[0] : undefined;
}

export async function leagueTeamList(code: string): Promise<EspnTeam[]> {
  const j = await getJson<{ sports: { leagues: { teams: { team: EspnTeam }[] }[] }[] }>(`${SITE}/${SLUGS[code]}/teams?limit=100`);
  return j.sports[0].leagues[0].teams.map((t) => t.team);
}

async function buildTeamBook(): Promise<TeamBook> {
  const [m, f] = await Promise.all([
    db.selectDistinct({ league: matches.league, name: matches.home }).from(matches),
    db.selectDistinct({ league: fixtures.league, name: fixtures.home }).from(fixtures),
  ]);
  const lists = new Map<string, EspnTeam[]>();
  await Promise.all(
    Object.keys(SLUGS).map(async (code) => {
      lists.set(code, await leagueTeamList(code).catch(() => []));
    }),
  );
  const book: TeamBook = {};
  for (const { league, name } of [...m, ...f]) {
    if (book[name]) continue;
    // own league first, then the other divisions of the same country (promotion / relegation)
    const codes = [league, ...Object.keys(SLUGS).filter((c) => c !== league && countryOf(c) === countryOf(league))];
    for (const code of codes) {
      const t = findTeam(name, lists.get(code) ?? []);
      const logo = t?.logos?.[0]?.href ?? t?.logo;
      if (t) {
        const pale = !t.color || ["ffffff", "000000"].includes(t.color.toLowerCase());
        book[name] = { logo: logo ?? "", color: `#${(pale ? t.alternateColor : t.color) ?? "3b82f6"}`, espnId: t.id };
        break;
      }
    }
  }
  return book;
}

/** Crests and club colours keyed by our team names. Stored in the database and refreshed weekly. */
export async function getTeamBook(): Promise<TeamBook> {
  const [row] = await db.select().from(meta).where(eq(meta.key, "teambook2"));
  const stored = row?.value as TeamBook | undefined;
  const fresh = row && Date.now() - row.updatedAt.getTime() < 7 * 86_400_000;
  if (fresh) return stored!;
  g.__crests ??= buildTeamBook()
    .then(async (book) => {
      if (Object.keys(book).length > 50) {
        await db
          .insert(meta)
          .values({ key: "teambook2", value: book, updatedAt: new Date() })
          .onConflictDoUpdate({ target: meta.key, set: { value: book, updatedAt: new Date() } });
      }
      return book;
    })
    .finally(() => {
      g.__crests = null;
    });
  return stored ?? g.__crests;
}

/* ---------------- live scores ---------------- */

export type LiveEvent = { minute: string; kind: "goal" | "yellow" | "red" | "sub" | "info"; side?: "home" | "away"; title: string; detail: string };
export type LiveSide = { id: string; name: string; logo: string; color: string; score: number };
export type LiveMatch = {
  id: string; league: string; date: string; state: "pre" | "in" | "post"; clock: string;
  home: LiveSide; away: LiveSide; events: LiveEvent[];
  /** Our model's view, added by lib/forecast. */
  forecast?: { H: number; D: number; A: number; live: boolean };
};

type Competitor = { homeAway: "home" | "away"; score?: string; team: EspnTeam };
type Detail = {
  type: { text: string }; clock: { displayValue: string }; team?: { id: string };
  scoringPlay?: boolean; redCard?: boolean; yellowCard?: boolean; ownGoal?: boolean; penaltyKick?: boolean;
  athletesInvolved?: { displayName: string }[];
};
type Board = {
  events?: {
    id: string; date: string;
    competitions: {
      status: { displayClock: string; type: { state: "pre" | "in" | "post"; shortDetail: string } };
      competitors: Competitor[]; details?: Detail[];
    }[];
  }[];
};

export function getBoard(code: string, date?: string): Promise<LiveMatch[]> {
  const query = date ? `?dates=${date}&limit=200` : "";
  return cached(`board:${code}:${date ?? ""}`, 25_000, async () => {
    const j = await getJson<Board>(`${SITE}/${SLUGS[code]}/scoreboard${query}`);
    return (j.events ?? []).map((e): LiveMatch => {
      const c = e.competitions[0];
      const side = (where: "home" | "away"): LiveSide => {
        const x = c.competitors.find((t) => t.homeAway === where)!;
        return {
          id: x.team.id, name: x.team.shortDisplayName, logo: x.team.logo ?? "",
          color: `#${x.team.color ?? "3b82f6"}`, score: Number(x.score ?? 0),
        };
      };
      const teamName = (id?: string) => c.competitors.find((t) => t.team.id === id)?.team.shortDisplayName ?? "";
      return {
        id: e.id, league: code, date: e.date, state: c.status.type.state,
        clock: c.status.type.state === "in" ? c.status.displayClock : c.status.type.shortDetail,
        home: side("home"), away: side("away"),
        events: (c.details ?? []).map((d) => ({
          minute: d.clock.displayValue,
          side: c.competitors.find((t) => t.team.id === d.team?.id)?.homeAway,
          kind: d.scoringPlay ? "goal" : d.redCard ? "red" : d.yellowCard ? "yellow" : "info",
          title: d.scoringPlay
            ? `Goal ${teamName(d.team?.id)}${d.ownGoal ? " (own goal)" : d.penaltyKick ? " (pen)" : ""}`
            : d.type.text,
          detail: `${d.athletesInvolved?.[0]?.displayName ?? ""} ${d.scoringPlay ? "" : `(${teamName(d.team?.id)})`}`.trim(),
        })),
      };
    });
  });
}

/** Finds the ESPN event for one of our fixtures. */
export async function findEvent(code: string, home: string, away: string, kickoff: Date): Promise<LiveMatch | null> {
  const book = await getTeamBook().catch((): TeamBook => ({}));
  const date = kickoff.toISOString().slice(0, 10).replaceAll("-", "");
  const board = await getBoard(code, date).catch(() => []);
  const same = (ours: string, theirs: LiveSide) =>
    (!!book[ours] && (theirs.id === book[ours].espnId || (!!theirs.logo && theirs.logo === book[ours].logo))) || normName(ours) === normName(theirs.name);
  return board.find((m) => same(home, m.home) || same(away, m.away)) ?? null;
}

export type Leader = { teamId: string; team: string; name: string; headshot: string | null; stats: string[] };
export type MatchExtra = { events: LiveEvent[]; leaders: Leader[]; venue: string | null };

type Summary = {
  gameInfo?: { venue?: { fullName?: string } };
  keyEvents?: {
    type: { type?: string; text: string }; clock?: { displayValue: string }; scoringPlay?: boolean;
    shortText?: string; team?: { displayName: string }; participants?: { athlete: { displayName: string } }[];
  }[];
  leaders?: {
    team: EspnTeam;
    leaders?: { displayName: string; leaders?: { displayValue: string; athlete: { displayName: string; headshot?: { href: string } } }[] }[];
  }[];
};

export function getSummary(code: string, eventId: string): Promise<MatchExtra> {
  return cached(`summary:${eventId}`, 30_000, async () => {
    const j = await getJson<Summary>(`${SITE}/${SLUGS[code]}/summary?event=${eventId}`);
    const events = (j.keyEvents ?? []).flatMap((k): LiveEvent[] => {
      const t = k.type.type ?? k.type.text.toLowerCase();
      const kind: LiveEvent["kind"] | null = k.scoringPlay ? "goal" : t.includes("red") ? "red"
        : t.includes("yellow") ? "yellow" : t.includes("substitution") ? "sub"
        : t.includes("halftime") || t.includes("kickoff") || t.includes("full") || t.includes("end-regular") ? "info" : null;
      if (!kind) return [];
      const people = (k.participants ?? []).map((p) => p.athlete.displayName);
      return [{
        minute: k.clock?.displayValue ?? "",
        kind,
        title: kind === "goal" ? `Goal ${k.team?.displayName ?? ""}` : k.type.text,
        detail: kind === "sub" && people.length > 1 ? `${people[0]} for ${people[1]}` : (people[0] ?? ""),
      }];
    });
    const leaders = (j.leaders ?? []).flatMap((t): Leader[] => {
      const top = t.leaders?.find((l) => l.leaders?.length)?.leaders?.[0];
      if (!top) return [];
      const stats = (t.leaders ?? []).flatMap((l) => {
        const x = l.leaders?.find((y) => y.athlete.displayName === top.athlete.displayName);
        return x ? [`${l.displayName}: ${x.displayValue}`] : [];
      });
      return [{ teamId: t.team.id, team: t.team.displayName, name: top.athlete.displayName, headshot: top.athlete.headshot?.href ?? null, stats }];
    });
    return { events: events.reverse(), leaders, venue: j.gameInfo?.venue?.fullName ?? null };
  });
}

/* ---------------- transfers & news ---------------- */

export type Transfer = { date: string; player: string; from: string; to: string; fromLogo: string; toLogo: string; fee: string };

type Side = { displayName?: string; logos?: { href: string }[] };
type Tx = { date: string; athlete?: { displayName: string }; from?: Side; to?: Side; type?: string; displayAmount?: string };

export function getTransfers(code: string): Promise<Transfer[]> {
  return cached(`transfers:${code}`, 30 * 60_000, async () => {
    const year = new Date().getUTCFullYear();
    const pages = await Promise.all(
      [year - 2, year - 1, year].map((season) =>
        // no catch here: a failed download must not be cached as "no transfers". These files run to several MB.
        getJson<{ transactions?: Tx[] }>(`${SITE}/${SLUGS[code]}/transactions?season=${season}&limit=1000`, 25_000),
      ),
    );
    const rows = pages
      .flatMap((p) => p.transactions ?? [])
      .filter((t) => t.athlete && (t.from || t.to))
      .map((t) => ({
        date: t.date, player: t.athlete!.displayName,
        from: t.from?.displayName ?? "Unattached", to: t.to?.displayName ?? "Unattached",
        fromLogo: t.from?.logos?.[0]?.href ?? "", toLogo: t.to?.logos?.[0]?.href ?? "",
        fee: t.displayAmount || t.type || "",
      }))
      .sort((a, b) => b.date.localeCompare(a.date));
    return rows.slice(0, 120);
  });
}

export type Article = { headline: string; description: string; published: string; image: string | null; url: string };

export function getNews(code: string): Promise<Article[]> {
  return cached(`news:${code}`, 10 * 60_000, async () => {
    const j = await getJson<{
      articles?: { headline: string; description?: string; published: string; images?: { url: string }[]; links?: { web?: { href: string } } }[];
    }>(`${SITE}/${SLUGS[code]}/news?limit=12`);
    return (j.articles ?? []).map((a) => ({
      headline: a.headline, description: a.description ?? "", published: a.published,
      image: a.images?.[0]?.url ?? null, url: a.links?.web?.href ?? "https://www.espn.com/football/",
    }));
  });
}
