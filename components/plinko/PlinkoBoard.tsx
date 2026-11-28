"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from "react";
import { fmtX } from "@/lib/plinko/tables";

/*
 * Canvas Plinko board. It never decides results: every ball arrives with its path
 * (decided by lib/plinko/game.ts) and this component only animates that exact path.
 *
 * Geometry: row i (0-based) has i + 3 pegs, one `gap` apart, centred. A ball starts at
 * x = 0, touches one peg per row and moves ±gap/2 after each, so after `rows` rows it sits
 * over bucket (number of rights). Positions are kept in gap units and turned into pixels
 * every frame, so resizing mid-drop is safe.
 *
 * Everything (pegs, balls, buckets, floating payouts, confetti) is drawn in one rAF loop
 * that only runs while something is moving. Balls are a pre-rendered sprite, so 20+ balls
 * stay at 60fps.
 */

export type BoardBall = {
  id: number;
  path: boolean[];
  bucket: number;
  /** floating text when it lands, e.g. "+$4.00" */
  label: string;
  win: boolean;
  big: boolean;
};

export type PlinkoBoardHandle = { drop: (b: BoardBall) => void };

type Props = {
  rows: number;
  multipliers: number[];
  /** ms from the hole to the bucket */
  duration: number;
  onPeg: (row: number) => void;
  onLand: (id: number) => void;
};

type LiveBall = BoardBall & { t0: number; done: number; hop: number[]; wobble: number[]; units: number[] };
type Float = { bucket: number; text: string; win: boolean; t0: number };
type Confetti = { x: number; y: number; vx: number; vy: number; r: number; vr: number; c: string; w: number; h: number; t0: number };

const NEON = "#7dff3a";
const PEG_FLASH_MS = 280;
const BUCKET_BOUNCE_MS = 380;
const FLOAT_MS = 1300;
const ROWS_ANIM_MS = 450;
const CONFETTI_MS = 1800;
const CONFETTI_COLORS = ["#7dff3a", "#b6ff5c", "#3dffc0", "#ffd34d", "#ff8a1f", "#ffffff"];

/** Bucket colour: red/orange at the edges → yellow → green/teal in the middle. */
function bucketHue(k: number, rows: number) {
  const d = Math.abs(k - rows / 2) / (rows / 2);
  return 150 * (1 - d) ** 1.15;
}

