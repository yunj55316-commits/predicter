import math
from collections import defaultdict
VERSION="poisson-baseline-0.1"
def poisson(k,l): return math.exp(-l)*l**k/math.factorial(k)
def predict(rows,home,away,home_adv=.18):
    done=[r for r in rows if r["home_goals"] is not None and r["away_goals"] is not None]
    if len(done)<8:
        lh,la=1.30,1.10
        note="Insufficient history; neutral prior used"
    else:
        avg_h=sum(r["home_goals"] for r in done)/len(done)
        avg_a=sum(r["away_goals"] for r in done)/len(done)
        st=defaultdict(lambda:{"hgf":0,"hga":0,"hn":0,"agf":0,"aga":0,"an":0})
        for r in done:
            h,a=r["home_team"],r["away_team"]; x,y=r["home_goals"],r["away_goals"]
            st[h]["hgf"]+=x; st[h]["hga"]+=y; st[h]["hn"]+=1
            st[a]["agf"]+=y; st[a]["aga"]+=x; st[a]["an"]+=1
        def ratios(t,side,base1,base2):
            s=st[t]; n=s[side+"n"]
            if n<2:return (1,1)
            return (s[side+"gf"]/n/max(.2,base1),s[side+"ga"]/n/max(.2,base2))
        ha,hd=ratios(home,"h",avg_h,avg_a); aa,ad=ratios(away,"a",avg_a,avg_h)
        lh=max(.15,min(4,avg_h*ha*ad*math.exp(home_adv)))
        la=max(.15,min(4,avg_a*aa*hd*math.exp(-home_adv*.15)))
        note=f"Based on {len(done)} completed stored matches"
    mat={(i,j):poisson(i,lh)*poisson(j,la) for i in range(11) for j in range(11)}
    z=sum(mat.values())
    ph=sum(v for (i,j),v in mat.items() if i>j)/z
    pd=sum(v for (i,j),v in mat.items() if i==j)/z
    pa=sum(v for (i,j),v in mat.items() if i<j)/z
    score=max(mat,key=mat.get)
    return {"home_team":home,"away_team":away,"home_win":round(ph,4),"draw":round(pd,4),
    "away_win":round(pa,4),"expected_home_goals":round(lh,2),"expected_away_goals":round(la,2),
    "most_likely_score":f"{score[0]}-{score[1]}","training_matches":len(done),
    "confidence":"low" if len(done)<30 else "baseline only","data_note":note,"model":VERSION}
