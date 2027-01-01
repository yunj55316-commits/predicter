"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { resultFrom, sampleMatch, seeded, type SimMatch } from "@/lib/sim";
import { Icon } from "../icons";
import { animatePlayer, createPlayer } from "./players";
import { buildStadium, confetti } from "./stadium";
import { useStage } from "./useStage";

// 4-3-3 for the side attacking towards +x
const SHAPE: [number, number][] = [
  [-48, 0], [-32, -22], [-35, -8], [-35, 8], [-32, 22], [-16, -14], [-19, 0], [-16, 14], [-2, -22], [0, 0], [-2, 22],
];
const COLORS = { H: 0x3b9dff, A: 0xfacc15 };
const CHANCES = ["shoots wide", "forces a fine save", "hits the post", "wins a corner", "breaks down the wing", "sees a shot blocked"];

type Live = { minute: number; playing: boolean; speed: number };
type Props = { home: string; away: string; matrix: number[][]; lambdas: [number, number] };

function Pitch3D({ sim, live, onMinute, onGoal }: {
  sim: SimMatch; live: React.RefObject<Live>; onMinute: (m: number) => void; onGoal: (side: "H" | "A") => void;
}) {
  const { ref, failed } = useStage(({ scene, camera }) => {
    const s = buildStadium(scene);
    const rnd = seeded(sim.goals.reduce((a, g) => a * 31 + g.minute, 11));
    const teams = (["H", "A"] as const).map((side) =>
      SHAPE.map(([x, z], i) => {
        const p = createPlayer(scene, {
          color: i === 0 ? (side === "H" ? 0x22c55e : 0xf97316) : COLORS[side],
          number: [1, 2, 5, 6, 3, 8, 4, 10, 7, 9, 11][i],
          keeper: i === 0,
          seed: (side === "H" ? 0 : 100) + i,
        });
        const dir = side === "H" ? 1 : -1;
        Object.assign(p.userData, { x: x * dir, z: z * dir, i });
        p.position.set(x * dir, 0, z * dir);
        scene.add(p);
        return p;
      }),
    );
    const party = confetti(scene);
    let owner = teams[0][9];
    let from = s.ball.position.clone();
    let passT = 1;
    let passLen = 1;
    let goalIndex = 0;
    let celebrate = 0;
    let scorer: "H" | "A" = "H";
    let reported = -1;
    let shot: THREE.Vector3 | null = null;
    let focus = 0;
    const to = new THREE.Vector3();

    const pass = (next: THREE.Group, len: number) => {
      owner = next;
      from = s.ball.position.clone();
      passT = 0;
      passLen = len;
    };

    return (t, dt) => {
      const L = live.current!;
      const step = L.playing ? dt * L.speed : 0;
      party.update(step);
      if (celebrate > 0) {
        celebrate -= step;
                if (celebrate <= 0) {
          s.ball.position.set(0, 0.75, 0);
          pass(teams[scorer === "H" ? 1 : 0][9], 0.5);
          shot = null;
        }
      } else if (L.minute < 90) {
        L.minute = Math.min(90, L.minute + step * 2.2);
        const next = sim.goals[goalIndex];
        const building = next && next.minute - L.minute < 4;
        passT += step / passLen;
        if (building) L.minute = Math.min(L.minute, next.minute);
        if (shot) {
          s.ball.position.lerpVectors(from, shot, Math.min(1, passT));
          s.ball.position.y = 0.75 + Math.sin(Math.min(1, passT) * Math.PI) * 2;
          if (passT >= 1 && next) {
            scorer = next.side;
            goalIndex++;
            celebrate = 2.8;
            party.burst(shot, COLORS[scorer]);
            onGoal(scorer);
          }
        } else if (passT >= 1) {
          if (building) {
            const dir = next.side === "H" ? 1 : -1;
            const team = teams[next.side === "H" ? 0 : 1];
            if (team.includes(owner) && s.ball.position.x * dir > 24) {
              from = s.ball.position.clone();
              shot = new THREE.Vector3(dir * 53, 1.4, (rnd() - 0.5) * 7);
              passT = 0;
              passLen = 0.55;
            } else {
              const ahead = team.slice(5).filter((p) => p.position.x * dir > s.ball.position.x * dir + 4);
              pass(ahead.length ? ahead[Math.floor(rnd() * ahead.length)] : team[9], 0.55);
            }
          } else {
            const mine = teams[0].includes(owner) ? 0 : 1;
            const side = rnd() < 0.78 ? mine : 1 - mine;
            const near = teams[side]
              .filter((p) => p !== owner)
              .sort((a, b) => a.position.distanceTo(s.ball.position) - b.position.distanceTo(s.ball.position))
              .slice(0, 5);
            pass(near[Math.floor(rnd() * near.length)], 0.5 + rnd() * 0.35);
          }
        } else {
          to.copy(owner.position).setY(0.75);
          s.ball.position.lerpVectors(from, to, Math.max(0, passT));
          s.ball.position.y = 0.75 + Math.sin(passT * Math.PI) * 1.4;
        }
        if (L.minute >= 90) L.playing = false;
      }

      // team shape slides with the ball; the ball carrier runs at goal
      if (celebrate <= 0)
        teams.forEach((team, side) => {
          const dir = side === 0 ? 1 : -1;
          team.forEach((p) => {
            const { x, z, i } = p.userData as { x: number; z: number; i: number };
            const keeper = i === 0;
            let tx = keeper ? x : x + s.ball.position.x * 0.55 + dir * 6;
            let tz = keeper ? s.ball.position.z * 0.12 : z * 0.85 + s.ball.position.z * 0.25 + Math.sin(t * 1.4 + i * 2 + side) * 2;
            if (p === owner && !keeper) {
              tx += dir * 10;
              tz *= 0.8;
            }
            const k = Math.min(1, step * (keeper ? 3 : 1.5));
            p.position.x += (THREE.MathUtils.clamp(tx, -50, 50) - p.position.x) * k;
            p.position.z += (THREE.MathUtils.clamp(tz, -31, 31) - p.position.z) * k;
            p.position.y = 0;
          });
        });
      s.ball.rotation.x += step * 10;

      focus += (s.ball.position.x - focus) * Math.min(1, dt * 2);
      // on narrow screens stay close and pan with the ball rather than shrinking the whole pitch
      const narrow = camera.aspect < 1.2;
      const far = narrow ? 0.82 : 1;
      const pan = narrow ? 0.95 : 0.55;
      camera.position.set(focus * pan, (celebrate > 0 ? 30 : 47) * far, (celebrate > 0 ? 50 : 68) * far);
      s.ball.scale.setScalar(0.75);
      teams.forEach((team, side) =>
        team.forEach((p, i) =>
          animatePlayer(p, t, step, celebrate > 0 ? (side === (scorer === "H" ? 0 : 1) ? { kind: "celebrate", u: t + i, style: i === 9 ? 1 : 0 } : { kind: "dejected" }) : { kind: "auto" }, s.ball.position),
        ),
      );
      camera.lookAt(focus * (narrow ? 0.95 : 0.7), 0, 0);

      if (Math.floor(L.minute) !== reported) onMinute((reported = Math.floor(L.minute)));
    };
  }, [sim]);

  return (
    <div ref={ref} className="absolute inset-0">
      {failed && <p className="p-6 text-center text-sm text-slate-400">3D view is not available on this device. The match still plays below.</p>}
    </div>
  );
}

