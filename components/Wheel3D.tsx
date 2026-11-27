"use client";

import { useEffect, useRef, useState, type MutableRefObject } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { WHEEL_ORDER, colorOf, mulberry32 } from "@/lib/roulette";

export type SpinState = { from: number; target: number; start: number; dur: number };
export type SceneSignals = {
  phase: "betting" | "spinning" | "result";
  highlight: number | null;
};

/* ---------- geometry constants (world units) ---------- */
const STEP = (Math.PI * 2) / 37;
const IDLE = THREE.MathUtils.degToRad(20); // wheel idle speed, rad/s
const LAPS = 7; // ball laps against the wheel
const BALL_R = 0.085;
const R_TRACK = 3.02;
const R_POCKET = 1.9;
const NUM_IN = 2.15;
const NUM_OUT = 2.62;
const POCKET_IN = 1.65;
const Y_NUM = 0.3;
const Y_POCKET = 0.17;

// bowl profile (radius, height) from the wheel edge out to the rim
const BOWL: [number, number][] = [
  [2.6, 0.26], [2.66, 0.34], [2.9, 0.44], [3.15, 0.54], [3.28, 0.62],
  [3.3, 0.95], [3.42, 1.02], [3.8, 1.02], [3.95, 0.9], [4.02, 0.0],
];

const idx = (n: number) => WHEEL_ORDER.indexOf(n);
const polar = (r: number, a: number, y: number) => new THREE.Vector3(r * Math.sin(a), y, -r * Math.cos(a));

function trackY(r: number) {
  for (let i = 1; i < 5; i++) {
    const [r0, y0] = BOWL[i];
    const [r1, y1] = BOWL[i + 1];
    if (r <= r1) return y0 + ((r - r0) / (r1 - r0)) * (y1 - y0);
  }
  return BOWL[5][1];
}

function ballBaseY(r: number) {
  if (r >= 2.66) return trackY(r) + BALL_R;
  if (r > NUM_IN) return Y_NUM + BALL_R;
  return Y_POCKET + BALL_R;
}

