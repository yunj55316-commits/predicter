"use client";

import * as THREE from "three";
import { ballTexture, glowSprite } from "./stadium";
import { useStage } from "./useStage";

/** Animated scene behind the match card: a wave of light points, sweeping beams and a spinning ball. */
export function HeroBackdrop({ home, away }: { home: string; away: string }) {
  const { ref, failed } = useStage(({ scene, camera, reduced }) => {
    camera.position.set(0, 9, 34);
    camera.lookAt(0, 2, 0);

    const cols = 90;
    const rows = 34;
    const pos = new Float32Array(cols * rows * 3);
    const col = new Float32Array(cols * rows * 3);
    const left = new THREE.Color(home);
    const right = new THREE.Color(away);
    const blue = new THREE.Color(0x60a5fa);
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const n = (i * rows + j) * 3;
        pos.set([(i - cols / 2) * 1.05, -4, (j - rows / 2) * 1.2], n);
        const c = blue.clone().lerp(i < cols / 2 ? left : right, Math.min(1, Math.abs(i - cols / 2) / (cols / 2)));
        col.set([c.r, c.g, c.b], n);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.2, vertexColors: true, transparent: true, opacity: 0.8 })));

    const ball = new THREE.Mesh(new THREE.SphereGeometry(2.4, 32, 24), new THREE.MeshBasicMaterial({ map: ballTexture(), transparent: true, opacity: 0.16 }));
    ball.position.set(0, 4, -8);
    const cage = new THREE.Mesh(new THREE.IcosahedronGeometry(4.2, 1), new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.14 }));
    cage.position.copy(ball.position);
    scene.add(ball, cage);

    const beams = [[-26, home], [26, away]].map(([x, color]) => {
      const g = glowSprite(color as string, 20);
      g.position.set(x as number, 12, -14);
      g.material.opacity = 0.45;
      scene.add(g);
      return g;
    });

    return (time) => {
      const t = reduced ? 0 : time;
      for (let i = 0; i < cols; i++)
        for (let j = 0; j < rows; j++)
          pos[(i * rows + j) * 3 + 1] = -5 + Math.sin(i * 0.22 + t * 1.4) * 0.9 + Math.cos(j * 0.35 + t) * 0.8;
      geo.attributes.position.needsUpdate = true;
      ball.rotation.y = t * 0.5;
      cage.rotation.set(t * 0.12, -t * 0.18, 0);
      beams.forEach((b, i) => b.scale.setScalar(20 + Math.sin(t * 1.6 + i * 3) * 4));
    };
  }, [home, away]);

  return failed ? null : <div ref={ref} aria-hidden className="pointer-events-none absolute inset-0" />;
}
