# PitchIQ — football predictions, odds and stats

Next.js (App Router) + PostgreSQL (Drizzle ORM). No API keys required.

## Run it
Needs Node.js 22+ and a PostgreSQL database.

```bash
npm install
cp .env.example .env      # set DATABASE_URL
npx drizzle-kit push      # create the tables
npm run build && npm start
```

Open http://localhost:3000. The first visit downloads two seasons of results, so it takes longer.
Hosting needs a Node server and Postgres; GitHub Pages cannot run it.

## Pages
- **Home** – strongest picks, price gaps, live countdowns
- **Matches** – every upcoming fixture with probabilities; each opens a full breakdown with
  step-by-step reasoning, score chart, odds comparison, team and player stats
- **Odds Scanner** – bookmaker prices against our fair odds
- **Wins & Record** – walk-forward backtest, hit rate, profit/loss
- **Team Stats**, **Players** (Premier League only), **Match Lab**

## How predictions work
A time-weighted attack/defence Poisson model (goals blended with xG, Dixon-Coles correction),
then combined 25% model / 75% bookmaker consensus. The reasoning text is generated from these
numbers by fixed rules; it is not a large language model.

## Read this before betting
In the backtest this system did **not** beat the bookmakers: its hit rate matched simply backing
the favourite, and flat stakes on its "value" picks lost money. The Record page shows the current
figures. Over/under picks are not backtested.

The model weight was chosen after comparing values on the current season, so treat the backtest as,
if anything, optimistic.

## Data
- Results, fixtures and odds: football-data.co.uk. Odds are periodic snapshots, not live.
- Players and injuries: Fantasy Premier League feed (unofficial).

Check each source's terms before public or commercial use. Data refreshes when a visit finds it
more than 3 hours old. 18+ only.
