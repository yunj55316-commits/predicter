"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import * as THREE from "three";
import { Crest } from "../Crest";
import { Icon } from "../icons";
import { buildStadium, confetti, glowSprite, player } from "./stadium";
import { useStage } from "./useStage";

export type CutsceneProps = {
  home: { name: string; color: string };
  away: { name: string; color: string };
  score: { h: number; a: number };
  competition: string;
  chances: { H: number; D: number; A: number };
};

const smooth = (a: number, b: number, t: number) => THREE.MathUtils.smoothstep(t, a, b);
const WALK = 4;
const VERSUS = 6.6;
const GOAL = 2.8;

/** Alternates the predicted goals between the teams: true means a home goal. */
function goalOrder(h: number, a: number) {
  const out: boolean[] = [];
  for (let i = 0; i < Math.max(h, a); i++) {
    if (i < h) out.push(true);
    if (i < a) out.push(false);
  }
  return out.slice(0, 6);
}

type Beat = { phase: "walk" | "versus" | "play" | "goal" | "final"; h: number; a: number; scorer: boolean };

function Scene({ home, away, score, onBeat }: CutsceneProps & { onBeat: (b: Beat) => void }) {
  const { ref, failed } = useStage(({ scene, camera }) => {
    scene.background = new THREE.Color(0x020617);
    scene.fog = new THREE.Fog(0x020617, 90, 280);
    const s = buildStadium(scene);
    const colors = [new THREE.Color(home.color), new THREE.Color(away.color)];
    // keep the two sides distinguishable when the club colours are nearly identical
    const dist = Math.hypot(colors[0].r - colors[1].r, colors[0].g - colors[1].g, colors[0].b - colors[1].b);
    if (dist < 0.25) colors[1].set(0xfacc15);
    const squads = colors.map((color, side) =>
      Array.from({ length: 11 }, (_, i) => {
        const p = player(color.getHex());
        scene.add(p);
        const dir = side ? 1 : -1;
        const row = i === 0 ? 0 : i <= 4 ? 1 : i <= 8 ? 2 : 3;
        const lane = i === 0 ? 0 : i <= 4 ? (i - 2.5) * 13 : i <= 8 ? (i - 6.5) * 13 : (i - 9.5) * 14;
        const slot = new THREE.Vector3(dir * [48, 34, 20, 8][row], 0, lane);
        const tunnel = new THREE.Vector3(dir * 3, 0, 36 + i * 2.4);
        return { mesh: p, slot, tunnel };
      }),
    );
    const flares = colors.map((c, side) =>
      Array.from({ length: 8 }, (_, i) => {
        const f = glowSprite(`#${c.getHexString()}`, 11);
        f.position.set((side ? 1 : -1) * (6 + i * 6.5), 3, -38);
        scene.add(f);
        return f;
      }),
    ).flat();
    const party = confetti(scene, 900);
    const order = goalOrder(score.h, score.a);
    const playStart = VERSUS;
    const finalStart = playStart + Math.max(1, order.length) * GOAL;
    const look = new THREE.Vector3();
    const from = new THREE.Vector3();
    const to = new THREE.Vector3();
    let lastKey = "";
    let scoredIndex = -1;
    let celebrated = false;

    return (t, dt) => {
      s.ambient.intensity = 0.3 + 0.7 * smooth(0, 2.5, t);
      s.lights.forEach((l, i) => l.set(smooth(0.2 + i * 0.35, 0.5 + i * 0.35, t)));
      flares.forEach((f, i) => f.scale.setScalar(9 + Math.sin(t * 7 + i) * 3));

      const walk = smooth(0.3, WALK, t);
      squads.forEach((squad) =>
        squad.forEach(({ mesh, slot, tunnel }, i) => {
          const k = smooth(i * 0.02, 0.8 + i * 0.02, walk);
          mesh.position.lerpVectors(tunnel, slot, k);
          mesh.position.y = walk < 1 ? Math.abs(Math.sin(t * 8 + i)) * 0.35 : Math.abs(Math.sin(t * 3 + i)) * 0.12;
        }),
      );

      let phase: Beat["phase"] = "walk";
      let h = 0;
      let a = 0;
      let scorer = true;
      if (t < WALK) {
        const k = smooth(0, WALK, t);
        camera.position.set(-6 + k * 6, 4 + k * 24, 74 - k * 6);
        look.set(0, 2, 30 - k * 30);
      } else if (t < VERSUS) {
        phase = "versus";
        const angle = -0.6 + (t - WALK) * 0.35;
        camera.position.set(Math.sin(angle) * 52, 16, Math.cos(angle) * 52);
        look.set(0, 2, 0);
      } else if (t < finalStart && order.length) {
        const n = Math.min(order.length - 1, Math.floor((t - playStart) / GOAL));
        const u = (t - playStart - n * GOAL) / GOAL;
        const homeScores = order[n];
        const dir = homeScores ? 1 : -1;
        scorer = homeScores;
        const lane = n % 2 ? -14 : 12;
        from.set(dir * 2, 0.75, -lane * 0.4);
        to.set(dir * 31, 0.75, lane);
        const build = smooth(0, 0.42, u);
        const shot = smooth(0.44, 0.68, u);
        s.ball.position.lerpVectors(from, to, build);
        if (shot > 0) {
          s.ball.position.lerpVectors(to, new THREE.Vector3(dir * 53, 2.2, -lane * 0.2), shot);
          s.ball.position.y += Math.sin(shot * Math.PI) * 5;
        }
        s.ball.rotation.z -= dir * dt * 12;
        const striker = squads[homeScores ? 0 : 1][10].mesh;
        striker.position.set(s.ball.position.x - dir * 2.2, 0, THREE.MathUtils.lerp(from.z, to.z, build));
        if (shot > 0) striker.position.set(to.x - dir * 2.2, Math.sin(smooth(0.68, 1, u) * Math.PI) * 3, to.z);
        const keeper = squads[homeScores ? 1 : 0][0].mesh;
        keeper.position.z = smooth(0.52, 0.68, u) * lane * 0.25;
        keeper.rotation.x = smooth(0.52, 0.68, u) * 1.2;
        if (u > 0.68 && scoredIndex < n) {
          scoredIndex = n;
          party.burst(s.ball.position, colors[homeScores ? 0 : 1].getHex());
        }
        const done = order.slice(0, u > 0.68 ? n + 1 : n);
        h = done.filter(Boolean).length;
        a = done.length - h;
        phase = u > 0.68 ? "goal" : "play";
        camera.position.set(s.ball.position.x - dir * 17, 7 + shot * 3, s.ball.position.z + 14);
        look.copy(s.ball.position);
      } else {
        phase = "final";
        h = score.h;
        a = score.a;
        const k = t - finalStart;
        camera.position.set(Math.sin(k * 0.18) * 78, 34, Math.cos(k * 0.18) * 78);
        look.set(0, 0, 0);
        if (!celebrated) {
          celebrated = true;
          party.burst(new THREE.Vector3(0, 6, 0), colors[score.a > score.h ? 1 : 0].getHex());
        }
      }
      camera.lookAt(look);
      party.update(dt);

      const key = `${phase}${h}${a}`;
      if (key !== lastKey) {
        lastKey = key;
        onBeat({ phase, h, a, scorer });
      }
    };
  });

  useEffect(() => {
    if (failed) onBeat({ phase: "final", h: score.h, a: score.a, scorer: true });
  }, [failed, onBeat, score.h, score.a]);

  return <div ref={ref} className="absolute inset-0" />;
}