function WinChart({ sim, lambdas, minute }: { sim: SimMatch; lambdas: [number, number]; minute: number }) {
  const series = useMemo(
    () =>
      Array.from({ length: 91 }, (_, m) => {
        const count = (side: "H" | "A") => sim.goals.filter((g) => g.side === side && g.minute < m).length;
        const left = (90 - m) / 90;
        return resultFrom(lambdas[0] * left, lambdas[1] * left, count("H"), count("A"));
      }),
    [sim, lambdas],
  );
  const upto = series.slice(0, minute + 1);
  const x = (m: number) => (m / 90) * 600;
  const area = (top: (p: (typeof upto)[number]) => number, bottom: (p: (typeof upto)[number]) => number) =>
    [...upto.map((p, m) => `${x(m)},${top(p) * 120}`), ...upto.map((p, m) => `${x(m)},${bottom(p) * 120}`).reverse()].join(" ");
  const now = series[minute];
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs font-bold tabular-nums">
        <span className="text-emerald-300">Home {(now.H * 100).toFixed(0)}%</span>
        <span className="text-slate-400">Draw {(now.D * 100).toFixed(0)}%</span>
        <span className="text-indigo-300">Away {(now.A * 100).toFixed(0)}%</span>
      </div>
      <svg viewBox="0 0 600 120" preserveAspectRatio="none" className="h-28 w-full overflow-hidden rounded-lg bg-white/5">
        <polygon points={area(() => 0, (p) => p.H)} fill="#3b9dff" opacity="0.8" />
        <polygon points={area((p) => p.H, (p) => p.H + p.D)} fill="#64748b" opacity="0.7" />
        <polygon points={area((p) => p.H + p.D, () => 1)} fill="#facc15" opacity="0.8" />
        {sim.goals.filter((g) => g.minute < minute).map((g, i) => (
          <line key={i} x1={x(g.minute)} x2={x(g.minute)} y1="0" y2="120" stroke="#fff" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        ))}
        <line x1={x(45)} x2={x(45)} y1="0" y2="120" stroke="#fff" opacity="0.3" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
      </svg>
      <p className="mt-1 text-[11px] text-slate-500">Win probability minute by minute, recalculated from the score and time left.</p>
    </div>
  );
}

