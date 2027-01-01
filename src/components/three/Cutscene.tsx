"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as THREE from "three";
import { Crest } from "../Crest";
import { Icon } from "../icons";
import { animatePlayer, createPlayer, type Pose } from "./players";
import { buildStadium, confetti, glowSprite } from "./stadium";
import { useStage } from "./useStage";

export type CutsceneProps = {
  home: { name: string; color: string; stars?: string[] };
  away: { name: string; color: string; stars?: string[] };
  score: { h: number; a: number };
  competition: string;
  chances: { H: number; D: number; A: number };
};

type Kind = "tunnel" | "lineupH" | "lineupA" | "versus" | "goal" | "replay" | "save" | "final";
type Segment = { kind: Kind; start: number; dur: number; n: number; home: boolean };
type Beat = { kind: Kind; n: number; h: number; a: number; home: boolean; scored: boolean };

const smooth = (a: number, b: number, t: number) => THREE.MathUtils.smoothstep(t, a, b);
const lerp = THREE.MathUtils.lerp;
const FADE = 0.45;
const SHOT = 0.66; // point in a goal segment where the strike is hit
const NET = 0.76; // and where it crosses the line

/** Alternates the predicted goals between the teams: true means a home goal. */
function goalOrder(h: number, a: number) {
  const out: boolean[] = [];
  for (let i = 0; i < Math.max(h, a); i++) {
    if (i < h) out.push(true);
    if (i < a) out.push(false);
  }
  return out.slice(0, 6);
}

function timeline(score: { h: number; a: number }) {
  const segments: Segment[] = [];
  let at = 0;
  const add = (kind: Kind, dur: number, n = 0, home = true) => {
    segments.push({ kind, start: at, dur, n, home });
    at += dur;
  };
  add("tunnel", 4.2);
  add("lineupH", 3.2, 0, true);
  add("lineupA", 3.2, 0, false);
  add("versus", 3);
  const order = goalOrder(score.h, score.a);
  order.forEach((home, n) => {
    add("goal", 6.4, n, home);
    // replay the opener and the last goal; all of them would drag
    if (n === 0 || n === order.length - 1) add("replay", 3.4, n, home);
  });
  if (!order.length) {
    add("save", 5.6, 0, true);
    add("save", 5.6, 1, false);
  }
  add("final", 1e6);
  return { segments, order };
}

type Actor = { mesh: THREE.Group; side: 0 | 1; i: number; slot: THREE.Vector3; pose: Pose; face: THREE.Vector3 | undefined };

