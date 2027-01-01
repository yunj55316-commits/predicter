"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { createStage, makePitch, textSprite } from "./stage";

export type PitchTeam = {
  color: string;
  formation: string | null;
  players: { name: string; jersey: string; pos: string; place: number }[];
};

const depth = (pos: string) => {
  if (pos === "G") return 0;
  if (/^(CD|LB|RB|LCB|RCB|D|SW|LWB|RWB)/.test(pos)) return 1;
  if (/^DM/.test(pos)) return 2;
  if (/^(AM)/.test(pos)) return 4;
  if (/^(F|ST|CF|LF|RF|LW|RW)/.test(pos)) return 5;
  return 3;
};
const lateral = (pos: string) => {
  if (/(^L|-L)/.test(pos)) return pos.startsWith("L") ? -2 : -1;
  if (/(^R|-R)/.test(pos)) return pos.startsWith("R") ? 2 : 1;
  return 0;
};

/** Split the XI into formation lines, then spread each line across the pitch. */
function layout(team: PitchTeam) {
  const xi = [...team.players].sort((a, b) => depth(a.pos) - depth(b.pos) || a.place - b.place).slice(0, 11);
  let lines = (team.formation ?? "").split("-").map(Number).filter(Boolean);
  if (lines.reduce((a, b) => a + b, 0) !== xi.length - 1) lines = [4, 3, 3];
  const rows = [1, ...lines];
  let i = 0;
  return rows.flatMap((count, row) => {
    const line = xi.slice(i, (i += count)).sort((a, b) => lateral(a.pos) - lateral(b.pos));
    const x = row === 0 ? 9.6 : 8 - ((row - 1) / Math.max(1, rows.length - 2)) * 6.6;
    return line.map((p, k) => ({ ...p, x, z: ((k + 0.5) / line.length - 0.5) * 12.4 }));
  });
}

export default function LineupPitch({ home, away }: { home: PitchTeam; away: PitchTeam }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stage = createStage(ref.current!, { camera: [0, 14.5, 12.5], target: [0, 0, 0.6], fov: 44 });
    if (!stage) return;
    const { scene } = stage;
    scene.add(new THREE.HemisphereLight("#ffffff", "#0a2a1d", 2.1), makePitch());

    const pins: THREE.Group[] = [];
    [home, away].forEach((team, side) => {
      const dir = side === 0 ? -1 : 1;
      layout(team).forEach((p) => {
        const g = new THREE.Group();
        const disc = new THREE.Mesh(
          new THREE.CylinderGeometry(0.42, 0.42, 0.22, 32),
          new THREE.MeshStandardMaterial({ color: team.color, emissive: team.color, emissiveIntensity: 0.3 }),
        );
        disc.position.y = 0.25;
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.04, 8, 32), new THREE.MeshBasicMaterial({ color: "#ffffff" }));
        rim.rotation.x = Math.PI / 2;
        rim.position.y = 0.37;
        const num = textSprite(p.jersey || p.pos, { scale: 0.52, bg: "rgba(4,10,20,.75)" });
        num.position.y = 0.95;
        const last = p.name.split(" ").slice(-1)[0];
        const name = textSprite(last, { scale: 0.48, color: "#eafff3" });
        name.position.set(0, 0.05, 0.75);
        g.add(disc, rim, num, name);
        g.position.set(p.x * dir, 0, p.z * -dir);
        scene.add(g);
        pins.push(g);
      });
    });

    stage.run((t) => pins.forEach((p, i) => (p.position.y = Math.sin(t * 2 + i * 0.7) * 0.07 + 0.07)));
    return () => stage.dispose();
  }, [home, away]);

  return <div ref={ref} className="h-[420px] w-full cursor-grab sm:h-[540px]" aria-label="3D line-up pitch" role="img" />;
}
