"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { createStage, makePitch } from "./stage";

export default function HeroStadium() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stage = createStage(ref.current!, { camera: [0, 11.5, 19], target: [0, 0, 0], fov: 42, autoRotate: 0.7 });
    if (!stage) return;
    const { scene } = stage;
    scene.add(new THREE.HemisphereLight("#bfe8ff", "#06251a", 1.6));
    const sun = new THREE.DirectionalLight("#ffffff", 1.4);
    sun.position.set(6, 14, 8);
    scene.add(sun, makePitch());

    // Goals
    const post = new THREE.MeshStandardMaterial({ color: "#fff", emissive: "#fff", emissiveIntensity: 0.4 });
    for (const x of [-10.1, 10.1]) {
      for (const z of [-0.75, 0.75]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.9), post);
        p.position.set(x, 0.45, z);
        scene.add(p);
      }
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.56), post);
      bar.rotation.x = Math.PI / 2;
      bar.position.set(x, 0.9, 0);
      scene.add(bar);
    }

    // Stand rings
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(13.4 + i * 0.9, 0.035, 8, 180),
        new THREE.MeshBasicMaterial({ color: i === 1 ? "#ff3d81" : "#22d3ee", transparent: true, opacity: 0.55 - i * 0.12 }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.scale.y = 0.72;
      ring.position.y = 0.3 + i * 0.55;
      scene.add(ring);
    }

    // Crowd lights
    const n = 1600;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const palette = ["#b6ff3c", "#22d3ee", "#ff3d81", "#ffffff"].map((c) => new THREE.Color(c));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, tier = Math.random();
      const r = 13 + tier * 3.4;
      pos.set([Math.cos(a) * r, 0.2 + tier * 2.4, Math.sin(a) * r * 0.72], i * 3);
      palette[i % 4].toArray(col, i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const crowd = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.09, vertexColors: true, transparent: true, opacity: 0.8 }));
    scene.add(crowd);

    // Floodlights
    for (const [x, z] of [[-12, -8], [12, -8], [-12, 8], [12, 8]]) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 6), new THREE.MeshStandardMaterial({ color: "#334b66" }));
      mast.position.set(x, 3, z);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 0.25), new THREE.MeshBasicMaterial({ color: "#f4fbff" }));
      lamp.position.set(x, 6.1, z);
      lamp.lookAt(0, 0, 0);
      const len = Math.hypot(x, 6, z);
      const beam = new THREE.Mesh(
        new THREE.ConeGeometry(3, len, 32, 1, true),
        new THREE.MeshBasicMaterial({ color: "#9fdcff", transparent: true, opacity: 0.045, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
      );
      beam.position.set(x / 2, 3, z / 2);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, 6, z).normalize());
      scene.add(mast, lamp, beam);
    }

    // Players passing the ball around
    const spots: [number, number][] = [[-8, 0], [-5, -4], [-2, 3], [1, -2], [4, 4], [7, -1], [3, -5], [-3, -1]];
    const players = spots.map(([x, z], i) => {
      const color = i % 2 ? "#ff3d81" : "#22d3ee";
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.45, 4, 12), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35 }));
      body.position.y = 0.48;
      const halo = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.52, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7 }));
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.02;
      g.add(body, halo);
      g.position.set(x, 0, z);
      scene.add(g);
      return g;
    });

    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), new THREE.MeshStandardMaterial({ color: "#fff", flatShading: true, emissive: "#b6ff3c", emissiveIntensity: 0.25 }));
    scene.add(ball);
    const trail = Array.from({ length: 18 }, (_, i) => {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.16 * (1 - i / 20), 8, 8), new THREE.MeshBasicMaterial({ color: "#b6ff3c", transparent: true, opacity: 0.5 * (1 - i / 18) }));
      scene.add(s);
      return s;
    });
    const path = (t: number, out: THREE.Vector3) => {
      const leg = Math.floor(t / 1.1), f = t / 1.1 - leg;
      const a = spots[leg % spots.length], b = spots[(leg + 1) % spots.length];
      out.set(a[0] + (b[0] - a[0]) * f, 0.3 + Math.sin(f * Math.PI) * 2.2, a[1] + (b[1] - a[1]) * f);
    };

    stage.run((t) => {
      path(t, ball.position);
      ball.rotation.x = t * 5;
      ball.rotation.z = t * 3;
      trail.forEach((s, i) => path(Math.max(0, t - (i + 1) * 0.025), s.position));
      players.forEach((p, i) => (p.position.y = Math.abs(Math.sin(t * 3 + i)) * 0.14));
      (crowd.material as THREE.PointsMaterial).opacity = 0.65 + Math.sin(t * 2.4) * 0.25;
    });
    return () => stage.dispose();
  }, []);

  return <div ref={ref} className="h-full w-full cursor-grab active:cursor-grabbing" aria-label="Animated 3D football stadium" role="img" />;
}
