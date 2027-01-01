import Link from "next/link";
import type { Prediction } from "@/lib/data";
import { LEAGUE_MAP } from "@/lib/leagues";
import { MARKET_LABEL } from "@/lib/model";
import { Icon } from "./icons";
import { Countdown, LocalTime } from "./live";
import { Crest, pct, ProbBar } from "./ui";

export type CardData = {
  id: string;
  league: string;
  kickoff: string;
  home: string;
  away: string;
  h: number;
  d: number;
  a: number;
  pick: "H" | "D" | "A";
  confidence: number;
  likely: string;
  over: number;
  btts: number;
  edge: number | null;
  valueText: string | null;
};

export function toCard(p: Prediction): CardData {
  return {
    id: p.fixture.id,
    league: p.fixture.league,
    kickoff: p.fixture.kickoff.toISOString(),
    home: p.fixture.home,
    away: p.fixture.away,
    h: p.ours.H, d: p.ours.D, a: p.ours.A,
    pick: p.pick,
    confidence: p.confidence,
    likely: p.likely,
    over: p.ours.O,
    btts: p.ours.btts,
    edge: p.best?.edge ?? null,
    valueText: p.best ? `${MARKET_LABEL[p.best.market]} @ ${p.best.odds.toFixed(2)}` : null,
  };
}

export function confidenceTag(c: number) {
  if (c >= 0.6) return { text: "Strong", cls: "bg-emerald-400/15 text-emerald-300" };
  if (c >= 0.47) return { text: "Lean", cls: "bg-amber-400/15 text-amber-300" };
  return { text: "Toss-up", cls: "bg-rose-400/15 text-rose-300" };
}

export function MatchCard({ m, delay = 0 }: { m: CardData; delay?: number }) {
  const league = LEAGUE_MAP[m.league];
  const tag = confidenceTag(m.confidence);
  const winner = m.pick === "H" ? `${m.home} win` : m.pick === "A" ? `${m.away} win` : "Draw";
  return (
    <Link href={`/match/${m.id}`} className="card lift spot rise block p-4" style={{ animationDelay: `${delay}s` }}>
      <div className="flex justify-between gap-2 text-xs text-slate-400">
        <span className="truncate">{league.flag} {league.name}</span>
        <span className="shrink-0 font-semibold text-emerald-300"><Icon name="clock" size={13} /> <Countdown iso={m.kickoff} /></span>
      </div>
      <div className="my-3 space-y-2">
        {([[m.home, "H"], [m.away, "A"]] as const).map(([team, side]) => (
          <div key={side} className="flex items-center gap-3">
            <Crest name={team} size={32} />
            <span className={`truncate ${m.pick === side ? "font-black text-white" : "text-slate-300"}`}>{team}</span>
            {m.pick === side && <span className="ml-auto inline-flex items-center gap-1 text-xs text-emerald-400"><Icon name="check" size={13} /> pick</span>}
          </div>
        ))}
      </div>
      <ProbBar h={m.h} d={m.d} a={m.a} />
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-3 text-xs">
        <span className={`truncate rounded-full px-2 py-1 font-bold ${tag.cls}`}>{tag.text}: {winner} {pct(m.confidence)}</span>
        <span className="shrink-0 text-slate-400">Score {m.likely}</span>
      </div>
      <div className="mt-2 flex justify-between text-xs text-slate-400">
        <span><LocalTime iso={m.kickoff} /></span>
        <span>O2.5 {pct(m.over)} · BTTS {pct(m.btts)}</span>
      </div>
      {m.valueText && (
        <p className="mt-2 truncate rounded-lg bg-amber-400/10 px-2 py-1 text-xs font-semibold text-amber-300">
          <Icon name="coin" size={13} /> Value: {m.valueText} (+{((m.edge ?? 0) * 100).toFixed(1)}%)
        </p>
      )}
    </Link>
  );
}
