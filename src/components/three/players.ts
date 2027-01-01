/** Articulated footballers: jointed limbs, numbered kits, faces, and distance-driven animation. */
import * as THREE from "three";
import { seeded } from "@/lib/sim";

export type Pose =
  | { kind: "auto" }
  | { kind: "kick"; u: number }
  | { kind: "celebrate"; u: number; style?: number }
  | { kind: "dive"; u: number; side: number }
  | { kind: "dejected" };

export type PlayerOptions = { color: number; number: number; keeper?: boolean; seed?: number; ring?: boolean };

type Joint = { root: THREE.Group; low: THREE.Group };
type Rig = {
  body: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  legs: [Joint, Joint];
  arms: [Joint, Joint];
  last: THREE.Vector3;
  phase: number;
  speed: number;
  offset: number;
};

const SKIN = [0xf6d3b3, 0xe8b48e, 0xc98f65, 0xa66f48, 0x7a4c30, 0x533221];
const HAIR = [0x17110d, 0x2e1d12, 0x5a3a1e, 0x8a6232, 0xc9a25a, 0x0b0b0d];

/** A tapered chest with texture height matched to real height, so shirt numbers are not squashed. */
function torsoGeometry() {
  const geo = new THREE.LatheGeometry(
    [[0.34, 0], [0.33, 0.25], [0.39, 0.6], [0.47, 0.92], [0.45, 1.06], [0.28, 1.17], [0.14, 1.2]].map(([x, y]) => new THREE.Vector2(x, y)),
    24,
  );
  const { position, uv } = geo.attributes;
  for (let i = 0; i < uv.count; i++) uv.setY(i, position.getY(i) / 1.2);
  return geo;
}

