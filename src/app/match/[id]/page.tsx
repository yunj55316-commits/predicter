import Link from "next/link";
import { notFound } from "next/navigation";
import { Countdown, LocalTime } from "@/components/live";
import { MatchAnalysis } from "@/components/MatchAnalysis";
import { CutsceneButton } from "@/components/three/Cutscene";
import { Crest } from "@/components/ui";
import { getTeamBook, type TeamBook } from "@/lib/espn";
import { predictedScore } from "@/lib/insights";
import { getAnalysis } from "@/lib/data";
import { LEAGUE_MAP } from "@/lib/leagues";
import { starNames } from "@/lib/stars";

export default async function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = await getAnalysis();
  const p = a.predictions.find((x) => x.fixture.id === id);
  if (!p) {
    const done = a.matches.find((m) => m.id === id);
    if (!done) notFound();
    return (
      <div className="card p-10 text-center">
        <p className="text-sm text-slate-400">Full time · {done.date}</p>
        <h1 className="mt-2 text-3xl font-black text-white">{done.home} {done.hg}-{done.ag} {done.away}</h1>
        <Link href="/record" className="mt-4 inline-block font-bold text-emerald-300">See how we did →</Link>
      </div>
    );
  }
  const f = p.fixture;
  const league = LEAGUE_MAP[f.league];
  const book = await getTeamBook().catch((): TeamBook => ({}));
  return (
    <>
      <header className="card versus glow-border relative mb-4 overflow-hidden p-6 text-center">
        <div className="versus-beam" aria-hidden />
        <p className="text-xs text-slate-400">{league.flag} {league.name} · <LocalTime iso={f.kickoff.toISOString()} />{f.referee ? ` · Ref: ${f.referee}` : ""}</p>
        <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="slide-l grid justify-items-center gap-2"><Crest name={f.home} size={64} /><h1 className="text-lg font-black text-white sm:text-2xl">{f.home}</h1></div>
          <div>
            <p className="slam text-4xl font-black italic text-gradient">VS</p>
            <p className="mt-1 text-sm font-bold text-emerald-300"><Countdown iso={f.kickoff.toISOString()} /></p>
          </div>
          <div className="slide-r grid justify-items-center gap-2"><Crest name={f.away} size={64} /><h2 className="text-lg font-black text-white sm:text-2xl">{f.away}</h2></div>
        </div>
        <div className="relative mt-4">
          <CutsceneButton
            home={{ name: f.home, color: book[f.home]?.color ?? "#3b9dff", stars: starNames(a.players, f.home) }}
            away={{ name: f.away, color: book[f.away]?.color ?? "#facc15", stars: starNames(a.players, f.away) }}
            score={predictedScore(p)} competition={league.name} chances={p.ours}
          />
        </div>
      </header>
      <MatchAnalysis a={a} p={p} />
    </>
  );
}
