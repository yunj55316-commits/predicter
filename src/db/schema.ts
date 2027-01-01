import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export type StatMap = Record<string, number>;
export type MatchEvent = {
  min: number;
  clock: string;
  team: string;
  kind: "goal" | "yellow" | "red";
  player: string;
  penalty?: boolean;
  ownGoal?: boolean;
};
export type Odds = {
  home?: number;
  draw?: number;
  away?: number;
  overUnder?: number;
  provider?: string;
};

export const matches = pgTable(
  "matches",
  {
    id: text("id").primaryKey(),
    league: text("league").notNull(),
    competition: text("competition").notNull(),
    date: timestamp("date", { withTimezone: true }).notNull(),
    state: text("state").notNull(), // pre | in | post | off
    statusText: text("status_text").notNull().default(""),
    homeId: text("home_id").notNull(),
    awayId: text("away_id").notNull(),
    homeName: text("home_name").notNull(),
    awayName: text("away_name").notNull(),
    homeLogo: text("home_logo"),
    awayLogo: text("away_logo"),
    homeColor: text("home_color"),
    awayColor: text("away_color"),
    homeGoals: integer("home_goals"),
    awayGoals: integer("away_goals"),
    venue: text("venue"),
    neutral: boolean("neutral").notNull().default(false),
    homeStats: jsonb("home_stats").$type<StatMap>(),
    awayStats: jsonb("away_stats").$type<StatMap>(),
    events: jsonb("events").$type<MatchEvent[]>(),
    odds: jsonb("odds").$type<Odds>(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("matches_date_idx").on(t.date),
    index("matches_home_idx").on(t.homeId),
    index("matches_away_idx").on(t.awayId),
  ],
);

export const syncLog = pgTable("sync_log", {
  key: text("key").primaryKey(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
  count: integer("count").notNull().default(0),
});

export const apiCache = pgTable("api_cache", {
  key: text("key").primaryKey(),
  data: jsonb("data").notNull(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
});

/** Forecasts locked before kickoff so they can be graded honestly later. */
export const predictions = pgTable("predictions", {
  matchId: text("match_id").primaryKey(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  pHome: real("p_home").notNull(),
  pDraw: real("p_draw").notNull(),
  pAway: real("p_away").notNull(),
  over25: real("over25").notNull(),
  btts: real("btts").notNull(),
  score: text("score").notNull(),
});
