"use client";

import { useState } from "react";
import * as THREE from "three";
import { canvasTexture } from "./stadium";
import { useStage } from "./useStage";

const N = 6;

function label(text: string, color: string, width = 2.6) {
  const map = canvasTexture(256, 64, (c) => {
    c.fillStyle = color;
    c.font = "bold 40px system-ui, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, 128, 32, 250);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }));
  s.scale.set(width, width / 4, 1);
  return s;
}

/** Exact-score probabilities as a 3D skyline. Drag to turn, hover to read a tower. */
export function ScoreCity({ matrix, home, away }: { matrix: number[][]; home: string; away: string }) {
  const [hover, setHover] = useState<string | null>(null);
  const { ref, failed } = useStage(({ scene, camera, el, reduced }) => {
    const group = new THREE.Group();
    scene.add(group, new THREE.AmbientLight(0xffffff, 0.9));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(6, 14, 9);
    scene.add(sun);
    const max = Math.max(...matrix.slice(0, N).flatMap((r) => r.slice(0, N)));
    const box = new THREE.BoxGeometry(0.82, 1, 0.82);
    box.translate(0, 0.5, 0);
    const bars: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>[] = [];
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        const color = i > j ? 0x34d399 : i === j ? 0x94a3b8 : 0x818cf8;
        const bar = new THREE.Mesh(box, new THREE.MeshStandardMaterial({ color, roughness: 0.35, emissive: color, emissiveIntensity: 0.12 }));
        bar.position.set(j - 2.5, 0, i - 2.5);
        bar.userData = { h: 0.08 + (matrix[i][j] / max) * 4.5, text: `${home} ${i}-${j} ${away}: ${(matrix[i][j] * 100).toFixed(1)}%`, delay: (i + j) * 0.09 };
        bars.push(bar);
        group.add(bar);
      }
    const floor = new THREE.GridHelper(N, N, 0x475569, 0x1e293b);
    group.add(floor);
    for (let k = 0; k < N; k++) {
      const a = label(String(k), "#a5b4fc", 2);
      a.position.set(k - 2.5, 0.15, 3.5);
      const h = label(String(k), "#6ee7b7", 2);
      h.position.set(-3.5, 0.15, k - 2.5);
      group.add(a, h);
    }
    const al = label(`${away} goals`, "#a5b4fc", 3.2);
    al.position.set(0, 0, 4.4);
    const hl = label(`${home} goals`, "#6ee7b7", 3.2);
    hl.position.set(-4.9, 0.6, 0);
    group.add(al, hl);

    const ray = new THREE.Raycaster();
    const mouse = new THREE.Vector2(9, 9);
    let drag: number | null = null;
    let spin = -0.4;
    let touched = false;
    let active: THREE.Object3D | null = null;
    el.onpointerdown = (e) => {
      drag = e.clientX;
      touched = true;
      el.setPointerCapture(e.pointerId);
    };
    el.onpointerup = el.onpointercancel = () => (drag = null);
    el.onpointerleave = () => mouse.set(9, 9);
    el.onpointermove = (e) => {
      const r = el.getBoundingClientRect();
      mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      if (drag !== null) {
        spin += (e.clientX - drag) * 0.01;
        drag = e.clientX;
      }
    };

    return (t) => {
      bars.forEach((b) => {
        const k = reduced ? 1 : THREE.MathUtils.smoothstep(t - b.userData.delay, 0, 0.9);
        b.scale.y = Math.max(0.001, b.userData.h * k);
      });
      group.rotation.y = spin + (touched || reduced ? 0 : Math.sin(t * 0.35) * 0.35);
      const d = camera.aspect < 1.2 ? 1.35 : 1;
      camera.position.set(0, 8.6 * d, 10.2 * d);
      camera.lookAt(0, 1, 0);
      ray.setFromCamera(mouse, camera);
      const hit = ray.intersectObjects(bars)[0]?.object ?? null;
      if (hit !== active) {
        if (active) (active as (typeof bars)[number]).material.emissiveIntensity = 0.12;
        if (hit) (hit as (typeof bars)[number]).material.emissiveIntensity = 0.8;
        active = hit;
        setHover(hit ? (hit.userData.text as string) : null);
      }
    };
  }, [matrix, home, away]);

  if (failed) return <p className="text-sm text-slate-400">3D is not available on this device. The grid below shows the same numbers.</p>;
  return (
    <div>
      <div ref={ref} className="h-80 cursor-grab touch-pan-y active:cursor-grabbing" role="img" aria-label="3D chart of exact score chances" />
      <p className="text-center text-xs text-slate-400">{hover ?? "Drag to rotate · hover a tower for its chance"}</p>
    </div>
  );
}
