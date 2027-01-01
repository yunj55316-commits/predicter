import { integer, jsonb, pgTable, real, text, timestamp, index } from "drizzle-orm/pg-core";

export type OddsMap = Record<string, number>;

export const matches = pgTable(
  "matches",
  {
    id: text("id").primaryKey(),
    league: text("league").notNull(),
    season: text("season").notNull(),
    date: text("date").notNull(), // YYYY-MM-DD
    home: text("home").notNull(),
    away: text("away").notNull(),
    hg: integer("hg").notNull(),
    ag: integer("ag").notNull(),
    hxg: real("hxg"),
    axg: real("axg"),
    hs: integer("hs"),
    as: integer("away_shots"),
    hst: integer("hst"),
    ast: integer("ast"),
    hc: integer("hc"),
    ac: integer("ac"),
    hy: integer("hy"),
    ay: integer("ay"),
    hr: integer("hr"),
    ar: integer("ar"),
    odds: jsonb("odds").$type<OddsMap>().notNull(),
  },
  (t) => [index("matches_league_date_idx").on(t.league, t.date)],
);

export const fixtures = pgTable("fixtures", {
  id: text("id").primaryKey(),
  league: text("league").notNull(),
  kickoff: timestamp("kickoff", { withTimezone: true }).notNull(),
  home: text("home").notNull(),
  away: text("away").notNull(),
  referee: text("referee"),
  odds: jsonb("odds").$type<OddsMap>().notNull(),
});

export const meta = pgTable("meta", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<unknown>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
