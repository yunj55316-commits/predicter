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
- **Dashboard** – fixture strip, predicted score, win probability, confidence, team comparison, form, markets
- **Live Tables** – points tables for 22 leagues (overall, home, away), checked every minute
- **Team Scanner** – every club ranked by rating, attack, defence or points; each has a squad scan, player stats,
  recent results, home/away splits and predictions for its next matches
- **Player Analytics** – every squad in a league (ESPN); Premier League also has xG and injury news
- **Live Scores** – all 22 leagues, with an in-play estimate that follows the score, clock and red cards
- **Betting Insights** – value scanner, bookmaker margins, tightest markets, model-against-market gaps
- **Matches**, **Model Insights**, **Wins & Record**, **Season Sim**, **League Stats**, **Transfers**,
  **Injury News**, **Match Lab**, **Settings**

## How predictions work
Engines: bookmaker consensus (Shin), Dixon-Coles goal model, shots-on-target model, Elo, pi-rating,
form, home/away split and territory (shot and corner share). A learned ensemble (multinomial logistic
regression, `src/lib/brain.ts`) combines them. Without bookmaker prices it also uses rest days, fixture
load, finishing luck, division and expected goal totals.

It was fitted on 2021-22 to 2024-25 and scored on 2025-26 to 2 January 2027, which it never saw
(log loss, lower is better; hit rate):

| Matches | previous blend | learned ensemble | bookmakers alone |
|---|---|---|---|
| Without prices (11,285) | 1.0120, 49.6% | 1.0085, 49.8% | – |
| With prices (11,273) | 0.9983, 50.9% | 0.9976, 51.1% | 0.9980, 51.0% |

These are small gains. The gap to the bookmakers is too small to count as an edge.

Squad and player stats are shown for information; they do not feed the predictions.
The in-play estimate is a simple time-remaining Poisson model and has not been backtested.
The match simulator and cut scene are illustrations.

## Data
- Results, fixtures and odds: football-data.co.uk. Odds are periodic snapshots, not live.
- Live scores, standings, squads, player stats, crests, transfers: ESPN's public feed (unofficial, no key).
- Premier League xG and injuries: Fantasy Premier League feed (unofficial).

Check each source's terms before public or commercial use. Results refresh when a visit finds them
more than an hour old. Club badges and player photos belong to their owners. 18+ only.

## Read this before betting
The model has not been shown to beat bookmaker prices. A higher hit rate on confident picks comes
with shorter odds. Over/under picks are not included in the profit backtest.
