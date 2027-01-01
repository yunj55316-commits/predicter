"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { createStage, textSprite } from "./stage";

/** Every scoreline as a tower: taller means more likely. */
export default function ScoreCity({ matrix, home, away }: { matrix: number[][]; home: string; away: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<string | null>(null);

  useEffect(() => {
    const stage = createStage(ref.current!, { camera: [8.5, 8.5, 10.5], target: [0, 0.8, 0], fov: 42, autoRotate: 0.5 });
    if (!stage) return;
    const { scene, camera, renderer } = stage;
    scene.add(new THREE.HemisphereLight("#ffffff", "#101830", 1.8));
    const sun = new THREE.DirectionalLight("#ffffff", 1.6);
    sun.position.set(5, 10, 3);
    scene.add(sun);

    const n = matrix.length, step = 1.15, off = ((n - 1) * step) / 2;
    const max = Math.max(...matrix.flat());
    const bars: THREE.Mesh[] = [];
    matrix.forEach((row, i) =>
      row.forEach((p, j) => {
        const h = 0.08 + (p / max) * 4;
        const color = i > j ? "#22d3ee" : i === j ? "#b6ff3c" : "#ff3d81";
        const geo = new THREE.BoxGeometry(0.82, h, 0.82);
        geo.translate(0, h / 2, 0);
        const bar = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.12 + (p / max) * 0.4, roughness: 0.35, metalness: 0.2 }));
        bar.position.set(i * step - off, 0, j * step - off);
        bar.userData.label = `${home} ${i} – ${j} ${away}: ${(p * 100).toFixed(1)}%`;
        bars.push(bar);
        scene.add(bar);
        if (p === max) {
          const s = textSprite(`${i}-${j}  ${(p * 100).toFixed(1)}%`, { bg: "#ffffff", color: "#06101f", scale: 0.6 });
          s.position.set(bar.position.x, h + 0.6, bar.position.z);
          scene.add(s);
        }
      }),
    );
    for (let k = 0; k < n; k++) {
      const a = textSprite(String(k), { color: "#22d3ee", scale: 0.55 });
      a.position.set(k * step - off, 0, off + 1);
      const b = textSprite(String(k), { color: "#ff3d81", scale: 0.55 });
      b.position.set(off + 1, 0, k * step - off);
      scene.add(a, b);
    }
    const hl = textSprite(`${home} goals →`, { color: "#22d3ee", scale: 0.5 });
    hl.position.set(0, 0, off + 2);
    const al = textSprite(`${away} goals →`, { color: "#ff3d81", scale: 0.5 });
    al.position.set(off + 2.9, 0, -0.8);
    const grid = new THREE.GridHelper(n * step + 1, n + 1, "#2a3f63", "#16233d");
    scene.add(hl, al, grid);

    const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(9, 9);
    const move = (e: PointerEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    };
    renderer.domElement.addEventListener("pointermove", move);
    renderer.domElement.addEventListener("pointerdown", move);

    let t0 = 0;
    stage.run((t) => {
      const grow = stage.still ? 1 : Math.min(1, t / 1.2);
      bars.forEach((b) => b.scale.setY(Math.max(0.02, 1 - (1 - grow) ** 3)));
      if (t - t0 > 0.08 || stage.still) {
        t0 = t;
        ray.setFromCamera(mouse, camera);
        const hit = ray.intersectObjects(bars)[0]?.object;
        setHover(hit ? (hit.userData.label as string) : null);
        bars.forEach((b) => b.scale.setX(b === hit ? 1.18 : 1).z = b === hit ? 1.18 : 1);
      }
    });
    return () => stage.dispose();
  }, [matrix, home, away]);

  return (
    <div className="relative">
      <div ref={ref} className="h-[360px] w-full cursor-grab sm:h-[440px]" aria-label="3D scoreline probabilities" role="img" />
      <div className="pointer-events-none absolute left-2 top-2 rounded-lg bg-black/60 px-3 py-1.5 text-sm">
        {hover ?? "Hover or tap a tower · drag to rotate"}
      </div>
    </div>
  );
}
