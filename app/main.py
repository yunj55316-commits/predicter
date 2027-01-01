import os,csv,io
from datetime import datetime,timezone
from fastapi import FastAPI,HTTPException,UploadFile,File
from fastapi.responses import HTMLResponse
from pydantic import BaseModel,Field
from dotenv import load_dotenv
from .db import init,connect
from .provider import fixtures
from .model import predict,VERSION
load_dotenv()
app=FastAPI(title="Football Intelligence Centre",version="0.1")
@app.on_event("startup")
def startup(): init()
class Request(BaseModel):
    home_team:str=Field(min_length=2); away_team:str=Field(min_length=2)
    home_advantage:float=Field(default=.18,ge=-.5,le=.5)
@app.get("/health")
def health(): return {"status":"ok","model":VERSION}
@app.get("/api/fixtures")
def get_fixtures():
    with connect() as c: return [dict(x) for x in c.execute("SELECT * FROM matches ORDER BY date DESC LIMIT 200")]
@app.get("/api/teams/{team}/form")
def form(team:str):
    with connect() as c:
        rows=c.execute("SELECT * FROM matches WHERE (home_team=? OR away_team=?) AND home_goals IS NOT NULL AND away_goals IS NOT NULL ORDER BY date DESC LIMIT 10",(team,team)).fetchall()
    out=[]
    for x in rows:
        r=dict(x); ishome=r["home_team"]==team
        gf=r["home_goals"] if ishome else r["away_goals"]; ga=r["away_goals"] if ishome else r["home_goals"]
        out.append({"date":r["date"],"opponent":r["away_team"] if ishome else r["home_team"],
        "score":f"{gf}-{ga}","result":"W" if gf>ga else "D" if gf==ga else "L"})
    return {"team":team,"last_matches":out,"player_feed":"not connected"}
@app.post("/api/predict")
def make_prediction(q:Request):
    with connect() as c: rows=[dict(x) for x in c.execute("SELECT * FROM matches ORDER BY date DESC LIMIT 3000")]
    d=predict(rows,q.home_team,q.away_team,q.home_advantage)
    with connect() as c:
        c.execute("INSERT INTO predictions(created_at,home_team,away_team,p_home,p_draw,p_away,expected_home,expected_away,model) VALUES(?,?,?,?,?,?,?,?,?)",
        (datetime.now(timezone.utc).isoformat(),q.home_team,q.away_team,d["home_win"],d["draw"],d["away_win"],d["expected_home_goals"],d["expected_away_goals"],VERSION))
    return d
@app.post("/api/ingest/football-data")
async def ingest():
    try:d=await fixtures()
    except Exception as e:raise HTTPException(502,str(e))
    with connect() as c:
        for m in d["matches"]:
            c.execute("INSERT OR REPLACE INTO matches VALUES(?,?,?,?,?,?,?,?,?,?)",
            tuple(m[k] for k in ["id","date","competition","home_team","away_team","home_goals","away_goals","status","source","fetched_at"]))
    return {"message":d["message"],"configured":d["configured"]}
@app.post("/api/ingest/csv")
async def csv_ingest(file:UploadFile=File(...)):
    rows=csv.DictReader(io.StringIO((await file.read()).decode("utf-8-sig"))); n=0
    with connect() as c:
        for r in rows:
            try:
                dt=datetime.strptime(r["Date"],"%d/%m/%Y").date().isoformat()
                hg,ag=int(r["FTHG"]),int(r["FTAG"])
                h,a=r["HomeTeam"],r["AwayTeam"]
            except Exception:continue
            ident=f"csv:{dt}:{h}:{a}"
            c.execute("INSERT OR REPLACE INTO matches VALUES(?,?,?,?,?,?,?,?,?,?)",
            (ident,dt,"CSV import",h,a,hg,ag,"FINISHED","uploaded CSV",datetime.now(timezone.utc).isoformat()));n+=1
    return {"imported":n,"note":"Historical match results only; player metrics are not included."}
@app.get("/api/model/metrics")
def metrics():
    with connect() as c:
        m=c.execute("SELECT COUNT(*) FROM matches").fetchone()[0]
        p=c.execute("SELECT COUNT(*) FROM predictions").fetchone()[0]
    return {"matches":m,"predictions":p,"validated_accuracy":None,
    "note":"Accuracy requires time-safe backtesting against later final results."}