function Overlay(props: CutsceneProps & { onClose: () => void }) {
  const { home, away, competition, chances, onClose } = props;
  const [beat, setBeat] = useState<Beat>({ phase: "walk", h: 0, a: 0, scorer: true });
  const [take, setTake] = useState(0);
  const onBeat = useCallback((b: Beat) => setBeat(b), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  const showBoard = beat.phase === "play" || beat.phase === "goal";
  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-black text-white" role="dialog" aria-modal="true" aria-label="Predicted match cut scene">
      <Scene key={take} {...props} onBeat={onBeat} />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[8vh] bg-black" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[8vh] bg-black" />
      <p className="absolute left-4 top-[2.5vh] text-[11px] font-bold uppercase tracking-[0.25em] text-sky-300">Predicted match · not real footage</p>

      {beat.phase === "walk" && (
        <p className="caption pointer-events-none absolute inset-x-0 bottom-[16vh] px-4 text-center text-2xl font-black uppercase tracking-[0.3em] sm:text-4xl">
          {competition}
        </p>
      )}

      {beat.phase === "versus" && (
        <div className="pointer-events-none absolute inset-0 grid place-content-center px-4">
          <div className="flex items-center gap-4 sm:gap-12">
            <div className="slide-l text-center"><Crest name={home.name} size={130} className="mx-auto" /><p className="mt-3 text-lg font-black sm:text-3xl">{home.name}</p></div>
            <span className="slam text-4xl font-black italic text-sky-300 sm:text-7xl">VS</span>
            <div className="slide-r text-center"><Crest name={away.name} size={130} className="mx-auto" /><p className="mt-3 text-lg font-black sm:text-3xl">{away.name}</p></div>
          </div>
        </div>
      )}

      {showBoard && (
        <div className="absolute left-1/2 top-[10vh] flex -translate-x-1/2 items-center gap-3 whitespace-nowrap rounded-xl border border-white/20 bg-[#050b24]/85 px-4 py-2 backdrop-blur">
          <Crest name={home.name} size={34} />
          <span key={`${beat.h}-${beat.a}`} className="score-digit text-3xl font-black tabular-nums">{beat.h} - {beat.a}</span>
          <Crest name={away.name} size={34} />
        </div>
      )}

      {beat.phase === "goal" && (
        <div key={`${beat.h}${beat.a}`} className="pointer-events-none absolute inset-0">
          <div className="goal-flash absolute inset-0" />
          <div className="absolute inset-x-0 bottom-[14vh] text-center">
            <p className="slam text-7xl font-black italic sm:text-9xl">GOAL!</p>
            <p className="text-lg font-black uppercase tracking-widest">{beat.scorer ? home.name : away.name}</p>
          </div>
        </div>
      )}

      {beat.phase === "final" && (
        <div className="absolute inset-0 grid place-content-center px-4 text-center">
          <div className="slam rounded-2xl border border-sky-300/30 bg-[#050b24]/85 px-6 py-6 backdrop-blur-md sm:px-14">
            <p className="mx-auto inline-block rounded bg-green-500 px-4 py-1 text-xs font-black uppercase tracking-widest">Predicted result</p>
            <div className="mt-4 flex items-center justify-center gap-4 sm:gap-8">
              <Crest name={home.name} size={84} />
              <span className="text-6xl font-black tabular-nums sm:text-8xl">{beat.h} - {beat.a}</span>
              <Crest name={away.name} size={84} />
            </div>
            <p className="mt-3 text-sm text-slate-300">
              {home.name} {Math.round(chances.H * 100)}% · Draw {Math.round(chances.D * 100)}% · {away.name} {Math.round(chances.A * 100)}%
            </p>
            <div className="mt-4 flex justify-center gap-3">
              <button className="btn-ghost" onClick={() => { setBeat({ phase: "walk", h: 0, a: 0, scorer: true }); setTake((x) => x + 1); }}><Icon name="refresh" /> Replay</button>
              <button className="btn-primary" onClick={onClose}>Back to analysis</button>
            </div>
          </div>
        </div>
      )}

      <button autoFocus onClick={onClose} className="absolute right-3 top-[1.5vh] rounded-full border border-white/30 bg-black/60 px-4 py-1.5 text-xs font-bold hover:bg-white/20">
        Close ✕
      </button>
    </div>
  );
}

export function CutsceneButton({ label = "Play match cut scene", className = "btn-primary", ...props }: CutsceneProps & { label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button className={className} onClick={() => setOpen(true)}><Icon name="film" /> {label}</button>
      {open && createPortal(<Overlay {...props} onClose={close} />, document.body)}
    </>
  );
}