function Scene({ home, away, score, onBeat, fadeRef, skipRef }: CutsceneProps & {
  onBeat: (b: Beat) => void;
  fadeRef: React.RefObject<HTMLDivElement | null>;
  skipRef: React.RefObject<boolean>;
}) {
  const { ref, failed } = useStage(({ scene, camera }) => {
    scene.background = new THREE.Color(0x030a1f);
    scene.fog = new THREE.Fog(0x030a1f, 85, 260);
    const s = buildStadium(scene);
    scene.add(new THREE.HemisphereLight(0xdbeafe, 0x14532d, 0.9));
    const colors = [new THREE.Color(home.color), new THREE.Color(away.color)];
    // keep the two sides distinguishable when the club colours are nearly identical
    if (Math.hypot(colors[0].r - colors[1].r, colors[0].g - colors[1].g, colors[0].b - colors[1].b) < 0.25)
      colors[1].set(colors[0].r + colors[0].g > 1.2 ? 0x1e293b : 0xfacc15);

    const squads: Actor[][] = colors.map((color, side) =>
      Array.from({ length: 11 }, (_, i) => {
        const keeper = i === 0;
        const mesh = createPlayer(scene, {
          color: keeper ? (side ? 0xf97316 : 0x22c55e) : color.getHex(),
          number: [1, 2, 5, 6, 3, 7, 8, 4, 11, 10, 9][i],
          keeper,
          seed: side * 100 + i + home.name.length * 7 + away.name.length,
        });
        scene.add(mesh);
        const dir = side ? 1 : -1;
        const row = i === 0 ? 0 : i <= 4 ? 1 : i <= 7 ? 2 : 3;
        const lane = i === 0 ? 0 : i <= 4 ? (i - 2.5) * 14 : i <= 7 ? (i - 6) * 16 : (i - 9) * 15;
        const slot = new THREE.Vector3(dir * [49, 33, 19, 6][row], 0, lane);
        return { mesh, side: side as 0 | 1, i, slot, pose: { kind: "auto" } as Pose, face: undefined };
      }),
    );
    const everyone = squads.flat();
    const referee = createPlayer(scene, { color: 0x111827, number: 0, seed: 555, ring: false });
    scene.add(referee);

    // pitch-side boards and floodlight flares
    const flares = colors.flatMap((c, side) =>
      Array.from({ length: 7 }, (_, i) => {
        const f = glowSprite(`#${c.getHexString()}`, 10);
        f.position.set((side ? 1 : -1) * (6 + i * 7), 3, -38);
        scene.add(f);
        return f;
      }),
    );
    const party = confetti(scene, 380);
    const { segments, order } = timeline(score);
    const finalStart = segments[segments.length - 1].start;
    const look = new THREE.Vector3();
    const ball = new THREE.Vector3(0, 0.75, 0);
    let clock = 0;
    let lastKey = "";
    let burst = "";
    let celebrated = false;

    const put = (a: Actor, x: number, z: number, pose: Pose = { kind: "auto" }, face: THREE.Vector3 | undefined = ball) => {
      a.mesh.position.set(x, 0, z);
      a.pose = pose;
      a.face = face;
    };

    /** One attacking move as a pure function of u, so the replay can run it again slowly. */
    const move = (n: number, homeAttacks: boolean, u: number, saved: boolean) => {
      const dir = homeAttacks ? 1 : -1;
      const att = squads[homeAttacks ? 0 : 1];
      const def = squads[homeAttacks ? 1 : 0];
      const w = n % 2 ? -1 : 1; // which wing the move starts on
      const path = [
        new THREE.Vector3(dir * -4, 0.75, w * -8),
        new THREE.Vector3(dir * 16, 0.75, w * -20),
        new THREE.Vector3(dir * 31, 0.75, w * 13),
        new THREE.Vector3(dir * 39, 0.75, w * 3),
      ];
      const striker = att[10];
      const passers = [att[6], att[8], att[9]];
      const pushUp = smooth(0, 0.6, u) * 22;

      everyone.forEach((a) => {
        const own = a.side === (homeAttacks ? 0 : 1);
        const wobble = Math.sin(a.i * 3 + a.side) * 2;
        if (a.i === 0) return put(a, a.slot.x, a.slot.z);
        const x = a.slot.x + dir * pushUp * (own ? 1 : 0.85);
        put(a, THREE.MathUtils.clamp(x, -47, 47), a.slot.z * 0.9 + wobble);
      });

      // two passes then the strike
      const legs = [[0.08, 0.26], [0.32, 0.52]];
      passers.forEach((p, k) => {
        const from = path[k];
        const arrive = k === 0 ? 0.08 : legs[k - 1][1];
        const runIn = smooth(Math.max(0, arrive - 0.3), arrive, u);
        const onward = smooth(arrive + 0.1, arrive + 0.45, u) * 7;
        put(p, from.x - dir * (1.2 + (1 - runIn) * 9) + dir * onward, from.z, k < 2 && u > arrive - 0.02 && u < arrive + 0.08 ? { kind: "kick", u: (u - arrive + 0.04) / 0.12 } : { kind: "auto" });
      });
      // the third pass is a lay-off into the striker's path
      const strikeAt = path[3];
      const run = smooth(0.22, 0.62, u);
      put(striker, lerp(dir * 14, strikeAt.x - dir * 1.2, run), lerp(w * -2, strikeAt.z, run));

      ball.copy(path[0]);
      legs.forEach(([a, b], k) => {
        if (u >= a) {
          const t = smooth(a, b, u);
          ball.lerpVectors(path[k], path[k + 1], t);
          ball.y = 0.75 + Math.sin(t * Math.PI) * (k ? 3.2 : 0.4);
        }
      });
      if (u >= 0.55) ball.lerpVectors(path[2], strikeAt, smooth(0.55, 0.63, u));
      if (u > 0.57 && u < 0.76) striker.pose = { kind: "kick", u: (u - 0.57) / 0.19 };

      // marker chases the striker
      const marker = def[2];
      put(marker, striker.mesh.position.x + dir * 2.4, striker.mesh.position.z + w * 2.2);

      const corner = new THREE.Vector3(dir * (saved ? 49.5 : 53.6), saved ? 2.1 : n % 3 === 1 ? 2.7 : 1.1, w * (saved ? -3.2 : -3.4));
      const keeper = def[0];
      const diveSide = Math.sign(corner.z) * -dir; // keeper faces up the pitch
      const dive = smooth(SHOT + 0.01, NET + 0.03, u);
      put(keeper, dir * 49.5, lerp(strikeAt.z * 0.18, 0, smooth(0.5, SHOT, u)), u > SHOT + 0.01 ? { kind: "dive", u: dive * (saved ? 1 : 0.85), side: diveSide } : { kind: "auto" });

      if (u >= SHOT) {
        const t = smooth(SHOT, NET, u);
        ball.lerpVectors(strikeAt, corner, t);
        ball.y += Math.sin(t * Math.PI) * 1.4;
        if (u > NET) {
          const after = smooth(NET, NET + 0.14, u);
          if (saved) ball.set(corner.x - dir * after * 9, Math.max(0.75, corner.y * (1 - after)), corner.z - w * after * 10);
          else ball.set(corner.x, Math.max(0.75, corner.y * (1 - after)), corner.z);
        }
      }

      if (u > NET + 0.02 && !saved) {
        const party = smooth(NET + 0.02, 1, u);
        const cx = dir * lerp(strikeAt.x * dir, 45, party);
        const cz = lerp(strikeAt.z, w * 27, party);
        put(striker, cx, cz, u > 0.9 ? { kind: "celebrate", u: (u - 0.9) * 8, style: n % 2 ? 0 : 1 } : { kind: "auto" }, undefined);
        [att[9], att[8], att[6]].forEach((p, k) => {
          const join = smooth(NET + 0.05 + k * 0.02, 1, u);
          put(p, lerp(p.mesh.position.x, cx - dir * (2.6 + k), join), lerp(p.mesh.position.z, cz + (k - 1) * 2.8, join), u > 0.95 ? { kind: "celebrate", u: u * 6 + k } : { kind: "auto" });
        });
        keeper.pose = { kind: "dive", u: 1, side: diveSide };
        if (u > 0.9) marker.pose = { kind: "dejected" };
      }
      return { striker, corner, dir, w };
    };

    return (t, dt) => {
      // skipping jumps the clock to the result
      if (skipRef.current && clock < finalStart) clock = finalStart;
      clock += dt;
      const time = clock;
      let index = segments.findIndex((g) => time < g.start + g.dur);
      if (index < 0) index = segments.length - 1;
      const seg = segments[index];
      const u = (time - seg.start) / seg.dur;
      const local = time - seg.start;
      const portrait = camera.aspect < 1;
      let fov = portrait ? 62 : 42;
      let scored = false;
      let h = 0;
      let a = 0;
      const doneBefore = order.slice(0, seg.kind === "final" ? order.length : seg.n + (seg.kind === "replay" ? 1 : 0));
      h = doneBefore.filter(Boolean).length;
      a = doneBefore.length - h;

      // fade through black at every cut
      let fade = 1 - smooth(0, FADE, local);
      if (seg.kind !== "final") fade = Math.max(fade, smooth(seg.dur - FADE, seg.dur, local));
      if (fadeRef.current) fadeRef.current.style.opacity = String(fade);

      s.ambient.intensity = 0.35 + 0.55 * smooth(0, 2, time);
      s.lights.forEach((l, i) => l.set(smooth(0.2 + i * 0.3, 0.5 + i * 0.3, time)));
      flares.forEach((f, i) => f.scale.setScalar(8 + Math.sin(time * 6 + i) * 2.5));
      party.update(dt);
      referee.visible = seg.kind === "tunnel" || seg.kind === "versus";
      let animDt = dt;

      if (seg.kind === "tunnel") {
        // two files walking out side by side
        const walk = Math.min(local, 4.2) * 3.4;
        everyone.forEach((p) => put(p, p.side ? 2.3 : -2.3, 30 - walk + p.i * 3.1, { kind: "auto" }, new THREE.Vector3(p.side ? 2.3 : -2.3, 0, -90)));
        referee.position.set(0, 0, 37 - walk);
        ball.set(0, -5, 0);
        const lead = 30 - walk;
        camera.position.set(lerp(-7, 6, smooth(0, 4.2, local)), lerp(2.2, 4.6, u), lead - (portrait ? 11 : 9));
        look.set(0, 2.4, lead + 5);
      } else if (seg.kind === "lineupH" || seg.kind === "lineupA") {
        const side = seg.home ? 0 : 1;
        const front = [10, 9, 8, 6, 7];
        everyone.forEach((p) => {
          const k = front.indexOf(p.i);
          if (p.side === side && k >= 0) put(p, (k - 2) * (portrait ? 1.75 : 2.6), Math.abs(k - 2) * -0.7, p.i === 10 && local > 1.2 ? { kind: "celebrate", u: local - 1.2 } : { kind: "auto" }, camera.position);
          else put(p, p.slot.x, p.slot.z - 30, { kind: "auto" });
        });
        ball.set(0.9, 0.75, 2.6);
        const pan = smooth(0, seg.dur, local);
        fov = portrait ? 50 : 32;
        camera.position.set(lerp(-4, 4, pan) * (side ? -1 : 1), 3.1, lerp(15, 12, pan) + (portrait ? 3 : 0));
        look.set(lerp(-1, 1, pan) * (side ? -1 : 1), 2, 0);
      } else if (seg.kind === "versus") {
        everyone.forEach((p) => put(p, p.slot.x, p.slot.z));
        put(squads[0][10], -1.6, 0);
        put(squads[1][10], 5, 3);
        referee.position.set(0, 0, -3);
        ball.set(0, 0.75, 0);
        const angle = -0.7 + local * 0.28;
        camera.position.set(Math.sin(angle) * 48, 17, Math.cos(angle) * 48);
        look.set(0, 1, 0);
      } else if (seg.kind === "goal" || seg.kind === "save") {
        const saved = seg.kind === "save";
        const playU = Math.min(1, local / (seg.dur - 0.2));
        const m = move(seg.n, seg.home, playU, saved);
        scored = !saved && playU > NET;
        if (scored) {
          if (seg.home) h++;
          else a++;
        }
        if (playU > NET && burst !== `${seg.kind}${seg.n}`) {
          burst = `${seg.kind}${seg.n}`;
          if (!saved) party.burst(m.corner, colors[seg.home ? 0 : 1].getHex());
          s.crowd.scale.y = 1.06;
        }
        if (playU < 0.56) {
          // broadcast angle following the ball
          camera.position.set(ball.x - m.dir * 9, portrait ? 15 : 12, 30);
          look.set(ball.x + m.dir * 3, 1, ball.z * 0.6);
        } else if (playU < 0.86) {
          const k = smooth(0.56, 0.86, playU);
          camera.position.set(m.dir * lerp(22, 33, k), lerp(5.5, 4, k), m.w * lerp(16, 11, k));
          look.set(m.dir * 47, 1.8, 0);
        } else {
          const p = saved ? squads[seg.home ? 1 : 0][0].mesh.position : m.striker.mesh.position;
          camera.position.set(p.x - m.dir * 9, 3.4, p.z - Math.sign(p.z || 1) * (portrait ? 8 : 6));
          look.set(p.x, 1.9, p.z);
          fov = portrait ? 52 : 38;
        }
      } else if (seg.kind === "replay") {
        // slow motion from beside the goal
        const playU = lerp(0.54, 0.88, local / seg.dur);
        const m = move(seg.n, seg.home, playU, false);
        animDt = dt * 0.25;
        camera.position.set(m.dir * 57, 4.6, -m.w * lerp(13, 9, u));
        look.set(m.dir * 40, 1.6, m.w * 1.5);
        fov = portrait ? 60 : 40;
        scored = playU > NET;
      } else {
        h = score.h;
        a = score.a;
        const winner = score.h === score.a ? -1 : score.h > score.a ? 0 : 1;
        const gather = smooth(0, 2.6, local);
        everyone.forEach((p) => {
          const wins = winner === p.side;
          const angle = (p.i / 11) * Math.PI * 2;
          if (winner === -1) put(p, (p.side ? 1 : -1) * lerp(16, 2.2, gather), (p.i - 5) * 3, { kind: "auto" });
          else if (wins) put(p, lerp(p.slot.x * 0.4, Math.cos(angle) * 7, gather), lerp(p.slot.z, Math.sin(angle) * 7, gather), local > 2.4 ? { kind: "celebrate", u: local + p.i, style: p.i === 10 ? 1 : 0 } : { kind: "auto" });
          else put(p, p.slot.x * 0.75, p.slot.z, { kind: "dejected" });
        });
        ball.set(0, 0.75, winner === -1 ? 0 : 9);
        const orbit = local * 0.16 + 0.4;
        const r = portrait ? 30 : 27;
        camera.position.set(Math.sin(orbit) * r, 9, Math.cos(orbit) * r);
        look.set(0, portrait ? -3 : 1, 0);
        if (!celebrated && winner >= 0) {
          celebrated = true;
          party.burst(new THREE.Vector3(0, 10, 0), colors[winner].getHex());
        }
      }

      s.crowd.scale.y = lerp(s.crowd.scale.y, 1 + (scored ? Math.abs(Math.sin(time * 9)) * 0.04 : 0), Math.min(1, dt * 6));
      s.ball.scale.setScalar(0.66);
      s.ball.position.set(ball.x, ball.y - 0.25, ball.z);
      s.ball.rotation.x += dt * 7;
      s.ball.rotation.z += dt * 5;
      everyone.forEach((p) => animatePlayer(p.mesh, time, animDt, p.pose, p.face));
      animatePlayer(referee, time, dt);
      if (camera.fov !== fov) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      camera.lookAt(look);

      const key = `${seg.kind}${seg.n}${h}${a}${scored}`;
      if (key !== lastKey) {
        lastKey = key;
        onBeat({ kind: seg.kind, n: seg.n, h, a, home: seg.home, scored });
      }
    };
  });

  useEffect(() => {
    if (failed) onBeat({ kind: "final", n: 0, h: score.h, a: score.a, home: true, scored: false });
  }, [failed, onBeat, score.h, score.a]);

  return <div ref={ref} className="absolute inset-0" />;
}

