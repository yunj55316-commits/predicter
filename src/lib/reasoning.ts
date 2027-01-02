import { headToHead, teamStats, type Analysis, type Prediction } from "./data";
import { MARKET_LABEL } from "./model";

export type Thought = { icon: string; title: string; text: string };

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Plain-English walk-through built directly from the numbers behind a prediction. */
export function reasoning(a: Analysis, p: Prediction): Thought[] {
  const { home, away, league } = p.fixture;
  const h = teamStats(a, league, home);
  const w = teamStats(a, league, away);
  const fit = a.fits.get(league)!;
  const hs = fit.teams.get(home)!;
  const as = fit.teams.get(away)!;
  const rel = (v: number, defence = false) => {
    const diff = Math.round((v - 1) * 100);
    if (Math.abs(diff) < 4) return "about league average";
    if (defence) return diff < 0 ? `${-diff}% tighter than average` : `${diff}% leakier than average`;
    return diff > 0 ? `${diff}% above average` : `${-diff}% below average`;
  };
  const points = (f: string[]) => f.reduce((s, r) => s + (r === "W" ? 3 : r === "D" ? 1 : 0), 0);
  const out: Thought[] = [];

  out.push({
    icon: "form",
    title: "Recent form",
    text: `${home} have taken ${points(h.form)} points from their last ${h.form.length} (${h.form.join("") || "no data"}). ${away} have taken ${points(w.form)} from ${w.form.length} (${w.form.join("") || "no data"}).`,
  });
  out.push({
    icon: "swords",
    title: "Attack vs defence",
    text: `${home}'s attack is ${rel(hs.att)} and their defence is ${rel(hs.def, true)}. ${away}'s attack is ${rel(as.att)} and their defence is ${rel(as.def, true)}.`,
  });
  if (h.xgf != null && w.xgf != null && h.p && w.p) {
    const luck = (name: string, goals: number, xg: number) => {
      const d = goals - xg;
      if (d > 0.25) return `${name} are scoring more than their chances suggest (possible cool-off)`;
      if (d < -0.25) return `${name} are under-scoring their chances (could improve)`;
      return `${name} are scoring in line with their chances`;
    };
    out.push({
      icon: "target",
      title: "Chance quality (xG)",
      text: `${home} create ${h.xgf.toFixed(2)} xG and allow ${h.xga!.toFixed(2)} per game; ${away} ${w.xgf.toFixed(2)} and ${w.xga!.toFixed(2)}. ${luck(home, h.gf / h.p, h.xgf)}; ${luck(away, w.gf / w.p, w.xgf)}.`,
    });
  }
  const h2h = headToHead(a, home, away);
  if (h2h.length) {
    let hw = 0, aw = 0;
    for (const m of h2h) {
      if (m.hg !== m.ag) (m.hg > m.ag ? m.home : m.away) === home ? hw++ : aw++;
    }
    out.push({
      icon: "handshake",
      title: "Head to head",
      text: `League meetings on record: ${h2h.length}. ${home} wins: ${hw}. ${away} wins: ${aw}. Draws: ${h2h.length - hw - aw}.`,
    });
  }
  if (league === "E0") {
    const missing = a.players
      .filter((x) => (x.team === home || x.team === away) && x.status !== "a" && x.minutes > 450 && (x.chance ?? 0) < 75)
      .sort((x, y) => y.minutes - x.minutes)
      .slice(0, 5);
    out.push({
      icon: "medical",
      title: "Injuries & suspensions",
      text: missing.length
        ? `Doubts among regulars: ${missing.map((x) => `${x.name} (${x.team})`).join(", ")}. Shown for context — the goal model does not adjust for individual absences.`
        : "No regular starters are currently flagged for either side.",
    });
  }
  out.push({
    icon: "calc",
    title: "Goal simulation",
    text: `Expected goals ${p.score.lh.toFixed(2)} – ${p.score.la.toFixed(2)}. Across every scoreline the model gives ${home} ${pct(p.score.probs.H)}, draw ${pct(p.score.probs.D)}, ${away} ${pct(p.score.probs.A)}. Most likely single score after blending: ${p.likely}.`,
  });
  if (p.market.H !== undefined) {
    const gap = p.score.probs[p.pick] - p.market[p.pick]!;
    out.push({
      icon: "bank",
      title: "Checking the bookmakers",
      text: `The market says ${pct(p.market.H)} / ${pct(p.market.D!)} / ${pct(p.market.A!)}. ${Math.abs(gap) < 0.04 ? "My model largely agrees." : gap > 0 ? `My model is more bullish than the market on the ${MARKET_LABEL[p.pick].toLowerCase()}.` : `The market is keener than my model on the ${MARKET_LABEL[p.pick].toLowerCase()}.`} The final figure comes from an ensemble trained on earlier seasons, where the market carries about ${pct(a.weights.market)} of the signal.`,
    });
  }
  const who = p.pick === "H" ? `${home} to win` : p.pick === "A" ? `${away} to win` : "a draw";
  out.push({
    icon: "check",
    title: "Verdict",
    text: `My pick is ${who} at ${pct(p.confidence)}, so it fails about ${pct(1 - p.confidence)} of the time. ${p.best ? `Best value on the board: ${MARKET_LABEL[p.best.market]} at ${p.best.odds.toFixed(2)} (edge +${(p.best.edge * 100).toFixed(1)}%), though gaps like this have lost money in our backtest.` : "No price here beats our odds by enough to call it value."}`,
  });
  return out;
}
