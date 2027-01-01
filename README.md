# Predicter — Football Intelligence Centre

Next.js + PostgreSQL app that scans football fixtures and results, forecasts upcoming matches and shows them with three.js.

## Run locally
Needs Node 22+ and PostgreSQL.

```bash
npm install
cp .env.example .env                 # set DATABASE_URL
npx drizzle-kit push                 # create tables (edit drizzle.config.json if your database differs)
npm run build && npm start
```

Open http://localhost:3000. The first start scans about 20 months of matches in the background; predictions sharpen as history arrives.

## What's inside
- **Data:** ESPN's public soccer feed (no API key) for ~40 competitions, plus a worldwide sweep of upcoming days. It is undocumented and unofficial, so it can change or be restricted; check its terms before commercial use.
- **Engines:** Dixon-Coles style goals, shot-based chance quality, Elo, recent form, and margin-free bookmaker odds when published.
- **Pages:** match centre, match analysis (3D scoreline skyline, 3D line-ups, motivation, head-to-head, charts), team scans, league tables, accuracy.
- **Accuracy:** walk-forward backtest on the Accuracy page, plus forecasts locked before kick-off and graded afterwards. Forecasts are locked when a match is first viewed or listed.

## Limitations
- "Chance quality" is a proxy built from shot counts, not true event-level xG.
- Line-ups before release are each side's last used XI. Injury lists are only as complete as the feed.
- Motivation scores are rule-based context and do not change the probabilities.
- League tables ignore points deductions, conferences and competition-specific tie-breaks.

Forecasts are estimates, not betting guarantees. 18+ only; gamble responsibly.
