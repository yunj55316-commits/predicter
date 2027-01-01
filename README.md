# Football Intelligence Centre — predictions, live scores, odds and stats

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
- **Dashboard** – fixture strip, predicted score, win probability, confidence and top factors, team comparison,
  form and stats charts, key players, markets, league table, live updates, model performance, 3D cut scenes
- **Live Scores**, **Transfers**, **Injury News**, **Settings**
- **Matches** – every upcoming fixture; each opens a 3D match simulator, engine-by-engine view,
  goal lines and extra markets, 3D scoreline chart, odds comparison, team and player stats
- **Odds Scanner** – bookmaker prices against our fair odds
- **Wins & Record** – walk-forward backtest, hit rate, profit/loss
- **Engine** – current engine weights, accuracy of each engine, calibration chart
- **Season Sim** – the rest of the season played 4,000 times (double round-robin leagues only)
- **Team Stats**, **Players** (Premier League only), **Match Lab**

## How predictions work
Seven engines each give home / draw / away chances:

1. bookmaker consensus with the margin removed (Shin's method)
2. time-weighted Dixon-Coles Poisson model (goals blended with shots on target and xG)
3. the same fit driven only by shots on target
4. Elo power rating
5. pi-rating (separate home and away strength)
6. form over the last eight matches
7. home side's home record against the visitor's away record

Blend weights are fixed and were tuned on 2023-24 and 2024-25, then checked on 2025-26 onwards
(log loss, lower is better, about 11,000 matches):

| | before | after |
|---|---|---|
| Matches with bookmaker prices | 1.0008 | 0.9983 |
| Matches without prices (goal model before, new blend after) | about 1.017-1.020 | 1.0121 |

With prices, no blend beat the market on its own, so it carries 92% of the weight. Form and
home/away split are shown for context and carry no weight. Three seasons of results are downloaded.

The match simulator and cut scene are illustrations. Goal minutes, passing, player movements and
named players in the animation are not predictions.

Code: `src/lib/engines.ts` (engines and blend), `src/lib/sim.ts` (simulation and markets),
`src/components/three/` (3D scenes; `players.ts` is the footballer model).

## Read this before betting
The model has not been shown to beat bookmaker prices. A higher hit rate on confident picks comes
with shorter odds. Over/under picks are not backtested.

## Data
- Results, fixtures and odds: football-data.co.uk. Odds are periodic snapshots, not live.
- Players and injuries: Fantasy Premier League feed (unofficial).
- Crests, live scores, match events, transfers and headlines: ESPN's public feed (unofficial, no key).
  Club badges and player photos belong to their owners.

Check each source's terms before public or commercial use. Data refreshes when a visit finds it
more than 3 hours old. 18+ only.
