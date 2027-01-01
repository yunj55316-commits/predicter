# Football Intelligence Centre — free-first starter

## Run locally
```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Add a football-data.org token if you have one
uvicorn app.main:app --reload
```
Open http://127.0.0.1:8000. API docs: http://127.0.0.1:8000/docs

## Included
- FastAPI backend and SQLite storage
- football-data.org fixture ingestion adapter (token required; coverage varies)
- Historical CSV importer using common football-data.co.uk columns
- Team form endpoint
- Poisson goals model with transparent fallback and confidence warnings
- Polished responsive dashboard
- Prediction audit table and metrics endpoint

## Endpoints
`GET /health`, `GET /api/fixtures`, `GET /api/teams/{team}/form`,
`POST /api/predict`, `POST /api/ingest/football-data`,
`POST /api/ingest/csv`, `GET /api/model/metrics`.

## Scope and honest limitations
This is a runnable starter, not a deployed global live-data service. Free API tiers have competition/rate limits. Player-level xG, xA, event data, injuries, line-ups and live odds require a provider that supplies those fields with suitable rights. The starter shows those fields as unavailable instead of inventing them. Do not bypass site terms or paywalls.

## Next production upgrades
PostgreSQL, scheduled ingestion workers, provider-specific adapters, player/event schema,
Dixon-Coles correction, Elo, xG models, calibrated ensemble, time-based backtesting,
Brier score/log loss, monitoring and authentication.
