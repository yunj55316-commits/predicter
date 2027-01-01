import os,httpx
from datetime import datetime,timezone
async def fixtures():
    token=os.getenv("FOOTBALL_DATA_TOKEN")
    if not token: return {"configured":False,"matches":[],"message":"Add FOOTBALL_DATA_TOKEN to .env"}
    base=os.getenv("FOOTBALL_DATA_BASE_URL","https://api.football-data.org/v4")
    async with httpx.AsyncClient(timeout=25) as client:
        r=await client.get(base+"/matches",headers={"X-Auth-Token":token})
        r.raise_for_status(); data=r.json()
    rows=[]
    for m in data.get("matches",[]):
        s=m.get("score",{}).get("fullTime",{})
        rows.append({"id":str(m["id"]),"date":(m.get("utcDate") or "")[:10],
        "competition":(m.get("competition") or {}).get("name",""),
        "home_team":m["homeTeam"]["name"],"away_team":m["awayTeam"]["name"],
        "home_goals":s.get("home"),"away_goals":s.get("away"),
        "status":m.get("status",""),"source":"football-data.org",
        "fetched_at":datetime.now(timezone.utc).isoformat()})
    return {"configured":True,"matches":rows,"message":f"Fetched {len(rows)} matches"}