/* Geometry is rebuilt per scene because the stage disposes everything when it closes. */
const makeGeo = () => ({
  thigh: new THREE.CapsuleGeometry(0.17, 0.46, 3, 8),
  shin: new THREE.CapsuleGeometry(0.125, 0.52, 3, 8),
  short: new THREE.CylinderGeometry(0.22, 0.2, 0.42, 10),
  boot: new THREE.BoxGeometry(0.25, 0.16, 0.5),
  upper: new THREE.CapsuleGeometry(0.12, 0.38, 3, 8),
  sleeve: new THREE.CylinderGeometry(0.165, 0.14, 0.34, 10),
  fore: new THREE.CapsuleGeometry(0.09, 0.4, 3, 8),
  hand: new THREE.SphereGeometry(0.11, 8, 6),
  glove: new THREE.SphereGeometry(0.19, 10, 8),
  torso: torsoGeometry(),
  hips: new THREE.CylinderGeometry(0.34, 0.33, 0.32, 14),
  neck: new THREE.CylinderGeometry(0.11, 0.13, 0.18, 8),
  skull: new THREE.SphereGeometry(0.3, 16, 14),
  eye: new THREE.SphereGeometry(0.036, 6, 5),
  brow: new THREE.BoxGeometry(0.1, 0.025, 0.03),
  nose: new THREE.ConeGeometry(0.045, 0.1, 6),
  ear: new THREE.SphereGeometry(0.06, 6, 5),
  hairShort: new THREE.SphereGeometry(0.315, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42),
  hairFull: new THREE.SphereGeometry(0.345, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
  beard: new THREE.SphereGeometry(0.31, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.25),
  bun: new THREE.SphereGeometry(0.13, 8, 6),
  shadow: new THREE.CircleGeometry(0.75, 20),
  ring: new THREE.RingGeometry(0.82, 0.98, 28),
});
const geos = new WeakMap<THREE.Scene, ReturnType<typeof makeGeo>>();

function jersey(color: THREE.Color, num: number) {
  const el = document.createElement("canvas");
  el.width = 256;
  el.height = 128;
  const c = el.getContext("2d")!;
  const base = `#${color.getHexString()}`;
  const light = color.r * 0.3 + color.g * 0.6 + color.b * 0.1 > 0.35;
  const ink = light ? "#0b1220" : "#ffffff";
  c.fillStyle = base;
  c.fillRect(0, 0, 256, 128);
  c.fillStyle = "rgba(255,255,255,0.14)";
  for (let x = 12; x < 256; x += 42) c.fillRect(x, 0, 12, 128);
  c.fillStyle = ink;
  c.fillRect(0, 0, 256, 7); // collar
  // mid-texture is the player's back; the front straddles the seam
  c.textAlign = "center";
  c.textBaseline = "middle";
  if (num) {
    c.font = "900 56px system-ui, sans-serif";
    c.fillText(String(num), 128, 56);
    c.font = "900 24px system-ui, sans-serif";
    c.fillText(String(num), 0, 44);
    c.fillText(String(num), 256, 44);
  }
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function createPlayer(scene: THREE.Scene, { color, number, keeper, seed = number, ring = true }: PlayerOptions) {
  let G = geos.get(scene);
  if (!G) geos.set(scene, (G = makeGeo()));
  const rnd = seeded(seed * 97 + 13);
  const pick = <T,>(list: T[]) => list[Math.floor(rnd() * list.length)];
  const mat = (c: number | THREE.Color, roughness = 0.75, glow = 0.08) =>
    new THREE.MeshStandardMaterial({ color: c, roughness, emissive: c, emissiveIntensity: glow });

  const kit = new THREE.Color(color);
  const light = kit.r * 0.3 + kit.g * 0.6 + kit.b * 0.1 > 0.35;
  const skin = mat(pick(SKIN), 0.6, 0.12);
  const hair = mat(pick(HAIR), 0.9, 0.05);
  const shirt = new THREE.MeshStandardMaterial({ map: jersey(kit, number), roughness: 0.7, emissive: kit, emissiveIntensity: 0.1 });
  const sleeve = mat(kit);
  const shorts = mat(light ? 0x0f172a : 0xf1f5f9);
  const socks = mat(kit);
  const boot = mat(pick([0x111111, 0xf8fafc, 0x22d3ee, 0xf43f5e, 0xa3e635]), 0.4, 0.15);
  const dark = mat(0x120c08, 0.5, 0);
  const lip = mat(0x7a3b3b, 0.6, 0.05);

  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  const leg = (side: number): Joint => {
    const root = new THREE.Group();
    root.position.set(side * 0.19, 1.58, 0);
    add(root, G.thigh, skin, 0, -0.38, 0);
    add(root, G.short, shorts, 0, -0.2, 0);
    const low = new THREE.Group();
    low.position.y = -0.76;
    add(low, G.shin, socks, 0, -0.37, 0);
    add(low, G.boot, boot, 0, -0.74, 0.1);
    root.add(low);
    body.add(root);
    return { root, low };
  };
  const legs: [Joint, Joint] = [leg(-1), leg(1)];
  add(body, G.hips, shorts, 0, 1.6, 0).scale.z = 0.72;

  const torso = new THREE.Group();
  torso.position.y = 1.68;
  body.add(torso);
  add(torso, G.torso, shirt).scale.z = 0.66;
  const arm = (side: number): Joint => {
    const root = new THREE.Group();
    root.position.set(side * 0.52, 0.97, 0);
    add(root, G.upper, keeper ? sleeve : skin, 0, -0.27, 0);
    add(root, G.sleeve, sleeve, 0, -0.13, 0);
    const low = new THREE.Group();
    low.position.y = -0.54;
    add(low, G.fore, keeper ? sleeve : skin, 0, -0.26, 0);
    add(low, keeper ? G.glove : G.hand, keeper ? mat(0xf8fafc) : skin, 0, -0.58, 0);
    root.add(low);
    torso.add(root);
    return { root, low };
  };
  const arms: [Joint, Joint] = [arm(-1), arm(1)];

  add(torso, G.neck, skin, 0, 1.24, 0);
  const head = new THREE.Group();
  head.position.y = 1.52;
  torso.add(head);
  add(head, G.skull, skin).scale.set(0.93, 1.1, 0.96);
  for (const s of [-1, 1]) {
    add(head, G.eye, dark, s * 0.095, 0.045, 0.27);
    add(head, G.brow, hair, s * 0.1, 0.115, 0.275);
    add(head, G.ear, skin, s * 0.28, 0.01, 0);
  }
  add(head, G.nose, skin, 0, -0.035, 0.3).rotation.x = Math.PI / 2;
  const style = Math.floor(rnd() * 4);
  if (style < 3) {
    const cap = add(head, style === 1 ? G.hairFull : G.hairShort, hair, 0, 0.035, -0.015);
    cap.scale.set(0.96, 1.1, 1);
    cap.rotation.x = -0.28;
    if (style === 2) add(head, G.bun, hair, 0, 0.27, -0.23);
  }
  if (rnd() < 0.3) add(head, G.beard, hair, 0, -0.012, 0.004).rotation.x = Math.PI * 0.76;
  add(head, G.brow, lip, 0, -0.12, 0.282).scale.set(1.1, 1.2, 1); // mouth

  const blob = add(group, G.shadow, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }), 0, 0.03, 0);
  blob.rotation.x = -Math.PI / 2;
  if (ring) {
    const r = add(group, G.ring, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false }), 0, 0.05, 0);
    r.rotation.x = -Math.PI / 2;
  }

  group.scale.setScalar(0.95 + rnd() * 0.1);
  const rig: Rig = { body, torso, head, legs, arms, last: new THREE.Vector3(NaN), phase: rnd() * 6, speed: 0, offset: rnd() * 6 };
  group.userData.rig = rig;
  return group;
}

const angleTo = (from: number, to: number, k: number) => {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + d * k;
};