export function MatchSim({ home, away, matrix, lambdas }: Props) {
  const [sim, setSim] = useState<SimMatch | null>(null);
  const [run, setRun] = useState(0);
  const [minute, setMinute] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [banner, setBanner] = useState<string | null>(null);
  const live = useRef<Live>({ minute: 0, playing: true, speed: 1 });
  const name = (s: "H" | "A") => (s === "H" ? home : away);

  useEffect(() => {
    live.current.playing = playing;
    live.current.speed = speed;
  }, [playing, speed]);

  useEffect(() => {
    if (!banner) return;
    const id = setTimeout(() => setBanner(null), 2600);
    return () => clearTimeout(id);
  }, [banner]);

  const kickOff = () => {
    live.current = { minute: 0, playing: true, speed };
    setMinute(0);
    setPlaying(true);
    setBanner(null);
    setRun((r) => r + 1);
    setSim(sampleMatch(matrix));
  };

  // without WebGL the clock still needs to run
  useEffect(() => {
    if (!sim) return;
    let last = live.current.minute;
    const id = setInterval(() => {
      const L = live.current;
      if (L.playing && L.minute === last && L.minute < 90 && !document.querySelector("[data-sim] canvas")) {
        L.minute = Math.min(90, L.minute + L.speed);
        setMinute(Math.floor(L.minute));
      }
      last = L.minute;
    }, 450);
    return () => clearInterval(id);
  }, [sim]);

  const feed = useMemo(() => {
    if (!sim) return [];
    const rnd = seeded(sim.goals.length * 97 + sim.goals.reduce((a, g) => a + g.minute, 5));
    const events: { minute: number; text: string; goal?: boolean }[] = [{ minute: 0, text: "Kick-off." }];
    let h = 0, a = 0;
    for (const g of sim.goals) {
      if (g.side === "H") h++;
      else a++;
      events.push({ minute: g.minute, text: `GOAL! ${g.side === "H" ? home : away} score. ${h}-${a}`, goal: true });
    }
    for (let m = 6; m < 88; m += 7 + Math.floor(rnd() * 6)) {
      const side = rnd() < lambdas[0] / (lambdas[0] + lambdas[1]) ? home : away;
      if (!sim.goals.some((g) => Math.abs(g.minute - m) < 3)) events.push({ minute: m, text: `${side} ${CHANCES[Math.floor(rnd() * CHANCES.length)]}.` });
    }
    events.push({ minute: 45, text: "Half-time." }, { minute: 90, text: `Full time. ${home} ${sim.hg}-${sim.ag} ${away}.` });
    return events.sort((x, y) => x.minute - y.minute);
  }, [sim, home, away, lambdas]);

  // goals show once the ball is actually in the net, so count from the banner-side tally
  const [tally, setTally] = useState({ H: 0, A: 0, run: 0 });
  const webglScore = tally.run === run ? tally : { H: 0, A: 0 };
  const byClock = (s: "H" | "A") => sim?.goals.filter((g) => g.side === s && g.minute < minute).length ?? 0;
  const score = { H: Math.max(webglScore.H, byClock("H")), A: Math.max(webglScore.A, byClock("A")) };
  const shownFeed = feed.filter((e) => (e.goal ? e.minute < minute || minute === 90 : e.minute <= minute)).reverse();

  if (!sim)
    return (
      <div className="relative grid min-h-64 place-content-center justify-items-center gap-3 overflow-hidden rounded-2xl bg-[url(/images/stadium.jpg)] bg-cover bg-center p-6 text-center">
        <div className="absolute inset-0 bg-[#030718]/75" />
        <p className="relative max-w-md text-sm text-slate-300">
          Watch one possible version of this match play out in 3D. Each run is drawn from the predicted score chances, so a different result comes up in the right proportion.
        </p>
        <button onClick={kickOff} className="btn-primary relative"><Icon name="play" /> Simulate the match</button>
      </div>
    );

  return (
    <div className="space-y-3">
      <div data-sim className="relative h-[300px] overflow-hidden rounded-2xl border border-white/10 bg-[#03060d] sm:h-[440px]">
        <Pitch3D
          key={run} sim={sim} live={live} onMinute={setMinute}
          onGoal={(side) => {
            setTally((t) => {
              const base = t.run === run ? t : { H: 0, A: 0, run };
              return { ...base, [side]: base[side] + 1 };
            });
            setBanner(name(side));
          }}
        />
        <div className="absolute left-1/2 top-3 flex w-[min(94%,26rem)] -translate-x-1/2 items-center gap-2 rounded-xl bg-black/70 px-3 py-2 text-sm font-bold backdrop-blur">
          <span className="flex-1 truncate text-right text-emerald-300">{home}</span>
          <span className="rounded-md bg-white px-2 text-lg font-black tabular-nums text-slate-900">{score.H} - {score.A}</span>
          <span className="flex-1 truncate text-indigo-300">{away}</span>
          <span className="w-9 text-right tabular-nums text-amber-300">{minute >= 90 ? "FT" : `${minute}'`}</span>
        </div>
        {banner && (
          <div key={`${banner}${score.H}${score.A}`} className="pointer-events-none absolute inset-0 grid place-content-center text-center">
            <p className="slam text-6xl font-black italic text-white drop-shadow-[0_0_30px_rgba(59,157,255,.9)] sm:text-8xl">GOAL!</p>
            <p className="slam text-lg font-black text-amber-300">{banner}</p>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-ghost" disabled={minute >= 90} onClick={() => setPlaying(!playing)}>
          <Icon name={playing ? "pause" : "play"} /> {playing ? "Pause" : "Play"}
        </button>
        {[1, 2, 4].map((v) => (
          <button key={v} onClick={() => setSpeed(v)} className={`chip ${speed === v ? "chip-on" : ""}`}>{v}×</button>
        ))}
        <button className="btn-primary ml-auto" onClick={kickOff}><Icon name="refresh" /> New simulation</button>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <WinChart sim={sim} lambdas={lambdas} minute={minute} />
        <ul className="h-36 space-y-1 overflow-y-auto text-sm" aria-live="polite">
          {shownFeed.map((e, i) => (
            <li key={`${e.minute}${e.text}${i}`} className={`rise flex gap-2 rounded-lg px-2 py-1 ${e.goal ? "bg-emerald-400/15 font-bold text-emerald-200" : "text-slate-400"}`}>
              <b className="w-8 tabular-nums">{e.minute}&apos;</b> {e.text}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