@app.get("/",response_class=HTMLResponse)
def home(): return PAGE
PAGE = '''<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pitch Intelligence</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#0a1220;color:#edf4fc;font:15px system-ui}main{max-width:1100px;margin:auto;padding:28px 18px}
header{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px}.tag{color:#9fc7ef;border:1px solid #36516f;border-radius:30px;padding:7px 12px;font-size:12px}
h1{font-size:clamp(26px,4vw,38px);margin:10px 0}.muted,small{color:#9aacc2}.cards{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:22px 0}
.card{background:linear-gradient(145deg,#17263a,#101a2a);border:1px solid #26364d;border-radius:16px;padding:18px}.num{font-size:26px;font-weight:750;margin-top:8px}
.layout{display:grid;grid-template-columns:1fr 1fr;gap:14px}.fields{display:grid;grid-template-columns:1fr 1fr;gap:12px}
label{display:block;color:#9aacc2;font-size:12px;margin:10px 0 6px}input,button{width:100%;padding:12px;border-radius:10px;border:1px solid #34465e;background:#0b1626;color:white;font:inherit}
button{background:#167a50;border:0;font-weight:700;cursor:pointer;margin-top:12px}.secondary{background:#29405d}.result{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:16px 0}
.prob{background:#0b1727;border:1px solid #293d56;border-radius:12px;padding:13px;text-align:center}.prob b{display:block;font-size:25px;color:#4ade80}
.panel{background:#142238;border:1px solid #293b53;border-radius:16px;padding:18px;margin-bottom:14px}.note{font-size:12px;color:#9aacc2;margin-top:16px}
@media(max-width:720px){.cards{grid-template-columns:repeat(2,1fr)}.layout{grid-template-columns:1fr}}
</style></head><body><main><header><div><div class="tag">● FOOTBALL INTELLIGENCE / FREE-FIRST</div><h1>Prediction Centre</h1><div class="muted">Worldwide-ready · Team analytics · Player intelligence · Probability engine</div></div><div class="tag" id="health">Checking backend</div></header>
<div class="cards"><div class="card"><div class="muted">Stored matches</div><div class="num" id="matches">—</div><small>Historical + ingested</small></div><div class="card"><div class="muted">Saved predictions</div><div class="num" id="preds">—</div><small>Audit trail</small></div><div class="card"><div class="muted">Model</div><div class="num" style="font-size:17px">Poisson 0.1</div><small>Baseline forecast</small></div><div class="card"><div class="muted">Player feed</div><div class="num" style="font-size:17px">Not linked</div><small>No fabricated stats</small></div></div>
<div class="layout"><section class="panel"><h2>Match laboratory</h2><div class="fields"><div><label>HOME TEAM</label><input id="home" value="Everton"></div><div><label>AWAY TEAM</label><input id="away" value="Leeds United"></div></div><button onclick="runPrediction()">Generate prediction</button><div id="out" class="muted" style="margin-top:14px">Forecasts use stored history. Import data first for better estimates.</div></section>
<section class="panel"><h2>Data ingestion</h2><p class="muted">Fetch provider fixtures or import historical match CSV data.</p><label>Historical CSV (Date, HomeTeam, AwayTeam, FTHG, FTAG)</label><input type="file" id="csv" accept=".csv"><button class="secondary" onclick="upload()">Import CSV history</button><button onclick="fetchData()">Fetch API fixtures</button><p id="status" class="muted"></p></section></div>
<section class="panel"><h2>Model integrity</h2><div id="metrics" class="muted">Loading metrics…</div><p class="note">Player xG/xA, line-ups, injuries and event data require an additional provider feed. No accuracy is claimed until historical time-based validation has been performed. Forecasts are estimates, not betting guarantees.</p></section>
<p class="note">Free-first starter · Provider coverage and rate limits vary · Respect source terms and data licences.</p></main>
<script>
async function refresh(){try{let h=await fetch('/health');document.querySelector('#health').textContent=h.ok?'● Backend online':'Offline';let m=await fetch('/api/model/metrics').then(r=>r.json());document.querySelector('#matches').textContent=m.matches;document.querySelector('#preds').textContent=m.predictions;document.querySelector('#metrics').textContent=m.matches+' matches stored · '+m.predictions+' predictions saved · '+m.note}catch(e){document.querySelector('#health').textContent='Backend offline'}}
async function runPrediction(){let r=await fetch('/api/predict',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({home_team:document.querySelector('#home').value,away_team:document.querySelector('#away').value})});let d=await r.json();document.querySelector('#out').innerHTML='<div class="result"><div class="prob"><b>'+(d.home_win*100).toFixed(1)+'%</b><small>HOME WIN</small></div><div class="prob"><b>'+(d.draw*100).toFixed(1)+'%</b><small>DRAW</small></div><div class="prob"><b>'+(d.away_win*100).toFixed(1)+'%</b><small>AWAY WIN</small></div></div><h3>Most likely score: '+d.most_likely_score+'</h3><small>Expected goals '+d.expected_home_goals+' – '+d.expected_away_goals+' · '+d.training_matches+' historical matches · '+d.confidence+' confidence</small><p class="muted">'+d.data_note+'</p>';refresh()}
async function fetchData(){let r=await fetch('/api/ingest/football-data',{method:'POST'});let d=await r.json();document.querySelector('#status').textContent=d.message||JSON.stringify(d);refresh()}
async function upload(){let f=document.querySelector('#csv').files[0];if(!f){alert('Select a CSV first');return}let fd=new FormData();fd.append('file',f);let d=await fetch('/api/ingest/csv',{method:'POST',body:fd}).then(r=>r.json());document.querySelector('#status').textContent='Imported '+d.imported+' historical matches';refresh()}
refresh();
</script></body></html>'''
