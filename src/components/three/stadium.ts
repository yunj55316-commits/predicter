import * as THREE from "three";
import { seeded } from "@/lib/sim";

export function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  draw(el.getContext("2d")!);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function pitchTexture() {
  return canvasTexture(1050, 680, (c) => {
    for (let i = 0; i < 14; i++) {
      c.fillStyle = i % 2 ? "#0f6b3c" : "#128047";
      c.fillRect(i * 75, 0, 75, 680);
    }
    c.strokeStyle = "rgba(255,255,255,.85)";
    c.lineWidth = 4;
    const rect = (x: number, y: number, w: number, h: number) => c.strokeRect(x, y, w, h);
    const circle = (x: number, y: number, r: number, from = 0, to = Math.PI * 2) => {
      c.beginPath();
      c.arc(x, y, r, from, to);
      c.stroke();
    };
    rect(12, 12, 1026, 656);
    c.beginPath();
    c.moveTo(525, 12);
    c.lineTo(525, 668);
    c.stroke();
    circle(525, 340, 91);
    rect(12, 138, 165, 404);
    rect(873, 138, 165, 404);
    rect(12, 248, 55, 184);
    rect(983, 248, 55, 184);
    circle(122, 340, 91, -0.92, 0.92);
    circle(928, 340, 91, Math.PI - 0.92, Math.PI + 0.92);
  });
}

export function ballTexture() {
  return canvasTexture(256, 128, (c) => {
    c.fillStyle = "#f8fafc";
    c.fillRect(0, 0, 256, 128);
    c.fillStyle = "#0f172a";
    for (let row = 0; row < 3; row++)
      for (let i = 0; i < 6; i++) {
        c.beginPath();
        c.arc(i * 43 + (row % 2) * 21 + 10, 22 + row * 42, 11, 0, Math.PI * 2);
        c.fill();
      }
  });
}

export function glowSprite(color: string, size: number) {
  const map = canvasTexture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "#fff");
    g.addColorStop(0.18, color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({ map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  s.scale.setScalar(size);
  return s;
}

function goal(side: 1 | -1) {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x666666 });
  const bar = (len: number, x: number, y: number, z: number, horizontal = false) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, len, 8), white);
    m.position.set(x, y, z);
    if (horizontal) m.rotation.x = Math.PI / 2;
    g.add(m);
  };
  bar(3.4, 0, 1.7, -4.5);
  bar(3.4, 0, 1.7, 4.5);
  bar(9, 0, 3.4, 0, true);
  const net = new THREE.Mesh(
    new THREE.BoxGeometry(3, 3.4, 9, 6, 7, 14),
    new THREE.MeshBasicMaterial({ color: 0xcbd5e1, wireframe: true, transparent: true, opacity: 0.18 }),
  );
  net.position.set(side * 1.5, 1.7, 0);
  g.add(net);
  g.position.x = side * 51.5;
  return { group: g, net };
}

function crowd() {
  const rnd = seeded(7);
  const pos: number[] = [];
  const col: number[] = [];
  const palette = [0x3b9dff, 0xfacc15, 0xe2e8f0, 0xfbbf24, 0x334155, 0x475569, 0x1e293b].map((c) => new THREE.Color(c));
  for (let i = 0; i < 5200; i++) {
    const row = Math.floor(rnd() * 12);
    const long = rnd() < 0.62;
    const side = rnd() < 0.5 ? -1 : 1;
    const along = (rnd() - 0.5) * (long ? 112 : 74);
    const out = row * 1.5;
    pos.push(long ? along : side * (60 + out), 2 + row * 1.15, long ? side * (40 + out) : along);
    const c = palette[Math.floor(rnd() * palette.length)];
    col.push(c.r, c.g, c.b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.85, vertexColors: true }));
}

export type Floodlight = { set: (v: number) => void };