/** Call once a frame after positioning the player. Turns and poses them from how far they moved. */
export function animatePlayer(group: THREE.Group, t: number, dt: number, pose: Pose = { kind: "auto" }, face?: THREE.Vector3) {
  const r = group.userData.rig as Rig;
  const p = group.position;
  let moved = Number.isNaN(r.last.x) ? 0 : Math.hypot(p.x - r.last.x, p.z - r.last.z);
  const dx = p.x - r.last.x;
  const dz = p.z - r.last.z;
  if (moved > 4) moved = 0; // a cut to a new shot, not a sprint
  const step = Math.max(dt, 1 / 120);
  r.speed += (Math.min(1, moved / step / 9) - r.speed) * Math.min(1, dt * 10);
  r.phase += moved * 1.5;
  r.last.copy(p);

  const running = moved / step > 0.6;
  if (running) group.rotation.y = angleTo(group.rotation.y, Math.atan2(dx, dz), Math.min(1, dt * 12));
  else if (face) group.rotation.y = angleTo(group.rotation.y, Math.atan2(face.x - p.x, face.z - p.z), Math.min(1, dt * 7));

  const k = r.speed;
  const s = Math.sin(r.phase);
  const breathe = Math.sin(t * 2.2 + r.offset);
  const [legL, legR] = r.legs;
  const [armL, armR] = r.arms;
  r.body.position.set(0, Math.abs(Math.cos(r.phase)) * 0.16 * k, 0);
  r.body.rotation.set(0, 0, 0);
  r.torso.rotation.set(0.3 * k + breathe * 0.012, s * 0.12 * k, 0);
  r.head.rotation.set(-0.18 * k, Math.sin(t * 0.7 + r.offset) * 0.25 * (1 - k), 0);
  legL.root.rotation.set(-s * 0.95 * k, 0, -0.03);
  legR.root.rotation.set(s * 0.95 * k, 0, 0.03);
  legL.low.rotation.x = (0.25 + Math.max(0, Math.cos(r.phase)) * 1.3) * k;
  legR.low.rotation.x = (0.25 + Math.max(0, -Math.cos(r.phase)) * 1.3) * k;
  armL.root.rotation.set(s * 0.9 * k, 0, -0.14);
  armR.root.rotation.set(-s * 0.9 * k, 0, 0.14);
  armL.low.rotation.x = armR.low.rotation.x = -0.25 - k * 1.1;

  if (pose.kind === "kick") {
    const u = THREE.MathUtils.clamp(pose.u, 0, 1);
    const back = u < 0.45 ? u / 0.45 : Math.max(0, 1 - (u - 0.45) / 0.15);
    const through = u < 0.45 ? 0 : Math.min(1, (u - 0.45) / 0.25) * (1 - Math.max(0, u - 0.8) / 0.2);
    legR.root.rotation.x = back * 1.1 - through * 1.55;
    legR.low.rotation.x = back * 1.6;
    legL.root.rotation.x = -0.15;
    legL.low.rotation.x = 0.25;
    r.torso.rotation.set(0.15 + back * 0.2 - through * 0.25, -through * 0.4, 0);
    armL.root.rotation.set(-0.4, 0, -1.1);
    armR.root.rotation.set(0.6, 0, 0.7);
  } else if (pose.kind === "celebrate") {
    const u = pose.u;
    if (pose.style === 1) {
      // knee slide with arms spread
      r.body.position.y = -0.74;
      legL.root.rotation.x = legR.root.rotation.x = 0.1;
      legL.low.rotation.x = legR.low.rotation.x = 1.6;
      r.torso.rotation.x = -0.4;
      r.head.rotation.x = -0.35;
      armL.root.rotation.set(-0.3, 0, -2.1);
      armR.root.rotation.set(-0.3, 0, 2.1);
      armL.low.rotation.x = armR.low.rotation.x = -0.2;
    } else {
      const jump = Math.abs(Math.sin(u * 7 + r.offset));
      r.body.position.y += jump * 0.55 * (1 - k);
      armL.root.rotation.set(0, 0, -2.75 + jump * 0.3);
      armR.root.rotation.set(0, 0, 2.75 - jump * 0.3);
      armL.low.rotation.x = armR.low.rotation.x = -0.35;
      r.head.rotation.x = -0.3;
    }
  } else if (pose.kind === "dive") {
    const u = THREE.MathUtils.smoothstep(pose.u, 0, 1);
    r.body.rotation.z = -pose.side * u * 1.35;
    r.body.position.set(pose.side * u * 1.4, Math.sin(u * Math.PI * 0.75) * 1.1, 0);
    armL.root.rotation.set(-0.2, 0, -2.8 * u - 0.5);
    armR.root.rotation.set(-0.2, 0, 2.8 * u + 0.5);
    armL.low.rotation.x = armR.low.rotation.x = 0;
    legL.root.rotation.z = -0.35 * u;
    legR.root.rotation.z = 0.35 * u;
  } else if (pose.kind === "dejected") {
    r.torso.rotation.x = 0.35;
    r.head.rotation.set(0.55, 0, 0);
    armL.root.rotation.set(-0.5, 0, -0.35);
    armR.root.rotation.set(-0.5, 0, 0.35);
    armL.low.rotation.x = armR.low.rotation.x = -0.5;
  }
}