const START: Beat = { kind: "tunnel", n: 0, h: 0, a: 0, home: true, scored: false };

function Overlay(props: CutsceneProps & { onClose: () => void }) {
  const { home, away, competition, chances, onClose } = props;
  const [beat, setBeat] = useState<Beat>(START);
  const [take, setTake] = useState(0);
  const onBeat = useCallback((b: Beat) => setBeat(b), []);
  const fadeRef = useRef<HTMLDivElement>(null);
  const skipRef = useRef(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  const team = beat.home ? home : away;
  const showBoard = beat.kind === "goal" || beat.kind === "replay" || beat.kind === "save";
  // Names come from the season's top contributors; who actually scores is not predicted.
  const star = team.stars?.length ? team.stars[(beat.kind === "goal" || beat.kind === "replay" ? beat.n : 0) % team.stars.length] : null;

  return (
    <div className="cut fixed inset-0 z-50 overflow-hidden bg-black text-white" role="dialog" aria-modal="true" aria-label="Predicted match cut scene">
      <Scene key={take} {...props} onBeat={onBeat} fadeRef={fadeRef} skipRef={skipRef} />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(0,0,0,0.65))]" />
      <div ref={fadeRef} className="pointer-events-none absolute inset-0 bg-black" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[9vh] bg-gradient-to-b from-black via-black/80 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[9vh] bg-gradient-to-t from-black via-black/80 to-transparent" />
      <p className="cut-top absolute left-4 max-w-[55vw] text-[10px] font-bold uppercase leading-tight tracking-[0.2em] text-sky-300">Predicted match · animation, not real footage</p>

      {beat.kind === "tunnel" && (
        <p className="caption pointer-events-none absolute inset-x-0 bottom-[16vh] px-4 text-center text-2xl font-black uppercase tracking-[0.25em] sm:text-4xl">
          {competition}
        </p>
      )}

      {(beat.kind === "lineupH" || beat.kind === "lineupA") && (
        <div key={beat.kind} className="lower-third pointer-events-none absolute bottom-[13vh] left-0 flex max-w-[92vw] items-center gap-3 py-2.5 pl-4 pr-10" style={{ borderColor: team.color }}>
          <Crest name={team.name} size={48} />
          <div className="min-w-0">
            <p className="truncate text-xl font-black uppercase sm:text-3xl">{team.name}</p>
            <p className="truncate text-xs text-slate-300 sm:text-sm">
              {team.stars?.length ? `Key players: ${team.stars.slice(0, 3).join(" · ")}` : `${Math.round((beat.home ? chances.H : chances.A) * 100)}% chance to win`}
            </p>
          </div>
        </div>
      )}

      {beat.kind === "versus" && (
        <div className="pointer-events-none absolute inset-0 grid place-content-center px-3">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-12">
            <div className="slide-l min-w-0 text-center"><Crest name={home.name} size={96} className="mx-auto" /><p className="mt-3 text-lg font-black leading-tight sm:text-3xl">{home.name}</p></div>
            <span className="slam text-4xl font-black italic text-sky-300 sm:text-7xl">VS</span>
            <div className="slide-r min-w-0 text-center"><Crest name={away.name} size={96} className="mx-auto" /><p className="mt-3 text-lg font-black leading-tight sm:text-3xl">{away.name}</p></div>
          </div>
        </div>
      )}

      {showBoard && (
        <div className="cut-board absolute left-1/2 flex -translate-x-1/2 items-center gap-3 whitespace-nowrap rounded-xl border border-white/20 bg-[#050b24]/85 px-4 py-2 backdrop-blur">
          <Crest name={home.name} size={30} />
          <span key={`${beat.h}-${beat.a}`} className="score-digit text-3xl font-black tabular-nums">{beat.h} - {beat.a}</span>
          <Crest name={away.name} size={30} />
        </div>
      )}

      {beat.kind === "replay" && (
        <p className="pointer-events-none absolute bottom-[14vh] left-4 flex items-center gap-2 rounded bg-red-600 px-3 py-1 text-xs font-black uppercase tracking-widest"><span className="h-2 w-2 animate-pulse rounded-full bg-white" /> Slow-mo replay</p>
      )}

      {beat.kind === "goal" && beat.scored && (
        <div key={`${beat.h}${beat.a}`} className="pointer-events-none absolute inset-0">
          <div className="goal-flash absolute inset-0" />
          <div className="absolute inset-x-0 bottom-[12vh] px-4 text-center [text-shadow:0_4px_30px_#000]">
            <p className="slam text-6xl font-black italic sm:text-9xl">GOAL!</p>
            <p className="text-lg font-black uppercase tracking-widest">{team.name}</p>
            {star && <p className="text-xs text-slate-200">{star} shown for illustration · scorers are not predicted</p>}
          </div>
        </div>
      )}

      {beat.kind === "save" && (
        <p className="caption pointer-events-none absolute inset-x-0 bottom-[14vh] px-4 text-center text-xl font-black uppercase tracking-widest">Big chance for {team.name}</p>
      )}

      {beat.kind === "final" && (
        <div className="absolute inset-x-0 bottom-0 flex justify-center px-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <div className="rise w-full max-w-lg rounded-2xl border border-sky-300/30 bg-[#050b24]/85 px-4 py-4 text-center backdrop-blur-md sm:px-8">
            <p className="mx-auto inline-block rounded bg-green-500 px-4 py-1 text-xs font-black uppercase tracking-widest">Predicted result</p>
            <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
              <div className="min-w-0"><Crest name={home.name} size={56} className="mx-auto" /><p className="mt-1 truncate text-sm font-bold">{home.name}</p></div>
              <span className="slam text-5xl font-black tabular-nums sm:text-7xl">{beat.h} - {beat.a}</span>
              <div className="min-w-0"><Crest name={away.name} size={56} className="mx-auto" /><p className="mt-1 truncate text-sm font-bold">{away.name}</p></div>
            </div>
            <p className="mt-2 text-xs text-slate-300">
              Home {Math.round(chances.H * 100)}% · Draw {Math.round(chances.D * 100)}% · Away {Math.round(chances.A * 100)}%
            </p>
            <div className="mt-3 flex justify-center gap-3">
              <button className="btn-ghost" onClick={() => { skipRef.current = false; setBeat(START); setTake((x) => x + 1); }}><Icon name="refresh" /> Replay</button>
              <button className="btn-primary" onClick={onClose}>Back to analysis</button>
            </div>
          </div>
        </div>
      )}

      <div className="cut-top absolute right-3 flex gap-2">
        {beat.kind !== "final" && (
          <button onClick={() => { skipRef.current = true; }} className="rounded-full border border-white/30 bg-black/60 px-4 py-2 text-xs font-bold hover:bg-white/20">Skip ▸▸</button>
        )}
        <button autoFocus onClick={onClose} aria-label="Close cut scene" className="rounded-full border border-white/30 bg-black/60 px-4 py-2 text-xs font-bold hover:bg-white/20">✕</button>
      </div>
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