export function buildStadium(scene: THREE.Scene) {
  const pitch = new THREE.Mesh(
    new THREE.PlaneGeometry(105, 68),
    new THREE.MeshStandardMaterial({ map: pitchTexture(), roughness: 0.95 }),
  );
  pitch.rotation.x = -Math.PI / 2;
  scene.add(pitch);

  const surround = new THREE.Mesh(new THREE.PlaneGeometry(260, 200), new THREE.MeshStandardMaterial({ color: 0x0a1120 }));
  surround.rotation.x = -Math.PI / 2;
  surround.position.y = -0.1;
  scene.add(surround);

  const left = goal(-1);
  const right = goal(1);
  scene.add(left.group, right.group);
  const people = crowd();
  scene.add(people);

  const ambient = new THREE.AmbientLight(0x8fa3c8, 0.55);
  scene.add(ambient);

  const lights: Floodlight[] = [];
  for (const [x, z] of [[-66, -48], [66, -48], [66, 48], [-66, 48]]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 30, 8), new THREE.MeshStandardMaterial({ color: 0x334155 }));
    pole.position.set(x, 15, z);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(6, 3, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    lamp.position.set(x, 31, z);
    lamp.lookAt(0, 0, 0);
    const glow = glowSprite("rgba(190,220,255,.8)", 26);
    glow.position.set(x * 0.99, 31, z * 0.99);
    const beam = new THREE.DirectionalLight(0xdbeafe, 0.55);
    beam.position.set(x, 40, z);
    scene.add(pole, lamp, glow, beam);
    lights.push({
      set: (v) => {
        beam.intensity = 0.55 * v;
        glow.material.opacity = v;
        (lamp.material as THREE.MeshBasicMaterial).color.setScalar(0.08 + 0.92 * v);
      },
    });
  }

  // pitch-side advertising boards
  const boardMap = canvasTexture(1024, 64, (c) => {
    c.fillStyle = "#081a4a";
    c.fillRect(0, 0, 1024, 64);
    c.font = "900 34px system-ui, sans-serif";
    c.textBaseline = "middle";
    c.fillStyle = "#7dd3fc";
    c.fillText("FOOTBALL INTELLIGENCE", 30, 34);
    c.fillStyle = "#fde047";
    c.fillText("18+ PLAY RESPONSIBLY", 590, 34);
  });
  boardMap.wrapS = THREE.RepeatWrapping;
  boardMap.repeat.x = 3;
  const boardMat = new THREE.MeshBasicMaterial({ map: boardMap });
  for (const [w, x, z, turn] of [[108, 0, -37, 0], [108, 0, 37, Math.PI], [70, -58, 0, Math.PI / 2], [70, 58, 0, -Math.PI / 2]]) {
    const board = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.6), boardMat);
    board.position.set(x, 0.8, z);
    board.rotation.y = turn;
    scene.add(board);
  }

  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.75, 24, 16), new THREE.MeshStandardMaterial({ map: ballTexture(), emissive: 0x222222 }));
  ball.position.set(0, 0.75, 0);
  scene.add(ball);

  return { ball, lights, ambient, crowd: people, nets: [left.net, right.net] as const };
}

export function player(color: number) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.62, 1.3, 4, 10),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.25 }),
  );
  body.position.y = 1.35;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), new THREE.MeshStandardMaterial({ color: 0xf1c9a5 }));
  head.position.y = 2.85;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.9, 1.2, 24),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  g.add(body, head, ring);
  return g;
}

/** A burst of confetti that can be fired repeatedly. */
export function confetti(scene: THREE.Scene, count = 500) {
  const pos = new Float32Array(count * 3);
  const vel = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.45, vertexColors: true, transparent: true, opacity: 0 }));
  points.frustumCulled = false;
  scene.add(points);
  let life = 0;
  return {
    burst(at: THREE.Vector3, color: number) {
      const a = new THREE.Color(color);
      for (let i = 0; i < count; i++) {
        pos.set([at.x, at.y, at.z], i * 3);
        vel.set([(Math.random() - 0.5) * 24, Math.random() * 26 + 4, (Math.random() - 0.5) * 24], i * 3);
        col.set(i % 3 ? [a.r, a.g, a.b] : [1, 1, 1], i * 3);
      }
      geo.attributes.color.needsUpdate = true;
      life = 2.6;
    },
    update(dt: number) {
      if (life <= 0) return;
      life -= dt;
      for (let i = 0; i < count; i++) {
        vel[i * 3 + 1] -= 22 * dt;
        for (let k = 0; k < 3; k++) pos[i * 3 + k] += vel[i * 3 + k] * dt;
        if (pos[i * 3 + 1] < 0.1) {
          pos[i * 3 + 1] = 0.1;
          vel.fill(0, i * 3, i * 3 + 3);
        }
      }
      geo.attributes.position.needsUpdate = true;
      (points.material as THREE.PointsMaterial).opacity = Math.min(1, life);
    },
  };
}
