import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

type Opts = { camera: [number, number, number]; target?: [number, number, number]; fov?: number; autoRotate?: number };

/** Shared renderer setup: resize, orbit, pause off-screen, full cleanup. */
export function createStage(el: HTMLElement, opts: Opts) {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    el.innerHTML = '<p style="padding:2rem;text-align:center;color:#8fa3bf">3D view needs WebGL, which this browser has turned off.</p>';
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(opts.fov ?? 42, 1, 0.1, 500);
  camera.position.set(...opts.camera);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...(opts.target ?? [0, 0, 0]));
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.46;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  controls.autoRotate = !still && Boolean(opts.autoRotate);
  controls.autoRotateSpeed = opts.autoRotate ?? 0;
  renderer.domElement.style.touchAction = "pan-y";

  const resize = () => {
    const w = el.clientWidth || 1, h = el.clientHeight || 1;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    // Pull back on narrow screens so the whole scene stays in frame.
    camera.zoom = Math.min(1, camera.aspect / 1.35);
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(el);
  resize();

  let visible = true;
  const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
  io.observe(el);

  return {
    THREE,
    scene,
    camera,
    renderer,
    still,
    run(frame?: (t: number) => void) {
      const clock = new THREE.Clock();
      renderer.setAnimationLoop(() => {
        if (!visible) return;
        frame?.(still ? 0 : clock.getElapsedTime());
        controls.update();
        renderer.render(scene, camera);
      });
    },
    dispose() {
      renderer.setAnimationLoop(null);
      ro.disconnect();
      io.disconnect();
      controls.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        mats.forEach((x) => {
          (x as THREE.MeshBasicMaterial).map?.dispose();
          x.dispose();
        });
      });
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

/** Striped pitch with regulation markings, 105 x 68 scaled to 21 x 13.6. */
export function makePitch() {
  const c = document.createElement("canvas");
  c.width = 1050;
  c.height = 680;
  const g = c.getContext("2d")!;
  for (let i = 0; i < 14; i++) {
    g.fillStyle = i % 2 ? "#0b5a36" : "#0d6a3f";
    g.fillRect(i * 75, 0, 75, 680);
  }
  g.strokeStyle = "rgba(220,255,235,.85)";
  g.lineWidth = 4;
  g.strokeRect(20, 20, 1010, 640);
  g.beginPath();
  g.moveTo(525, 20);
  g.lineTo(525, 660);
  g.stroke();
  g.beginPath();
  g.arc(525, 340, 92, 0, Math.PI * 2);
  g.stroke();
  for (const [x, d] of [[20, 1], [1030, -1]]) {
    g.strokeRect(x, 138, 165 * d, 404);
    g.strokeRect(x, 248, 55 * d, 184);
    g.beginPath();
    g.arc(x + 110 * d, 340, 92, d > 0 ? -0.93 : Math.PI - 0.93, d > 0 ? 0.93 : Math.PI + 0.93);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const group = new THREE.Group();
  const top = new THREE.Mesh(new THREE.PlaneGeometry(21, 13.6), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
  top.rotation.x = -Math.PI / 2;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(21.6, 0.5, 14.2), new THREE.MeshStandardMaterial({ color: "#07131f" }));
  slab.position.y = -0.27;
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(slab.geometry), new THREE.LineBasicMaterial({ color: "#b6ff3c" }));
  edge.position.copy(slab.position);
  group.add(slab, top, edge);
  return group;
}

export function textSprite(text: string, opts: { color?: string; bg?: string; scale?: number } = {}) {
  const c = document.createElement("canvas");
  const g = c.getContext("2d")!;
  const font = "700 44px system-ui, sans-serif";
  g.font = font;
  c.width = Math.ceil(g.measureText(text).width) + 30;
  c.height = 62;
  g.font = font;
  if (opts.bg) {
    g.fillStyle = opts.bg;
    g.beginPath();
    g.roundRect(0, 0, c.width, c.height, 16);
    g.fill();
  }
  g.fillStyle = opts.color ?? "#fff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, c.width / 2, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  const h = opts.scale ?? 0.55;
  s.scale.set((h * c.width) / c.height, h, 1);
  return s;
}