function rand(a: number, b: number) {
  return a + Math.random() * (b - a);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

const PlinkoBoard = forwardRef<PlinkoBoardHandle, Props>(function PlinkoBoard({ rows, multipliers, duration, onPeg, onLand }, ref) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const size = useRef({ w: 0, h: 0, dpr: 1 });

  // live props for the loop
  const props = useRef({ rows, multipliers, duration, onPeg, onLand });
  props.current = { rows, multipliers, duration, onPeg, onLand };

  const balls = useRef<LiveBall[]>([]);
  const pegFlash = useRef(new Map<string, number>());
  const bucketHit = useRef(new Map<number, { t: number; big: boolean }>());
  const floats = useRef<Float[]>([]);
  const confetti = useRef<Confetti[]>([]);
  const rowsT0 = useRef(-Infinity);
  const sprite = useRef<{ r: number; c: HTMLCanvasElement } | null>(null);
  const raf = useRef(0);

  /** Pixel layout for the current size and row count. */
  const geo = () => {
    const { w, h } = size.current;
    const n = props.current.rows;
    // horizontal spacing uses the full width; vertical spacing fits the height (never taller than wide)
    const gap = Math.max(8, (w - 12) / (n + 2));
    const gy = Math.max(7, Math.min(gap, (h - 10) / (n + 2.7)));
    const top = (h - gy * (n + 2.7)) / 2;
    const holeY = top + gy * 0.55;
    const row0Y = top + gy * 1.55;
    const rowY = (i: number) => row0Y + i * gy;
    const bucketY = rowY(n - 1) + gy * 0.6;
    const unit = Math.min(gap, gy);
    return {
      gap, gy, cx: w / 2, holeY, rowY, bucketY,
      bucketH: Math.max(16, gy * 1.0), bucketW: gap * 0.9,
      pegR: Math.max(1.8, unit * 0.085), ballR: Math.max(3, unit * 0.21),
    };
  };

  /** Glowing neon ball, rendered once per radius. */
  const ballSprite = (r: number, dpr: number) => {
    if (sprite.current?.r === r * dpr) return sprite.current.c;
    const pad = r * 2.2;
    const c = document.createElement("canvas");
    c.width = c.height = Math.ceil((r + pad) * 2 * dpr);
    const g = c.getContext("2d")!;
    g.scale(dpr, dpr);
    const m = r + pad;
    const glow = g.createRadialGradient(m, m, r * 0.4, m, m, m);
    glow.addColorStop(0, "rgba(125,255,58,0.55)");
    glow.addColorStop(1, "rgba(125,255,58,0)");
    g.fillStyle = glow;
    g.fillRect(0, 0, m * 2, m * 2);
    const body = g.createRadialGradient(m - r * 0.35, m - r * 0.35, r * 0.1, m, m, r);
    body.addColorStop(0, "#f4ffe0");
    body.addColorStop(0.45, "#a6ff4d");
    body.addColorStop(1, "#2fb83a");
    g.fillStyle = body;
    g.beginPath();
    g.arc(m, m, r, 0, Math.PI * 2);
    g.fill();
    sprite.current = { r: r * dpr, c };
    return c;
  };

  const draw = useCallback((now: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return false;
    const ctx = canvas.getContext("2d")!;
    const { w, h, dpr } = size.current;
    const { rows: n, multipliers: mults, duration: dur } = props.current;
    const G = geo();
    let busy = false;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // rows change: pegs and buckets fade/slide in row by row
    const ra = Math.min(1, (now - rowsT0.current) / ROWS_ANIM_MS);
    if (ra < 1) busy = true;
    const rowAlpha = (i: number) => Math.max(0, Math.min(1, ra * 1.8 - (i / n) * 0.8));

    // ---- drop hole ----
    ctx.save();
    ctx.shadowColor = NEON;
    ctx.shadowBlur = 14;
    ctx.strokeStyle = "rgba(125,255,58,0.85)";
    ctx.lineWidth = 2;
    ctx.fillStyle = "#040504";
    ctx.beginPath();
    ctx.arc(G.cx, G.holeY, Math.min(G.gap, G.gy) * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // ---- pegs (one batched path per row) ----
    for (let i = 0; i < n; i++) {
      const a = rowAlpha(i);
      if (a <= 0) continue;
      const y = G.rowY(i) - (1 - a) * G.gy * 0.4;
      ctx.fillStyle = `rgba(214,224,216,${0.9 * a})`;
      ctx.beginPath();
      for (let j = 0; j < i + 3; j++) {
        const x = G.cx + (j - (i + 2) / 2) * G.gap;
        ctx.moveTo(x + G.pegR, y);
        ctx.arc(x, y, G.pegR, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    // peg flashes
    if (pegFlash.current.size) {
      ctx.save();
      ctx.shadowColor = NEON;
      for (const [key, t] of pegFlash.current) {
        const age = now - t;
        if (age > PEG_FLASH_MS) { pegFlash.current.delete(key); continue; }
        busy = true;
        const [i, j] = key.split(":").map(Number);
        const k = 1 - age / PEG_FLASH_MS;
        ctx.shadowBlur = 12 * k;
        ctx.fillStyle = `rgba(160,255,90,${0.4 + 0.6 * k})`;
        ctx.beginPath();
        ctx.arc(G.cx + (j - (i + 2) / 2) * G.gap, G.rowY(i), G.pegR * (1 + 0.9 * k), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // ---- buckets ----
    const fontBase = Math.max(8, Math.min(G.bucketW * 0.34, G.bucketH * 0.48));
    for (let k = 0; k <= n; k++) {
      const a = rowAlpha(n - 1);
      if (a <= 0) continue;
      const x = G.cx + (k - n / 2) * G.gap - G.bucketW / 2;
      let y = G.bucketY + (1 - a) * G.gy * 0.5;
      const hit = bucketHit.current.get(k);
      const age = hit ? now - hit.t : Infinity;
      const bounce = age < BUCKET_BOUNCE_MS ? Math.sin((Math.PI * age) / BUCKET_BOUNCE_MS) : 0;
      const flash = hit?.big && age < 1200 ? 0.5 + 0.5 * Math.sin(age / 60) : 0;
      if (age < 1200) busy = true;
      y += bounce * G.bucketH * 0.32;
      const hue = bucketHue(k, n);
      ctx.save();
      ctx.globalAlpha = a;
      if (bounce || flash) {
        ctx.shadowColor = `hsl(${hue} 95% 55%)`;
        ctx.shadowBlur = 18 * Math.max(bounce, flash);
      }
      const grad = ctx.createLinearGradient(0, y, 0, y + G.bucketH);
      grad.addColorStop(0, `hsl(${hue} 95% ${62 + bounce * 12}%)`);
      grad.addColorStop(1, `hsl(${hue} 85% ${42 + bounce * 10}%)`);
      ctx.fillStyle = grad;
      roundRect(ctx, x, y, G.bucketW, G.bucketH, Math.min(6, G.bucketW * 0.22));
      ctx.fill();
      if (flash) {
        ctx.fillStyle = `rgba(255,255,255,${0.45 * flash})`;
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      // label, shrunk to fit narrow buckets
      const text = mults[k] !== undefined ? fmtX(mults[k]) : "";
      ctx.font = `800 ${fontBase}px Outfit, system-ui, sans-serif`;
      const tw = ctx.measureText(text).width;
      const fs = tw > G.bucketW - 3 ? Math.max(6, (fontBase * (G.bucketW - 3)) / tw) : fontBase;
      ctx.font = `800 ${fs}px Outfit, system-ui, sans-serif`;
      ctx.fillStyle = "#0b0f0b";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, x + G.bucketW / 2, y + G.bucketH / 2 + 0.5);
      ctx.restore();
    }

    // ---- balls ----
    const segs = n + 1;
    const segDur = dur / segs;
    const img = ballSprite(G.ballR, dpr);
    const half = img.width / dpr / 2;
    const contactY = (i: number) => G.rowY(i) - G.pegR - G.ballR;
    const landed: LiveBall[] = [];
    for (const b of balls.current) {
      const e = now - b.t0;
      const s = Math.floor(e / segDur);
      // fire peg hits / landing for every point reached since the last frame
      while (b.done < Math.min(s, segs)) {
        const k = b.done; // just reached point k
        if (k < n) {
          const rights = b.units[k] + k / 2; // units[k] = rights - k/2
          pegFlash.current.set(`${k}:${Math.round(rights) + 1}`, now);
          props.current.onPeg(k);
        }
        b.done++;
      }
      if (s >= segs) { landed.push(b); continue; }
      busy = true;
      // segment s: from point s-1 (the hole when s = 0) to point s
      const ax = s === 0 ? 0 : b.units[s - 1] * G.gap;
      const ay = s === 0 ? G.holeY : contactY(s - 1);
      const bx = b.units[s] * G.gap;
      const by = s === n ? G.bucketY + G.bucketH * 0.3 : contactY(s);
      const t = (e - s * segDur) / segDur;
      // projectile hop: x linear, y accelerates down (t²) after a small upward bounce
      const x = G.cx + ax + (bx - ax) * t + b.wobble[s] * G.gap * Math.sin(Math.PI * t);
      const y = ay + (by - ay) * t * t - (s === 0 ? 0 : b.hop[s] * G.gy * 4 * t * (1 - t));
      ctx.drawImage(img, x - half, y - half, half * 2, half * 2);
    }
    for (const b of landed) {
      balls.current.splice(balls.current.indexOf(b), 1);
      bucketHit.current.set(b.bucket, { t: now, big: b.big });
      floats.current.push({ bucket: b.bucket, text: b.label, win: b.win, t0: now });
      if (b.big) burst(G.cx + b.units[n] * G.gap, G.bucketY, now);
      props.current.onLand(b.id);
      busy = true;
    }

    // ---- floating payouts ----
    if (floats.current.length) {
      ctx.save();
      ctx.textAlign = "center";
      ctx.font = `800 ${Math.max(11, Math.min(G.gap, G.gy) * 0.5)}px Outfit, system-ui, sans-serif`;
      floats.current = floats.current.filter((f) => now - f.t0 < FLOAT_MS);
      for (const f of floats.current) {
        const p = (now - f.t0) / FLOAT_MS;
        ctx.globalAlpha = 1 - p * p;
        ctx.fillStyle = f.win ? NEON : "#9aa39b";
        ctx.shadowColor = f.win ? NEON : "transparent";
        ctx.shadowBlur = f.win ? 10 : 0;
        ctx.fillText(f.text, G.cx + (f.bucket - n / 2) * G.gap, G.bucketY - 8 - p * G.gy * 2.2);
      }
      ctx.restore();
      if (floats.current.length) busy = true;
    }

    // ---- confetti ----
    if (confetti.current.length) {
      confetti.current = confetti.current.filter((c) => now - c.t0 < CONFETTI_MS);
      for (const c of confetti.current) {
        const t = (now - c.t0) / 1000;
        const x = c.x + c.vx * t * 60;
        const y = c.y + c.vy * t * 60 + 0.5 * 900 * t * t;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - (now - c.t0) / CONFETTI_MS);
        ctx.translate(x, y);
        ctx.rotate(c.r + c.vr * t);
        ctx.fillStyle = c.c;
        ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
        ctx.restore();
      }
      if (confetti.current.length) busy = true;
    }
    return busy;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const burst = (x: number, y: number, now: number) => {
    for (let i = 0; i < 90; i++) {
      const a = rand(-Math.PI * 0.95, -Math.PI * 0.05);
      const v = rand(4, 11);
      confetti.current.push({
        x, y, vx: Math.cos(a) * v * 0.9, vy: Math.sin(a) * v, r: rand(0, 6), vr: rand(-12, 12),
        c: CONFETTI_COLORS[i % CONFETTI_COLORS.length], w: rand(4, 8), h: rand(2.5, 5), t0: now,
      });
    }
  };

  /** Runs frames while anything is moving, then stops until the next drop / change. */
  const kick = useCallback(() => {
    if (raf.current) return;
    const frame = (now: number) => {
      raf.current = 0;
      if (draw(now)) raf.current = requestAnimationFrame(frame);
    };
    raf.current = requestAnimationFrame(frame);
  }, [draw]);

  useImperativeHandle(ref, () => ({
    drop(b: BoardBall) {
      const n = b.path.length;
      // x position (gap units) at contact with each row, plus the final bucket position
      const units: number[] = [0];
      for (let i = 0; i < n; i++) units.push(units[i] + (b.path[i] ? 0.5 : -0.5));
      balls.current.push({
        ...b, t0: performance.now(), done: 0, units,
        hop: Array.from({ length: n + 1 }, () => rand(0.16, 0.3)),
        wobble: Array.from({ length: n + 1 }, () => rand(-0.07, 0.07)),
      });
      kick();
    },
  }), [kick]);

  // rebuild animation when the row count changes (not on first paint)
  const firstRows = useRef(true);
  useEffect(() => {
    if (firstRows.current) { firstRows.current = false; } else rowsT0.current = performance.now();
    bucketHit.current.clear();
    pegFlash.current.clear();
    kick();
  }, [rows, kick]);
  useEffect(() => kick(), [multipliers, kick]);

  // canvas follows its container size and device pixel ratio
  useEffect(() => {
    const wrap = wrapRef.current!;
    const canvas = canvasRef.current!;
    const fit = () => {
      const r = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      size.current = { w: r.width, h: r.height, dpr };
      canvas.width = Math.round(r.width * dpr);
      canvas.height = Math.round(r.height * dpr);
      sprite.current = null;
      draw(performance.now());
    };
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    fit();
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf.current);
      raf.current = 0;
    };
  }, [draw]);

  return (
    <div ref={wrapRef} className="pk-canvas-wrap">
      <canvas ref={canvasRef} className="pk-canvas" aria-hidden />
    </div>
  );
});

export default PlinkoBoard;
