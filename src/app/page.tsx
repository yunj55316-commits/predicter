import Link from "next/link";
import { connection } from "next/server";
import LocalTime from "@/components/LocalTime";
import MatchBoard from "@/components/MatchBoard";
import HeroStadium from "@/components/three/HeroStadium";
import { Crest, Stat, pct } from "@/components/ui";
import { motivation, requestTime } from "@/lib/analysis";
import { toBoard } from "@/lib/board";
import { getMatchesBetween } from "@/lib/data";
import { getModel, predictMany } from "@/lib/model";
import { ensureSync, syncState } from "@/lib/sync";

export const dynamic = "force-dynamic";

export default async function Home() {
  await connection();
  ensureSync();
  const now = requestTime();
  const list = await getMatchesBetween(new Date(now - 12 * 3600_000), new Date(now + 8 * 86400_000));
  const [all, { rows }] = await Promise.all([predictMany(list), getModel()]);
  const upcoming = all.filter((x) => x.match.state === "pre" && x.match.date.getTime() > now);
  const solid = upcoming.filter((x) => Math.min(...x.prediction.sample) >= 8 && x.match.date.getTime() < now + 4 * 86400_000);
  const top = [...solid].sort((a, b) => b.prediction.probs[b.prediction.pick] - a.prediction.probs[a.prediction.pick]).slice(0, 4);
  const heated = solid
    .slice(0, 250)
    .map((x) => {
      const h = motivation(rows, x.match, "home"), a = motivation(rows, x.match, "away");
      return { ...x, h, a, heat: h.score + a.score };
    })
    .sort((a, b) => b.heat - a.heat)
    .slice(0, 4);

  return (
    <div className="space-y-8">
      <section className="panel relative overflow-hidden !p-0">
        <div className="h-[380px] pt-28 sm:h-[460px] sm:pt-0">
          <HeroStadium />
        </div>
        <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-[#0a1428] via-[#0a1428]/80 to-transparent p-5 pb-10 sm:bg-none sm:p-8">
          <h1 className="display text-4xl sm:text-6xl">
            Every match. <span className="text-lime-300">Scanned.</span>
          </h1>
          <p className="mt-2 max-w-md text-sm text-slate-300">Five prediction engines, team performance, motivation and line-ups for the fixtures coming up.</p>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Results scanned" value={rows.length.toLocaleString("en-GB")} hint="finished matches in the model" />
        <Stat label="Coming up" value={upcoming.length.toLocaleString("en-GB")} hint="next 8 days" />
        <Stat label="Live now" value={all.filter((x) => x.match.state === "in").length} />
        <Stat label="Competitions" value={new Set(list.map((m) => m.competition)).size} hint="in this window" />
      </section>

      {rows.length < 500 && syncState.running && (
        <p className="panel border-lime-300/40 text-lime-100">The first scan is still loading match history. Predictions sharpen automatically as results arrive — this takes a couple of minutes.</p>
      )}

      {top.length > 0 && (
        <section>
          <h2 className="display mb-3 text-3xl">Strongest signals</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {top.map(({ match: m, prediction: p }) => (
              <Link key={m.id} href={`/match/${m.id}`} className="panel card-pop !p-4">
                <div className="text-xs text-slate-400">{m.competition}</div>
                <div className="my-3 flex items-center justify-between">
                  <Crest src={m.homeLogo} name={m.homeName} size={48} />
                  <span className="display text-4xl text-lime-300">{pct(p.probs[p.pick])}</span>
                  <Crest src={m.awayLogo} name={m.awayName} size={48} />
                </div>
                <div className="font-semibold">{p.pickLabel}</div>
                <div className="text-xs text-slate-400">
                  <LocalTime iso={m.date.toISOString()} /> · {p.confidence} confidence
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {heated.length > 0 && (
        <section>
          <h2 className="display mb-3 text-3xl">Highest-stakes clashes</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {heated.map(({ match: m, h, a }) => (
              <Link key={m.id} href={`/match/${m.id}`} className="panel card-pop !p-4">
                <div className="text-xs text-slate-400">
                  {m.competition} · <LocalTime iso={m.date.toISOString()} />
                </div>
                <div className="mt-2 grid grid-cols-2 gap-4">
                  {[
                    [m.homeName, h],
                    [m.awayName, a],
                  ].map(([name, mot], i) => {
                    const x = mot as typeof h;
                    return (
                      <div key={i}>
                        <div className="truncate font-semibold">{name as string}</div>
                        <div className={`display text-2xl ${i ? "text-pink-400" : "text-cyan-300"}`}>
                          {x.score} <span className="text-sm">{x.label}</span>
                        </div>
                        <p className="text-xs text-slate-400">{x.reasons[0]}</p>
                      </div>
                    );
                  })}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="display mb-3 text-3xl">Match centre</h2>
        <MatchBoard matches={all.map(toBoard)} />
      </section>
    </div>
  );
}
