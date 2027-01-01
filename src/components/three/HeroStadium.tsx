"use client";

import * as THREE from "three";
import { buildStadium, glowSprite, player } from "./stadium";
import { useStage } from "./useStage";

/** Live stadium behind the home headline: orbiting camera, passing ball, rising data sparks. */
export function HeroStadium() {
  const { ref, failed } = useStage(({ scene, camera, el, reduced }) => {
    scene.fog = new THREE.Fog(0x030718, 110, 270);
    const s = buildStadium(scene);
    const spots = [[-30, -14], [-12, 16], [4, -20], [18, 8], [34, -8], [10, 22], [-22, 6], [28, 18]];
    const players = spots.map(([x, z], i) => {
      const p = player(i % 2 ? 0xfacc15 : 0x3b9dff);
      p.position.set(x, 0, z);
      scene.add(p);
      return p;
    });
    const trail = Array.from({ length: 14 }, (_, i) => {
      const g = glowSprite("rgba(59,157,255,.8)", 3.4 - i * 0.2);
      scene.add(g);
      return g;
    });
    const n = 260;
    const sparks = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) sparks.set([(Math.random() - 0.5) * 110, Math.random() * 30, (Math.random() - 0.5) * 70], i * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(sparks, 3));
    const cloud = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x6ee7b7, size: 0.45, transparent: true, opacity: 0.7 }));
    scene.add(cloud);

    const pointer = { x: 0, y: 0 };
    if (el.parentElement)
      el.parentElement.onpointermove = (e) => {
        const r = el.getBoundingClientRect();
        pointer.x = (e.clientX - r.left) / r.width - 0.5;
        pointer.y = (e.clientY - r.top) / r.height - 0.5;
      };
    const eased = { x: 0, y: 0 };
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const history: THREE.Vector3[] = [];

    return (time, dt) => {
      const t = reduced ? 3 : time;
      const leg = Math.floor(t / 1.3);
      const k = (t / 1.3) % 1;
      a.copy(players[(leg * 3) % players.length].position);
      b.copy(players[((leg + 1) * 3) % players.length].position);
      s.ball.position.lerpVectors(a, b, THREE.MathUtils.smoothstep(k, 0, 1));
      s.ball.position.y = 0.8 + Math.sin(k * Math.PI) * 6;
      s.ball.rotation.x += dt * 9;
      history.unshift(s.ball.position.clone());
      history.length = Math.min(history.length, trail.length * 2);
      trail.forEach((g, i) => g.position.copy(history[i * 2] ?? s.ball.position));
      players.forEach((p, i) => (p.position.z = spots[i][1] + Math.sin(t * 0.8 + i) * 2.5));

      if (!reduced) {
        for (let i = 0; i < n; i++) {
          sparks[i * 3 + 1] += dt * (1.5 + (i % 5) * 0.5);
          if (sparks[i * 3 + 1] > 30) sparks[i * 3 + 1] = 0;
        }
        geo.attributes.position.needsUpdate = true;
      }
      eased.x += (pointer.x - eased.x) * 0.04;
      eased.y += (pointer.y - eased.y) * 0.04;
      const angle = t * 0.07 + 0.7 + eased.x * 0.7;
      const dist = camera.aspect < 1 ? 135 : 92;
      camera.position.set(Math.sin(angle) * dist, 40 + eased.y * 18, Math.cos(angle) * dist);
      camera.lookAt(0, 0, 0);
    };
  });

  return <div ref={ref} aria-hidden className={`absolute inset-0 ${failed ? "bg-[url(/images/stadium.jpg)] bg-cover opacity-40" : ""}`} />;
}
