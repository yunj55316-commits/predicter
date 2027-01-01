"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import * as THREE from "three";
import { Icon } from "../icons";
import { animatePlayer, createPlayer } from "./players";
import { buildStadium, confetti } from "./stadium";
import { useStage } from "./useStage";

const KEY = "fic-intro";
const LENGTH = 11;
const smooth = (a: number, b: number, t: number) => THREE.MathUtils.smoothstep(t, a, b);

function Scene({ captions, onEnd }: { captions: string[]; onEnd: () => void }) {
  const [beat, setBeat] = useState(0);
  const { ref, failed } = useStage(({ scene, camera }) => {
    scene.background = new THREE.Color(0x02040a);
    scene.fog = new THREE.Fog(0x02040a, 90, 260);
    const s = buildStadium(scene);
    const striker = createPlayer(scene, { color: 0x3b9dff, number: 9 });
    const keeper = createPlayer(scene, { color: 0xfbbf24, number: 1, keeper: true });
    keeper.position.set(50, 0, 0.5);
    scene.add(striker, keeper);
    const party = confetti(scene, 700);
    const spot = new THREE.Vector3(26, 0.75, 6);
    const net = new THREE.Vector3(53, 2.6, -3.2);
    const look = new THREE.Vector3();
    const from = new THREE.Vector3();
    let scored = false;
    let shown = -1;
    let ended = false;

    return (t, dt) => {
      s.lights.forEach((l, i) => {
        const on = smooth(0.4 + i * 0.55, 0.5 + i * 0.55, t);
        l.set(on * (t < 0.7 + i * 0.55 && Math.sin(t * 60) < 0 ? 0.35 : 1));
      });
      s.ambient.intensity = 0.35 + 0.65 * smooth(0.3, 2.4, t);

      // run-up, strike, flight
      const run = smooth(4.4, 5.5, t);
      striker.position.set(THREE.MathUtils.lerp(18, 24.6, run), 0, THREE.MathUtils.lerp(9, 6.5, run));
      const fly = smooth(5.5, 6.9, t);
      s.ball.position.lerpVectors(spot, net, fly);
      s.ball.position.y += Math.sin(fly * Math.PI) * 4;
      s.ball.position.z += Math.sin(fly * Math.PI) * 5;
      s.ball.rotation.z -= fly > 0 && fly < 1 ? dt * 18 : 0;
      const dive = smooth(5.9, 6.8, t);
      keeper.position.z = 0.5 + dive * 2.2;
      animatePlayer(striker, t, dt, t > 5.25 && t < 6.2 ? { kind: "kick", u: (t - 5.25) / 0.95 } : t > 7 ? { kind: "celebrate", u: t } : { kind: "auto" }, spot);
      animatePlayer(keeper, t, dt, t > 5.9 ? { kind: "dive", u: dive, side: -1 } : { kind: "auto" }, spot);
      if (!scored && t > 6.85) {
        scored = true;
        party.burst(net, 0x3b9dff);
      }
      party.update(dt);

      if (t < 3) {
        const k = smooth(0, 3, t);
        camera.position.set(-48 + k * 16, 50 - k * 14, 78 - k * 16);
        look.set(0, 0, 0);
      } else if (t < 5.5) {
        const k = smooth(3, 5.2, t);
        from.set(-32, 36, 62);
        camera.position.set(9, 5.5, 17).lerpVectors(from, new THREE.Vector3(12, 5, 15), k);
        look.set(0, 0, 0).lerp(spot, k);
      } else if (t < 7.2) {
        camera.position.set(s.ball.position.x - 14, s.ball.position.y + 3.5, s.ball.position.z + 9);
        look.copy(s.ball.position);
      } else {
        const k = smooth(7.2, 11, t);
        camera.position.set(39 - k * 60, 9 + k * 40, 16 + k * 70);
        look.set(52 - k * 52, 2, -3 + k * 3);
      }
      camera.lookAt(look);

      const next = t < 3 ? 0 : t < 5.5 ? 1 : t < 7 ? 2 : t < 8.2 ? 3 : 4;
      if (next !== shown) setBeat((shown = next));
      if (t > LENGTH && !ended) {
        ended = true;
        onEnd();
      }
    };
  });

  useEffect(() => {
    if (failed) onEnd();
  }, [failed, onEnd]);

  return (
    <>
      <div ref={ref} className="absolute inset-0" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[9vh] bg-black" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[9vh] bg-black" />
      {beat === 3 && <div className="goal-flash pointer-events-none absolute inset-0" />}
      <div className="pointer-events-none absolute inset-x-0 bottom-[14vh] px-6 text-center">
        {beat < 3 && (
          <p key={beat} className="caption text-xl font-black uppercase tracking-[0.25em] text-white sm:text-3xl">
            {captions[beat]}
          </p>
        )}
        {beat === 3 && <p className="slam text-7xl font-black italic text-white sm:text-9xl">GOAL!</p>}
        {beat === 4 && (
          <div className="slam">
            <p className="text-4xl font-black tracking-tight text-white sm:text-7xl">
              Football <span className="text-gradient">Intelligence</span> Centre
            </p>
            <p className="mt-2 text-sm font-bold uppercase tracking-[0.35em] text-emerald-300">{captions[3]}</p>
          </div>
        )}
      </div>
    </>
  );
}

const subscribe = (cb: () => void) => {
  window.addEventListener(KEY, cb);
  return () => window.removeEventListener(KEY, cb);
};
const unseen = () => {
  try {
    return !sessionStorage.getItem(KEY) && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
};

/** Opening cut scene. Plays once per browser session and can be replayed. */
export function Intro({ captions }: { captions: string[] }) {
  const first = useSyncExternalStore(subscribe, unseen, () => false);
  const [replay, setReplay] = useState(0);
  const [replaying, setReplaying] = useState(false);
  const open = first || replaying;

  const close = useCallback(() => {
    try {
      sessionStorage.setItem(KEY, "1");
    } catch {}
    setReplaying(false);
    window.dispatchEvent(new Event(KEY));
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, close]);

  return (
    <>
      <button
        onClick={() => {
          setReplay((r) => r + 1);
          setReplaying(true);
        }}
        className="btn-ghost"
      >
        <Icon name="play" /> Watch the opener
      </button>
      {open && createPortal(
        <div className="pointer-events-auto fixed inset-0 z-50 bg-black" role="dialog" aria-label="Opening animation">
          <Scene key={replay} captions={captions} onEnd={close} />
          <button
            autoFocus onClick={close}
            className="absolute right-4 top-[11vh] rounded-full border border-white/30 bg-black/50 px-4 py-2 text-xs font-bold text-white hover:bg-white/20"
          >
            Skip intro ✕
          </button>
        </div>,
        document.body,
      )}
    </>
  );
}