/** Ring texture drawn in polar layout; RingGeometry's planar UVs map it 1:1. */
function ringTexture(kind: "numbers" | "pockets", inner: number, outer: number) {
  const S = 2048;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const cx = S / 2;
  const k = cx / outer;
  const pal =
    kind === "numbers"
      ? { red: "#c3102b", black: "#121014", green: "#0d9a4f" }
      : { red: "#6d0918", black: "#09080a", green: "#06612f" };

  WHEEL_ORDER.forEach((n, i) => {
    const a = i * STEP;
    const a0 = a - STEP / 2 - Math.PI / 2;
    const a1 = a + STEP / 2 - Math.PI / 2;
    g.beginPath();
    g.arc(cx, cx, outer * k, a0, a1);
    g.arc(cx, cx, inner * k, a1, a0, true);
    g.closePath();
    const grd = g.createRadialGradient(cx, cx, inner * k, cx, cx, outer * k);
    const base = pal[colorOf(n)];
    grd.addColorStop(0, base);
    grd.addColorStop(1, kind === "numbers" ? shade(base, 0.75) : base);
    g.fillStyle = grd;
    g.fill();
    if (kind === "numbers") {
      g.strokeStyle = "rgba(226, 196, 122, 0.9)";
      g.lineWidth = 5;
      g.stroke();
      g.save();
      g.translate(cx, cx);
      g.rotate(a);
      g.fillStyle = "#fbf6ea";
      g.font = "800 92px 'Outfit', 'Arial Black', Arial, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(String(n), 0, -((inner + outer) / 2) * k);
      g.restore();
    }
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function shade(hex: string, f: number) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * f);
  const gg = Math.round(((n >> 8) & 255) * f);
  const b = Math.round((n & 255) * f);
  return `rgb(${r},${gg},${b})`;
}

/* ---------- wooden surround ---------- */
// cabinet profile (radius, height) from the bowl's outer edge outward: rounded, varnished top lip
const SURROUND: [number, number][] = [
  [4.0, 0.0], [4.0, 0.95], [4.08, 1.06], [4.25, 1.12], [5.05, 1.12], [5.25, 1.04], [5.32, 0.85], [5.32, 0.0],
];
const SURROUND_R = 5.32;

/**
 * Procedural wood. "ring": grain runs in circles around the centre (mapped top-down onto the
 * round surround). "plank": grain runs straight across and tiles horizontally (table top).
 */
function woodTexture(kind: "ring" | "plank") {
  const S = 1024;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const rnd = mulberry32(kind === "ring" ? 7 : 19);
  const between = (a: number, b: number) => a + (b - a) * rnd();
  const mix = (t: number) => {
    // #2a1208 → #6b3a1e
    const ch = (x: number, y: number) => Math.round(x + (y - x) * t);
    return `rgb(${ch(0x2a, 0x6b)},${ch(0x12, 0x3a)},${ch(0x08, 0x1e)})`;
  };

  g.fillStyle = "#4a2412";
  g.fillRect(0, 0, S, S);

  // layered sine noise; integer frequencies keep it periodic (seamless around the ring / across the plank)
  const wobble = () => {
    const layers = [1, 2, 3, 5, 9].map((f, i) => ({ f, amp: between(0.4, 1) / (i + 1), ph: between(0, Math.PI * 2) }));
    return (t: number) => layers.reduce((v, l) => v + l.amp * Math.sin(t * l.f + l.ph), 0);
  };

  const lines = 120 + Math.floor(rnd() * 41);
  for (let i = 0; i < lines; i++) {
    const w = wobble();
    g.strokeStyle = mix(rnd());
    g.lineWidth = between(0.6, 2);
    g.globalAlpha = between(0.25, 0.6);
    g.beginPath();
    if (kind === "ring") {
      // the surround only uses the outer band of the disc (r 4.0–5.32 of 5.32), so concentrate grain there
      const r0 = (S / 2) * between(0.6, 1.02);
      const amp = between(1.5, 6);
      for (let k = 0; k <= 360; k++) {
        const a = (k / 360) * Math.PI * 2;
        const r = r0 + amp * w(a);
        const x = S / 2 + r * Math.cos(a);
        const y = S / 2 + r * Math.sin(a);
        k ? g.lineTo(x, y) : g.moveTo(x, y);
      }
    } else {
      const y0 = between(0, S);
      const amp = between(2, 9);
      for (const off of [-S, 0, S]) {
        // copies above/below keep lines that cross the edge continuous when tiled vertically
        if (Math.abs(y0 + off - S / 2) > S / 2 + 20) continue;
        for (let k = 0; k <= 256; k++) {
          const x = (k / 256) * S;
          const y = y0 + off + amp * w((x / S) * Math.PI * 2);
          k ? g.lineTo(x, y) : g.moveTo(x, y);
        }
      }
    }
    g.stroke();
  }

  // a few darker knots and streaks at low opacity
  g.globalAlpha = 1;
  for (let i = 0; i < 6; i++) {
    const x = between(0, S);
    const y = kind === "ring" ? S / 2 + between(-1, 1) * S * 0.45 : between(0, S);
    const rx = between(10, 26);
    const grd = g.createRadialGradient(x, y, 0, x, y, rx * 2.2);
    grd.addColorStop(0, "rgba(26, 10, 4, 0.32)");
    grd.addColorStop(0.5, "rgba(42, 18, 8, 0.14)");
    grd.addColorStop(1, "rgba(42, 18, 8, 0)");
    g.fillStyle = grd;
    g.beginPath();
    g.ellipse(x, y, rx * 2.2, rx * 1.1, kind === "plank" ? 0 : between(0, Math.PI), 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 10; i++) {
    g.strokeStyle = "#1e0c04";
    g.globalAlpha = between(0.06, 0.14);
    g.lineWidth = between(6, 18);
    g.beginPath();
    if (kind === "ring") {
      g.arc(S / 2, S / 2, (S / 2) * between(0.62, 1), between(0, Math.PI * 2), between(0, Math.PI * 2) + between(0.4, 1.4));
    } else {
      const y = between(0, S);
      g.moveTo(0, y);
      g.bezierCurveTo(S * 0.33, y + between(-12, 12), S * 0.66, y + between(-12, 12), S, y);
    }
    g.stroke();
  }
  g.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  if (kind === "plank") {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
  }
  return tex;
}

export default function Wheel3D({
  spinRef,
  signalsRef,
}: {
  spinRef: MutableRefObject<SpinState>;
  signalsRef: MutableRefObject<SceneSignals>;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const bg = new THREE.Color("#0d0806");
    // Let the stage's background (including fullscreen ambient gradients) show
    // through the canvas. Keep the existing fog on the wheel materials.
    scene.background = null;
    scene.fog = new THREE.Fog(bg, 14, 30);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.3;

    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);

    /* lights */
    scene.add(new THREE.HemisphereLight("#f2efe8", "#050505", 0.25));
    const spot = new THREE.SpotLight("#fff1dc", 38, 40, 0.5, 0.65, 1.2);
    spot.position.set(0.6, 11, 3.2);
    spot.castShadow = true;
    spot.shadow.mapSize.set(2048, 2048);
    spot.shadow.bias = -0.0004;
    spot.shadow.radius = 4;
    scene.add(spot, spot.target);
    // warm-white fill lights so the wood isn't tinted
    const greenL = new THREE.PointLight("#ffd9a8", 1.2, 12, 1.6);
    greenL.position.set(-6, 2.2, 1.5);
    const greenR = new THREE.PointLight("#ffd9a8", 1.2, 12, 1.6);
    greenR.position.set(6, 2.2, -2);
    scene.add(greenL, greenR);

    /* materials */
    const chrome = new THREE.MeshStandardMaterial({ color: "#e9e6e1", metalness: 1, roughness: 0.14 });
    const gold = new THREE.MeshStandardMaterial({ color: "#d6b36a", metalness: 1, roughness: 0.28 });
    const lacquer = new THREE.MeshPhysicalMaterial({
      color: "#0e0f0e", roughness: 0.32, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.12, side: THREE.DoubleSide,
    });
    const darkMetal = new THREE.MeshStandardMaterial({ color: "#1a1a1c", metalness: 0.75, roughness: 0.32 });

    /* Transparent ground retains the wheel's cast shadow without painting
       a rectangular tabletop across the entire WebGL viewport. */
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 60),
      new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.25, fog: false })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    floor.receiveShadow = true;
    scene.add(floor);

    /* wooden surround the wheel sits in */
    const surroundGeo = new THREE.LatheGeometry(SURROUND.map(([r, y]) => new THREE.Vector2(r, y)), 200);
    {
      // top-down UVs so the circular grain of the "ring" texture follows the round frame
      const pos = surroundGeo.attributes.position;
      const uv = surroundGeo.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(i, pos.getX(i) / (2 * SURROUND_R) + 0.5, 0.5 - pos.getZ(i) / (2 * SURROUND_R));
      }
      uv.needsUpdate = true;
    }
    const surround = new THREE.Mesh(
      surroundGeo,
      new THREE.MeshPhysicalMaterial({
        map: woodTexture("ring"), roughness: 0.42, clearcoat: 0.65, clearcoatRoughness: 0.18, metalness: 0,
        side: THREE.DoubleSide,
      })
    );
    surround.castShadow = true;
    surround.receiveShadow = true;
    scene.add(surround);

    const inlay = new THREE.Mesh(new THREE.TorusGeometry(4.65, 0.018, 8, 260), gold);
    inlay.rotation.x = Math.PI / 2;
    inlay.position.y = 1.125;
    scene.add(inlay);

    const groove = new THREE.Mesh(
      new THREE.TorusGeometry(4.12, 0.012, 8, 240),
      new THREE.MeshStandardMaterial({ color: "#1a0c05", roughness: 0.8 })
    );
    groove.rotation.x = Math.PI / 2;
    groove.position.y = 1.11;
    scene.add(groove);

    /* static bowl */
    const bowl = new THREE.Mesh(
      new THREE.LatheGeometry(BOWL.map(([r, y]) => new THREE.Vector2(r, y)), 160),
      lacquer
    );
    bowl.receiveShadow = true;
    bowl.castShadow = true;
    scene.add(bowl);

    const goldLip = new THREE.Mesh(new THREE.TorusGeometry(3.36, 0.025, 12, 220), gold);
    goldLip.rotation.x = Math.PI / 2;
    goldLip.position.y = 1.0;
    scene.add(goldLip);

    // plain metal rim, no emissive neon
    const rimMat = new THREE.MeshStandardMaterial({ color: "#8a7a55", metalness: 1, roughness: 0.35 });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(3.88, 0.04, 16, 240), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 1.0;
    scene.add(rim);

    for (let i = 0; i < 8; i++) {
      const a = i * (Math.PI / 4) + Math.PI / 8;
      const r = 2.95;
      const d = new THREE.Mesh(new THREE.BoxGeometry(i % 2 ? 0.09 : 0.2, 0.05, i % 2 ? 0.26 : 0.09), chrome);
      d.position.copy(polar(r, a, trackY(r) + 0.03));
      d.rotation.y = -a;
      d.rotation.x = 0.35 * (i % 2 ? 1 : 0);
      d.castShadow = true;
      scene.add(d);
    }

    /* rotating wheel head */
    const head = new THREE.Group();
    scene.add(head);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(NUM_OUT, NUM_OUT, 0.24, 120), darkMetal);
    base.position.y = 0.08;
    head.add(base);

    const numRing = new THREE.Mesh(
      new THREE.RingGeometry(NUM_IN, NUM_OUT, 180, 1),
      new THREE.MeshStandardMaterial({ map: ringTexture("numbers", NUM_IN, NUM_OUT), roughness: 0.62, metalness: 0 })
    );
    numRing.rotation.x = -Math.PI / 2;
    numRing.position.y = Y_NUM;
    numRing.receiveShadow = true;
    head.add(numRing);

    const pocketRing = new THREE.Mesh(
      new THREE.RingGeometry(POCKET_IN, NUM_IN, 180, 1),
      new THREE.MeshStandardMaterial({ map: ringTexture("pockets", POCKET_IN, NUM_IN), roughness: 0.55 })
    );
    pocketRing.rotation.x = -Math.PI / 2;
    pocketRing.position.y = Y_POCKET;
    pocketRing.receiveShadow = true;
    head.add(pocketRing);

    const outerWall = new THREE.Mesh(new THREE.CylinderGeometry(NUM_IN, NUM_IN, Y_NUM - Y_POCKET, 160, 1, true), gold);
    outerWall.position.y = (Y_NUM + Y_POCKET) / 2;
    head.add(outerWall);

    const fretGeo = new THREE.BoxGeometry(0.022, 0.11, NUM_IN - POCKET_IN);
    WHEEL_ORDER.forEach((_, i) => {
      const a = i * STEP - STEP / 2;
      const f = new THREE.Mesh(fretGeo, gold);
      f.position.copy(polar((NUM_IN + POCKET_IN) / 2, a, Y_POCKET + 0.055));
      f.rotation.y = -a;
      f.castShadow = true;
      head.add(f);
    });

    [NUM_IN, NUM_OUT].forEach((r) => {
      const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.016, 8, 220), gold);
      t.rotation.x = Math.PI / 2;
      t.position.y = Y_NUM + 0.004;
      head.add(t);
    });

    const cone = new THREE.Mesh(
      new THREE.LatheGeometry(
        [[0.0, 0.98], [0.3, 0.95], [0.7, 0.8], [1.2, 0.52], [1.6, 0.34], [POCKET_IN, Y_POCKET]].map(
          ([r, y]) => new THREE.Vector2(r, y)
        ),
        140
      ),
      new THREE.MeshPhysicalMaterial({ color: "#34333a", metalness: 0.65, roughness: 0.3, clearcoat: 0.8 })
    );
    cone.receiveShadow = true;
    head.add(cone);

    // turret
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.2, 0.62, 48), chrome);
    column.position.y = 1.25;
    column.castShadow = true;
    head.add(column);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.15, 32, 24), chrome);
    knob.position.y = 1.62;
    knob.castShadow = true;
    head.add(knob);
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.05, 16), chrome);
      arm.rotation.z = Math.PI / 2;
      const holder = new THREE.Group();
      holder.add(arm);
      holder.rotation.y = (i * Math.PI) / 2;
      holder.position.y = 1.1;
      head.add(holder);
      const end = new THREE.Mesh(new THREE.SphereGeometry(0.08, 24, 16), chrome);
      end.position.copy(polar(0.53, (i * Math.PI) / 2 + Math.PI / 2, 1.1));
      end.castShadow = true;
      head.add(end);
    }

    // winning pocket highlight
    const hiMat = new THREE.MeshBasicMaterial({ color: "#ffe08a", transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending });
    const hi = new THREE.Mesh(new THREE.RingGeometry(POCKET_IN, NUM_OUT, 8, 1, 0, STEP), hiMat);
    hi.rotation.x = -Math.PI / 2;
    hi.position.y = Y_NUM + 0.01;
    hi.visible = false;
    head.add(hi);
    let lastHi: number | null = null;

    /* ball */
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_R, 40, 30),
      new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 })
    );
    ball.castShadow = true;
    scene.add(ball);

    /* post-processing */
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    // The previous zero-strength bloom still wrote opaque alpha over the
    // background. RenderPass + OutputPass preserve transparency and the same
    // tone mapping without changing the wheel's lighting or materials.
    composer.addPass(new OutputPass());

    /* camera rig */
    const camDir = new THREE.Vector3(0, 0.8, 0.6).normalize();
    const lookAt = new THREE.Vector3(0, 0.35, 0);
    const lookNow = lookAt.clone();
    const camPos = new THREE.Vector3();
    let baseDist = 11;

    const resize = () => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(dpr);
      composer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      composer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      baseDist = Math.max(4.6 / (t * camera.aspect), 3.6 / t);
      if (host.closest(".is-fullscreen")) {
        // Fit the complete wood surround, rim and ball within both frustum axes.
        const halfAngle = Math.atan(t * Math.min(1, camera.aspect));
        baseDist = (SURROUND_R + 0.15) / Math.sin(halfAngle);
      }
      // Reframe in this same resize, before rendering, so a smaller viewport
      // never clips the rim while the old camera position catches up.
      camPos.copy(camDir).multiplyScalar(baseDist).add(lookAt);
      camera.position.copy(camPos);
      camera.lookAt(lookNow);
    };
    resize();
    camPos.copy(camDir).multiplyScalar(baseDist).add(lookAt);
    camera.position.copy(camPos);
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting), { threshold: 0.01 });
    io.observe(host);

    /* loop */
    const ballPos = new THREE.Vector3();
    let raf = 0;
    let last = performance.now();
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!visible) return;

      const wheelRot = ((now / 1000) * IDLE) % (Math.PI * 2);
      head.rotation.y = -wheelRot;

      const s = spinRef.current;
      const p = Math.min(1, Math.max(0, (now - s.start) / s.dur));
      const rest = idx(s.target) * STEP;
      let rel = rest;
      let r = R_POCKET;
      let bounce = 0;
      if (p < 1) {
        const a0 = idx(s.from) * STEP;
        const a1 = rest - Math.PI * 2 * LAPS;
        rel = a0 + (a1 - a0) * (1 - Math.pow(1 - p, 3));
        if (p < 0.55) {
          r = R_TRACK;
        } else if (p < 0.86) {
          const q = (p - 0.55) / 0.31;
          r = R_POCKET + (R_TRACK - R_POCKET) * (1 - q) * (1 - q);
          bounce = Math.abs(Math.sin(q * Math.PI * 3)) * 0.2 * (1 - q);
        }
      }
      ballPos.copy(polar(r, wheelRot + rel, ballBaseY(r) + bounce));
      ball.position.copy(ballPos);

      const sig = signalsRef.current;

      // highlight
      if (sig.highlight !== lastHi) {
        lastHi = sig.highlight;
        if (lastHi === null) hi.visible = false;
        else {
          const a = idx(lastHi) * STEP;
          hi.geometry.dispose();
          hi.geometry = new THREE.RingGeometry(POCKET_IN, NUM_OUT, 8, 1, Math.PI / 2 - a - STEP / 2, STEP);
          hi.visible = false; // no pocket glow; the result badge shows the number
        }
      }
      if (hi.visible) hiMat.opacity = 0.35 + 0.3 * (0.5 + 0.5 * Math.sin(now / 160));

      // camera: zoom on the pocket during result
      const k = 1 - Math.exp(-dt * 2.2);
      if (false as boolean) {
        const focus = polar(R_POCKET * 0.85, wheelRot + rel, 0.3);
        lookNow.lerp(focus, k);
        camPos.lerp(camDir.clone().multiplyScalar(baseDist * 0.58).add(focus), k);
      } else {
        lookNow.lerp(lookAt, k);
        camPos.lerp(camDir.clone().multiplyScalar(baseDist).add(lookAt), k);
      }
      camera.position.copy(camPos);
      camera.lookAt(lookNow);

      composer.render();
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((mm) => {
          const withMap = mm as THREE.MeshStandardMaterial;
          withMap.map?.dispose();
          mm.dispose();
        });
      });
      envTex.dispose();
      pmrem.dispose();
      composer.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [spinRef, signalsRef]);

  return (
    <div ref={hostRef} className="wheel3d">
      {failed && <p className="wheel-fallback">3D needs WebGL. Please enable hardware acceleration in your browser.</p>}
    </div>
  );
}
