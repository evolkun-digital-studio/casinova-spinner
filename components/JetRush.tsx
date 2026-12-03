"use client";

import { getAlwaysWin } from "@/lib/alwaysWin";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import JetPlane, { PropLoader } from "./JetPlane";
import { GameFullscreenLayout, GameFullscreenToggle } from "./GameFullscreenLayout";
import { useWallet } from "./Wallet";
import { DEMO_MONEY } from "@/lib/config";
import {
  CRASHED_MS, TIER_COLOR, WAIT_MS, crashFromSeed, fmtX, multiplierAt, newRound, rawMultiplierAt, sha256Hex,
  tierOf, timeFor, type RoundSeed,
} from "@/lib/crash";

/* ---------- config (amounts in base currency, INR) ---------- */
const MIN_BET = 10;
const MAX_BET = 10_000;
const QUICK = [10, 50, 100, 500];
const LADDER = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10_000];
const HISTORY_MAX = 100;
const STRIP_MAX = 30;
const MY_MAX = 20;
const TOP_MAX = 20;
/** sim players arrive during the first part of WAITING */
const ARRIVE_MS = 4800;
const INSUFFICIENT = "Insufficient balance. Tap Deposit to top up";

const NAMES = [
  "Mohammed", "Ahmed", "Khalid", "Saeed", "Rashid", "Hamad", "Sultan", "Khalifa", "Zayed", "Mansour", "Abdullah", "Omar",
  "Fatima", "Aisha", "Maryam", "Shamma", "Moza", "Latifa", "Hessa", "Maitha", "Alia", "Salama", "Noura", "Hind", "Reem",
  "Nahyan", "Hazza", "Dhiyab", "Suhail", "Maktoum", "Amna", "Maha",
];
const AV_COLORS = ["#34b4ff", "#913ef8", "#c017b4", "#e39a1c", "#28a909", "#e8174a", "#18c7d8", "#ff7a1f"];
const STAKES = [10, 10, 20, 20, 50, 50, 50, 100, 100, 100, 200, 250, 500, 500, 1000, 2000, 5000];

type Phase = "waiting" | "flying" | "crashed";
type Round = RoundSeed & { id: number; hash: string; at: number };
type Slot = {
  stake: number;
  roundId: number;
  status: "queued" | "placed" | "active" | "cashed" | "lost";
  x?: number;
  win?: number;
};
type Cfg = { amount: number; tab: "bet" | "auto"; autoBet: boolean; autoCash: boolean; autoCashAt: number };
type Player = { id: number; name: string; color: string; stake: number; target: number; arriveAt: number; x?: number; win?: number };
type MyRow = { id: number; at: number; stake: number; x: number | null; crash: number; win: number };
type TopRow = { id: number; name: string; color: string; stake: number; x: number; win: number; you?: boolean };

const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
const clampBet = (v: number) => Math.min(MAX_BET, Math.max(MIN_BET, Math.round(v * 100) / 100));
const clock = (ms: number) => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

/* ---------- tiny external store for the live multiplier (no full re-render per frame) ---------- */
function createStore(initial: number) {
  let v = initial;
  const ls = new Set<() => void>();
  return {
    get: () => v,
    set(n: number) {
      if (n === v) return;
      v = n;
      ls.forEach((l) => l());
    },
    sub(l: () => void) {
      ls.add(l);
      return () => ls.delete(l);
    },
  };
}
type Store = ReturnType<typeof createStore>;

function usePrefersReducedMotion() {
  const [r, setR] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setR(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return r;
}

/** simulated cash-out target: median ≈ 2x, long tail */
function playerTarget() {
  const r = Math.random();
  return Math.max(1.05, Math.floor(Math.min(200, 1 / (1 - 0.985 * r)) * 100) / 100);
}

function makePlayers(startId: number): Player[] {
  const n = 40 + Math.floor(Math.random() * 81); // 40–120
  return Array.from({ length: n }, (_, i) => {
    const name = pick(NAMES);
    const masked = Math.random() < 0.45 ? `${name[0].toLowerCase()}***${Math.floor(Math.random() * 10)}` : name;
    return {
      id: startId + i,
      name: masked,
      color: pick(AV_COLORS),
      stake: pick(STAKES),
      target: playerTarget(),
      // front-loaded arrivals, like a real lobby filling up
      arriveAt: Math.pow(Math.random(), 1.6) * ARRIVE_MS,
    };
  }).sort((a, b) => a.arriveAt - b.arriveAt);
}

/* =====================================================================
   main
   ===================================================================== */
export default function JetRush() {
  const wallet = useWallet();
  const reduced = usePrefersReducedMotion();

  const [phase, setPhase] = useState<Phase>("waiting");
  const [round, setRound] = useState<Round | null>(null);
  const [history, setHistory] = useState<Round[]>([]);
  const [slots, setSlots] = useState<(Slot | null)[]>([null, null]);
  const [cfg, setCfg] = useState<Cfg[]>([
    { amount: 100, tab: "bet", autoBet: false, autoCash: false, autoCashAt: 2 },
    { amount: 100, tab: "bet", autoBet: false, autoCash: false, autoCashAt: 2 },
  ]);
  const [toast, setToast] = useState<{ id: number; kind: "win" | "info"; x?: number; text: string } | null>(null);
  const [announce, setAnnounce] = useState("");
  const [feedTab, setFeedTab] = useState<"all" | "my" | "top">("all");
  const [, setFeedVer] = useState(0);
  const [mine, setMine] = useState<MyRow[]>([]);
  const [top, setTop] = useState<TopRow[]>([]);
  const [histOpen, setHistOpen] = useState(false);
  const [detail, setDetail] = useState<Round | null>(null);

  /* refs the animation loop reads */
  const walletRef = useRef(wallet);
  walletRef.current = wallet;
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;
  const cfgRef = useRef(cfg);
  cfgRef.current = cfg;
  const slotsRef = useRef<(Slot | null)[]>([null, null]);
  const store = useRef<Store>(null as unknown as Store);
  if (!store.current) store.current = createStore(1);

  const eng = useRef({
    phase: "waiting" as Phase,
    start: 0,
    round: null as Round | null,
    seq: 0,
    players: [] as Player[],
    byTarget: [] as Player[],
    shown: 0, // arrived players
    cashPtr: 0,
    totalWin: 0,
    lastBump: 0,
  });

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const planeRef = useRef<HTMLDivElement>(null);
  const multRef = useRef<HTMLSpanElement>(null);
  const progRef = useRef<HTMLElement>(null);
  const size = useRef({ w: 0, h: 0, dpr: 1 });
  const toastT = useRef<ReturnType<typeof setTimeout>>(undefined);
  const toastId = useRef(0);

  const flash = useCallback((text: string, kind: "win" | "info" = "info", x?: number) => {
    setToast({ id: ++toastId.current, kind, text, x });
    clearTimeout(toastT.current);
    toastT.current = setTimeout(() => setToast(null), kind === "win" ? 2800 : 2200);
  }, []);

  const writeSlot = useCallback((i: number, s: Slot | null) => {
    slotsRef.current = slotsRef.current.map((x, j) => (j === i ? s : x));
    setSlots(slotsRef.current);
  }, []);

  const bumpFeed = useCallback(() => setFeedVer((v) => v + 1), []);

  /* ---------- money actions ---------- */
  /** debits and places a bet on the current WAITING round */
  const placeNow = useCallback(
    (i: number) => {
      const e = eng.current;
      if (!e.round) return false;
      const stake = cfgRef.current[i].amount;
      if (!walletRef.current.debit(stake)) {
        flash(INSUFFICIENT);
        return false;
      }
      writeSlot(i, { stake, roundId: e.round.id, status: "placed" });
      return true;
    },
    [flash, writeSlot]
  );

  const recordMine = useCallback((row: Omit<MyRow, "id" | "at">) => {
    setMine((m) => [{ ...row, id: Date.now() + Math.random(), at: Date.now() }, ...m].slice(0, MY_MAX));
  }, []);

  const pushTop = useCallback((rows: TopRow[]) => {
    if (!rows.length) return;
    setTop((t) => [...t, ...rows].sort((a, b) => b.win - a.win).slice(0, TOP_MAX));
  }, []);

  /** pays out slot `i` at multiplier `x` (x is always < or = the crash point) */
  const settleWin = useCallback(
    (i: number, x: number) => {
      const s = slotsRef.current[i];
      const e = eng.current;
      if (!s || s.status !== "active" || !e.round) return;
      const win = Math.round(s.stake * x * 100) / 100;
      walletRef.current.credit(win);
      e.totalWin += win;
      writeSlot(i, { ...s, status: "cashed", x, win });
      recordMine({ stake: s.stake, x, crash: e.round.crash, win });
      pushTop([{ id: Math.random(), name: "You", color: "#e8174a", stake: s.stake, x, win, you: true }]);
      flash(`Win ${walletRef.current.fmt(win)}`, "win", x);
    },
    [flash, pushTop, recordMine, writeSlot]
  );

  /* ---------- phase transitions ---------- */
  const startWaiting = useCallback(
    async (now: number) => {
      const e = eng.current;
      let r = newRound();
      if (getAlwaysWin()) {
        // "Always win" test mode: redraw until the jet flies past 10x and every auto cash-out target
        const need = Math.max(10, ...cfgRef.current.map((c) => (c.autoCash ? c.autoCashAt + 0.01 : 0)));
        for (let k = 0; k < 50_000 && r.crash < need; k++) r = newRound();
      }
      const rd: Round = { ...r, id: ++e.seq, hash: "", at: Date.now() };
      e.phase = "waiting";
      e.start = now;
      e.round = rd;
      e.players = makePlayers(rd.id * 1000);
      e.byTarget = [...e.players].sort((a, b) => a.target - b.target);
      e.shown = 0;
      e.cashPtr = 0;
      e.totalWin = 0;
      store.current.set(1);
      setPhase("waiting");
      setRound(rd);
      bumpFeed();

      // settle last round's slots, then place queued + auto bets
      slotsRef.current.forEach((s, i) => {
        const c = cfgRef.current[i];
        if (s?.status === "queued" || ((!s || s.status === "cashed" || s.status === "lost") && c.autoBet)) {
          writeSlot(i, null);
          if (!placeNow(i) && c.autoBet) setCfg((all) => all.map((x, j) => (j === i ? { ...x, autoBet: false } : x)));
        } else if (s && (s.status === "cashed" || s.status === "lost")) {
          writeSlot(i, null);
        }
      });

      // commit to the seed before the round: publish its SHA-256
      const hash = await sha256Hex(rd.seed);
      if (eng.current.round?.id === rd.id) {
        eng.current.round = { ...eng.current.round, hash };
        setRound(eng.current.round);
      }
    },
    [bumpFeed, flash, placeNow, writeSlot]
  );

  const startFlight = useCallback((now: number) => {
    const e = eng.current;
    e.phase = "flying";
    e.start = now;
    e.shown = e.players.length;
    slotsRef.current.forEach((s, i) => s?.status === "placed" && writeSlot(i, { ...s, status: "active" }));
    setPhase("flying");
    setAnnounce("Round started");
    bumpFeed();
  }, [bumpFeed, writeSlot]);

  const crashNow = useCallback(
    (now: number) => {
      const e = eng.current;
      const rd = e.round!;
      e.phase = "crashed";
      e.start = now;
      store.current.set(rd.crash);
      // lost bets
      slotsRef.current.forEach((s, i) => {
        if (s?.status === "active") {
          writeSlot(i, { ...s, status: "lost" });
          recordMine({ stake: s.stake, x: null, crash: rd.crash, win: 0 });
        }
      });
      pushTop(
        e.players
          .filter((p) => p.x)
          .sort((a, b) => b.win! - a.win!)
          .slice(0, 3)
          .map((p) => ({ id: p.id, name: p.name, color: p.color, stake: p.stake, x: p.x!, win: p.win! }))
      );
      setHistory((h) => [rd, ...h].slice(0, HISTORY_MAX));
      setPhase("crashed");
      setAnnounce(`Flew away at ${fmtX(rd.crash)}`);
      bumpFeed();
    },
    [bumpFeed, pushTop, recordMine, writeSlot]
  );

  /* ---------- the loop: game state + canvas ---------- */
  const fnRef = useRef({ startWaiting, startFlight, crashNow, settleWin, bumpFeed });
  fnRef.current = { startWaiting, startFlight, crashNow, settleWin, bumpFeed };

  useEffect(() => {
    const e = eng.current;
    // earlier rounds so the strip is not empty (same generator + hashes)
    if (e.seq === 0) {
      e.seq = 240_000 + Math.floor(Math.random() * 700_000);
      const first = e.seq;
      const past = Array.from({ length: STRIP_MAX }, (_, i) => ({ ...newRound(), id: first - STRIP_MAX + i + 1, hash: "", at: Date.now() - (STRIP_MAX - i) * 25_000 }));
      Promise.all(past.map((p) => sha256Hex(p.seed))).then((hs) =>
        setHistory((h) => [...h, ...past.map((p, i) => ({ ...p, hash: hs[i] })).reverse()].slice(0, HISTORY_MAX))
      );
    }
    if (!e.round) fnRef.current.startWaiting(performance.now());

    let raf = 0;
    const loop = (now: number) => {
      step(now);
      draw(now);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  function step(now: number) {
    const e = eng.current;
    const rd = e.round;
    if (!rd) return;
    const f = fnRef.current;

    if (e.phase === "waiting") {
      const el = now - e.start;
      if (progRef.current) progRef.current.style.transform = `scaleX(${Math.max(0, 1 - el / WAIT_MS)})`;
      let n = e.shown;
      while (n < e.players.length && e.players[n].arriveAt <= el) n++;
      if (n !== e.shown && now - e.lastBump > 120) {
        e.shown = n;
        e.lastBump = now;
        f.bumpFeed();
      }
      if (el >= WAIT_MS) f.startFlight(now);
      return;
    }

    if (e.phase === "flying") {
      const t = (now - e.start) / 1000;
      const live = multiplierAt(t);
      const m = Math.min(live, rd.crash);

      // auto cash-outs: pay exactly the target if the round reaches it
      slotsRef.current.forEach((s, i) => {
        const c = cfgRef.current[i];
        if (s?.status === "active" && c.autoCash && c.autoCashAt <= m) f.settleWin(i, c.autoCashAt);
      });
      // simulated players cash out at their (pre-drawn) targets below the crash point
      let changed = false;
      while (e.cashPtr < e.byTarget.length && e.byTarget[e.cashPtr].target <= m) {
        const p = e.byTarget[e.cashPtr++];
        if (p.target <= rd.crash) {
          p.x = p.target;
          p.win = Math.round(p.stake * p.target * 100) / 100;
          e.totalWin += p.win;
          changed = true;
        }
      }
      if (changed && now - e.lastBump > 100) {
        e.lastBump = now;
        f.bumpFeed();
      }

      if (live >= rd.crash) {
        f.crashNow(now);
        return;
      }
      store.current.set(m);
      if (multRef.current) multRef.current.textContent = fmtX(m);
      return;
    }

    if (multRef.current) multRef.current.textContent = fmtX(rd.crash);
    if (now - e.start >= CRASHED_MS) f.startWaiting(now);
  }

  /* ---------- canvas ---------- */
  useEffect(() => {
    const stage = stageRef.current;
    const cv = canvasRef.current;
    if (!stage || !cv) return;
    const ro = new ResizeObserver(() => {
      const r = stage.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      size.current = { w: r.width, h: r.height, dpr };
      cv.width = Math.round(r.width * dpr);
      cv.height = Math.round(r.height * dpr);
    });
    ro.observe(stage);
    return () => ro.disconnect();
  }, []);

  function draw(now: number) {
    const cv = canvasRef.current;
    const ctx = cv?.getContext("2d");
    const { w, h, dpr } = size.current;
    const e = eng.current;
    if (!cv || !ctx || w < 10 || h < 10) return;
    const reducedNow = reducedRef.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // background
    ctx.fillStyle = "#0b0b10";
    ctx.fillRect(0, 0, w, h);

    // slowly rotating light rays from the bottom-left corner
    const R = Math.hypot(w, h) * 1.15;
    const rays = 28;
    const base = reducedNow ? 0 : (now / 1000) * 0.045;
    ctx.fillStyle = "rgba(255,255,255,0.04)";
    ctx.beginPath();
    for (let k = 0; k < rays; k++) {
      const a0 = base + (k * Math.PI * 2) / rays;
      const a1 = a0 + Math.PI / rays;
      ctx.moveTo(0, h);
      ctx.lineTo(Math.cos(a0) * R, h - Math.sin(a0) * R);
      ctx.lineTo(Math.cos(a1) * R, h - Math.sin(a1) * R);
      ctx.closePath();
    }
    ctx.fill();

    // flight numbers
    const rd = e.round;
    const flying = e.phase === "flying";
    const crashed = e.phase === "crashed";
    const t = flying ? (now - e.start) / 1000 : crashed && rd ? timeFor(rd.crash) : 0;
    const mRaw = rd && (flying || crashed) ? Math.min(rawMultiplierAt(t), rd.crash) : 1;

    // glow behind the multiplier, coloured by value
    const tint = TIER_COLOR[tierOf(crashed ? rd!.crash : mRaw)];
    const g = ctx.createRadialGradient(w / 2, h * 0.46, 0, w / 2, h * 0.46, Math.max(w, h) * 0.48);
    g.addColorStop(0, `${tint}66`);
    g.addColorStop(0.45, `${tint}22`);
    g.addColorStop(1, `${tint}00`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // plot area
    const x0 = 24;
    const x1 = w - 10;
    const y0 = h - 24;
    const yTop = 12;
    const spanT = Math.max(10, t / 0.75);
    const mTop = Math.max(2, 1 + (mRaw - 1) / 0.7);
    const X = (tt: number) => x0 + (tt / spanT) * (x1 - x0);
    const Y = (mm: number) => y0 - ((mm - 1) / (mTop - 1)) * (y0 - yTop);

    // dotted axes, scrolling while the plane flies
    const gapX = Math.max(46, (x1 - x0) / 9);
    const gapY = Math.max(30, (y0 - yTop) / 7);
    const ox = flying ? (t * 26) % gapX : 0;
    const oy = flying ? (t * 18) % gapY : 0;
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    for (let x = x0 + gapX / 2 - ox; x < w; x += gapX) {
      if (x < x0) continue;
      ctx.beginPath();
      ctx.arc(x, h - 11, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(52,180,255,0.9)";
    for (let y = y0 - gapY / 2 + oy; y > 0; y -= gapY) {
      if (y > y0) continue;
      ctx.beginPath();
      ctx.arc(11, y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }

    const plane = planeRef.current;
    if (!rd || e.phase === "waiting") {
      if (plane) plane.style.opacity = "0";
      return;
    }

    // curve (fades out after the crash)
    const fade = crashed ? Math.max(0, 1 - (now - e.start) / 700) : 1;
    let tipX = X(t);
    let tipY = Y(mRaw);
    if (fade > 0 && t > 0) {
      const N = 72;
      ctx.globalAlpha = fade;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      for (let i = 1; i <= N; i++) {
        const tt = (t * i) / N;
        ctx.lineTo(X(tt), Y(Math.min(rawMultiplierAt(tt), mRaw)));
      }
      ctx.lineTo(tipX, y0);
      ctx.closePath();
      ctx.fillStyle = "rgba(232,23,74,0.35)";
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      for (let i = 1; i <= N; i++) {
        const tt = (t * i) / N;
        ctx.lineTo(X(tt), Y(Math.min(rawMultiplierAt(tt), mRaw)));
      }
      ctx.strokeStyle = "#e8174a";
      ctx.lineWidth = 3;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // plane on the tip; after a crash it flies off the top-right
    if (!plane) return;
    const pw = plane.offsetWidth;
    const ph = plane.offsetHeight;
    let tilt = -Math.min(16, 4 + (mRaw - 1) * 6);
    let alpha = 1;
    if (crashed) {
      const k = (now - e.start) / 1000;
      tipX += k * w * 0.35 + k * k * w * 1.1;
      tipY -= k * h * 0.25 + k * k * h * 0.9;
      tilt = -22;
      alpha = Math.max(0, 1 - k / 1.4);
    }
    const bob = reducedNow || crashed ? 0 : Math.sin(now / 260) * 3;
    plane.style.opacity = String(alpha);
    plane.style.transform = `translate(${tipX - pw * 0.08}px, ${tipY - ph * 0.8 + bob}px) rotate(${tilt}deg)`;
  }

  /* ---------- unmount: refund placed bets, resolve live ones by their auto cash-out ---------- */
  useEffect(
    () => () => {
      clearTimeout(toastT.current);
      const rd = eng.current.round;
      slotsRef.current.forEach((s, i) => {
        if (!s || !rd) return;
        if (s.status === "placed") walletRef.current.credit(s.stake, true);
        if (s.status === "active") {
          const c = cfgRef.current[i];
          if (c.autoCash && c.autoCashAt <= rd.crash) walletRef.current.credit(Math.round(s.stake * c.autoCashAt * 100) / 100);
        }
      });
    },
    []
  );

  /* ---------- panel actions ---------- */
  const onMain = (i: number) => {
    const e = eng.current;
    const s = slotsRef.current[i];
    if (s?.status === "placed") {
      walletRef.current.credit(s.stake, true);
      writeSlot(i, null);
      return;
    }
    if (s?.status === "queued") {
      writeSlot(i, null);
      return;
    }
    if (s?.status === "active") {
      if (e.phase !== "flying" || !e.round) return;
      const m = multiplierAt((performance.now() - e.start) / 1000);
      if (m >= e.round.crash) return; // too late, the loop crashes this frame
      settleWin(i, m);
      return;
    }
    if (e.phase === "waiting") placeNow(i);
    else writeSlot(i, { stake: cfgRef.current[i].amount, roundId: (e.round?.id ?? 0) + 1, status: "queued" });
  };

  const patchCfg = (i: number, p: Partial<Cfg>) => setCfg((all) => all.map((x, j) => (j === i ? { ...x, ...p } : x)));

  const toggleAutoBet = (i: number) => {
    const on = !cfg[i].autoBet;
    patchCfg(i, { autoBet: on });
    cfgRef.current = cfgRef.current.map((x, j) => (j === i ? { ...x, autoBet: on } : x));
    const s = slotsRef.current[i];
    if (on && (!s || s.status === "cashed" || s.status === "lost")) {
      if (eng.current.phase === "waiting") placeNow(i);
      else writeSlot(i, { stake: cfg[i].amount, roundId: (eng.current.round?.id ?? 0) + 1, status: "queued" });
    }
  };

  /* ---------- view data ---------- */
  const e = eng.current;
  const arrived = e.players.slice(0, phase === "waiting" ? e.shown : e.players.length);
  const myLive = slots
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => s && s.roundId === round?.id && s.status !== "queued") as { s: Slot; i: number }[];
  const betCount = arrived.length + myLive.length;
  const strip = history.slice(0, STRIP_MAX);

  return (
    <GameFullscreenLayout className="jet-fullscreen">
    <div className="jr">
      <div className="game-bar jr-game-bar">
        <span className="gb-title">Jet Rush</span>
        <span className="live-pill"><i /> LIVE</span>
        <span className="gb-item">Balance <b>{wallet.fmt(wallet.balance)}</b></span>
        <GameFullscreenToggle />
      </div>
      <div className="jr-layout">
        <section className="jr-game" aria-label="Jet Rush crash game">
          {/* history strip */}
          <div className="jr-strip">
            <ol className="jr-pills" aria-label="Recent crash multipliers, newest first">
              {strip.map((r, i) => (
                <li key={r.id}>
                  <button
                    type="button"
                    className={`jr-pill t-${tierOf(r.crash)} ${i === 0 && phase !== "flying" ? "is-new" : ""}`}
                    onClick={() => setDetail(r)}
                    aria-label={`Round ${r.id}: ${fmtX(r.crash)}. Show round details`}
                  >
                    {fmtX(r.crash)}
                  </button>
                </li>
              ))}
            </ol>
            <button
              type="button"
              className={`jr-hist-btn ${histOpen ? "on" : ""}`}
              aria-label="Round history"
              aria-expanded={histOpen}
              onClick={() => setHistOpen((o) => !o)}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l3 2" />
              </svg>
              <span className="jr-caret" aria-hidden>▾</span>
            </button>
            {histOpen && (
              <div className="jr-hist-pop" role="dialog" aria-label="Last 100 rounds">
                <div className="jr-hist-head">
                  <b>Round history</b>
                  <small>Last {history.length} rounds · tap one for its seed</small>
                </div>
                <div className="jr-hist-grid">
                  {history.map((r) => (
                    <button key={r.id} type="button" className={`jr-pill t-${tierOf(r.crash)}`} onClick={() => setDetail(r)}>
                      {fmtX(r.crash)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* stage */}
          <div className={`jr-stage is-${phase}`} ref={stageRef}>
            {DEMO_MONEY && <div className="jr-fun">FUN MODE</div>}
            <canvas ref={canvasRef} className="jr-canvas" aria-hidden />
            <div className="jr-plane" ref={planeRef} aria-hidden>
              <JetPlane flame={phase === "flying"} />
            </div>

            {phase === "waiting" ? (
              <div className="jr-wait">
                <PropLoader />
                <span className="jr-wait-title">Waiting for next round</span>
                <span className="jr-bar"><i ref={progRef} /></span>
                <button type="button" className="jr-hash" onClick={() => round?.hash && setDetail(round)} disabled={!round?.hash}>
                  Round #{round?.id ?? "…"} · SHA-256 <code>{round?.hash ? `${round.hash.slice(0, 10)}…${round.hash.slice(-6)}` : "…"}</code>
                </button>
              </div>
            ) : (
              <div className={`jr-center ${phase === "crashed" ? "is-crashed" : ""}`} aria-hidden>
                {phase === "crashed" && <span className="jr-flew">FLEW AWAY!</span>}
                {/* text is written by the animation loop every frame; React never owns its children */}
                <span className="jr-mult tabnum" ref={multRef} />
              </div>
            )}

            {toast && (
              <div key={toast.id} className={`jr-toast jr-toast-${toast.kind}`} role="status">
                {toast.kind === "win" ? (
                  <>
                    <span className="jr-toast-l"><small>You cashed out!</small><b>{fmtX(toast.x!)}</b></span>
                    <span className="jr-toast-r"><small>Win</small><b>{toast.text.replace(/^Win /, "")}</b></span>
                  </>
                ) : (
                  toast.text
                )}
              </div>
            )}
            <span className="sr-only" aria-live="polite">{announce}</span>
          </div>

          {/* bet panels */}
          <div className="jr-panels">
            {[0, 1].map((i) => (
              <BetPanel
                key={i}
                idx={i}
                cfg={cfg[i]}
                slot={slots[i]}
                phase={phase}
                roundId={round?.id ?? 0}
                store={store.current}
                onMain={() => onMain(i)}
                onCfg={(p) => patchCfg(i, p)}
                onAutoBet={() => toggleAutoBet(i)}
              />
            ))}
          </div>
          <p className="jr-demo-note">Demo game · simulated players · no real money · 18+ · Play responsibly</p>
        </section>

        {/* live bets */}
        <aside className="jr-live" aria-label="Live bets">
          <div className="jr-tabs3" role="tablist">
            {(["all", "my", "top"] as const).map((k) => (
              <button key={k} type="button" role="tab" aria-selected={feedTab === k} className={feedTab === k ? "on" : ""} onClick={() => setFeedTab(k)}>
                {k === "all" ? "All bets" : k === "my" ? "My bets" : "Top"}
              </button>
            ))}
          </div>

          {feedTab === "all" && (
            <>
              <div className="jr-live-head">
                <span><b className="tabnum">{betCount}</b> bets</span>
                <span>Total win <b className="tabnum">{wallet.fmt(e.totalWin)}</b></span>
              </div>
              <div className="jr-row jr-row-head"><span>Player</span><span>Bet</span><span>X</span><span>Win</span></div>
              <ul className="jr-rows">
                {myLive.map(({ s, i }) => (
                  <li key={`me-${i}`} className={`jr-row is-you ${s.status === "cashed" ? "won" : ""} ${s.status === "lost" ? "lost" : ""}`}>
                    <span className="jr-who"><i style={{ background: "#e8174a" }}>Y</i>You</span>
                    <span className="tabnum">{wallet.fmt(s.stake)}</span>
                    <span className="tabnum">{s.x ? <em className={`t-${tierOf(s.x)}`}>{fmtX(s.x)}</em> : ""}</span>
                    <span className="tabnum">{s.win ? wallet.fmt(s.win) : ""}</span>
                  </li>
                ))}
                {arrived.map((p) => (
                  <li key={p.id} className={`jr-row ${p.x ? "won" : phase === "crashed" ? "lost" : ""}`}>
                    <span className="jr-who"><i style={{ background: p.color }}>{p.name[0].toUpperCase()}</i>{p.name}</span>
                    <span className="tabnum">{wallet.fmt(p.stake)}</span>
                    <span className="tabnum">{p.x ? <em className={`t-${tierOf(p.x)}`}>{fmtX(p.x)}</em> : ""}</span>
                    <span className="tabnum">{p.win ? wallet.fmt(p.win) : ""}</span>
                  </li>
                ))}
                {betCount === 0 && <li className="jr-empty">Bets for this round will appear here</li>}
              </ul>
            </>
          )}

          {feedTab === "my" && (
            <>
              <div className="jr-row jr-row-head jr-row-my"><span>Time</span><span>Bet</span><span>X</span><span>Win</span></div>
              <ul className="jr-rows">
                {mine.map((r) => (
                  <li key={r.id} className={`jr-row jr-row-my ${r.x ? "won" : "lost"}`}>
                    <span className="tabnum">{clock(r.at)}</span>
                    <span className="tabnum">{wallet.fmt(r.stake)}</span>
                    <span className="tabnum">
                      {r.x ? <em className={`t-${tierOf(r.x)}`}>{fmtX(r.x)}</em> : <s title="Crashed before you cashed out">{fmtX(r.crash)}</s>}
                    </span>
                    <span className="tabnum">{r.win ? wallet.fmt(r.win) : "–"}</span>
                  </li>
                ))}
                {!mine.length && <li className="jr-empty">Your last 20 rounds will show here</li>}
              </ul>
            </>
          )}

          {feedTab === "top" && (
            <>
              <div className="jr-row jr-row-head"><span>Player</span><span>Bet</span><span>X</span><span>Win</span></div>
              <ul className="jr-rows">
                {top.map((r) => (
                  <li key={r.id} className={`jr-row won ${r.you ? "is-you" : ""}`}>
                    <span className="jr-who"><i style={{ background: r.color }}>{r.name[0].toUpperCase()}</i>{r.name}</span>
                    <span className="tabnum">{wallet.fmt(r.stake)}</span>
                    <span className="tabnum"><em className={`t-${tierOf(r.x)}`}>{fmtX(r.x)}</em></span>
                    <span className="tabnum">{wallet.fmt(r.win)}</span>
                  </li>
                ))}
                {!top.length && <li className="jr-empty">Biggest wins this session</li>}
              </ul>
            </>
          )}
          <p className="jr-live-note">Players and their bets are simulated.</p>
        </aside>
      </div>

      {detail && <RoundDetails round={detail} onClose={() => setDetail(null)} live={detail.id === round?.id && phase !== "crashed"} />}
    </div>
    </GameFullscreenLayout>
  );
}

/* =====================================================================
   bet panel
   ===================================================================== */
function BetPanel({
  idx, cfg, slot, phase, roundId, store, onMain, onCfg, onAutoBet,
}: {
  idx: number;
  cfg: Cfg;
  slot: Slot | null;
  phase: Phase;
  roundId: number;
  store: Store;
  onMain: () => void;
  onCfg: (p: Partial<Cfg>) => void;
  onAutoBet: () => void;
}) {
  const { fmt, toDisplay, toBase, fmtDisplay, currency } = useWallet();
  const [draft, setDraft] = useState<string | null>(null);
  const [cashDraft, setCashDraft] = useState<string | null>(null);
  const locked = !!slot && (slot.status === "placed" || slot.status === "active" || slot.status === "queued");
  const active = slot?.status === "active" && slot.roundId === roundId && phase === "flying";

  const step = (dir: 1 | -1) => {
    const a = cfg.amount;
    const next = dir > 0 ? LADDER.find((v) => v > a + 1e-9) ?? MAX_BET : [...LADDER].reverse().find((v) => v < a - 1e-9) ?? MIN_BET;
    onCfg({ amount: next });
  };

  const commitAmount = () => {
    if (draft == null) return;
    const v = parseFloat(draft.replace(/,/g, ""));
    if (Number.isFinite(v)) onCfg({ amount: clampBet(toBase(v)) });
    setDraft(null);
  };
  const commitCash = () => {
    if (cashDraft == null) return;
    const v = parseFloat(cashDraft);
    if (Number.isFinite(v)) onCfg({ autoCashAt: Math.min(10_000, Math.max(1.01, Math.round(v * 100) / 100)) });
    setCashDraft(null);
  };

  let kind: "bet" | "cancel" | "cash" = "bet";
  if (slot?.status === "placed" || slot?.status === "queued") kind = "cancel";
  else if (active) kind = "cash";

  return (
    <div className={`jr-panel ${kind === "cash" ? "is-cash" : kind === "cancel" ? "is-cancel" : ""}`}>
      <div className="jr-seg" role="tablist" aria-label={`Bet ${idx + 1} mode`}>
        {(["bet", "auto"] as const).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={cfg.tab === t} className={cfg.tab === t ? "on" : ""} onClick={() => onCfg({ tab: t })}>
            {t === "bet" ? "Bet" : "Auto"}
          </button>
        ))}
      </div>

      <div className="jr-panel-body">
        <div className="jr-amount">
          <div className="jr-stepper">
            <button type="button" aria-label="Decrease bet" disabled={locked || cfg.amount <= MIN_BET} onClick={() => step(-1)}>−</button>
            <input
              className="tabnum"
              inputMode="decimal"
              aria-label={`Bet ${idx + 1} amount in ${currency.code}`}
              disabled={locked}
              value={draft ?? fmtDisplay(toDisplay(cfg.amount), { symbol: false })}
              onChange={(ev) => setDraft(ev.target.value)}
              onFocus={(ev) => {
                setDraft(String(+toDisplay(cfg.amount).toFixed(currency.decimals)));
                requestAnimationFrame(() => ev.target.select());
              }}
              onBlur={commitAmount}
              onKeyDown={(ev) => ev.key === "Enter" && (ev.target as HTMLInputElement).blur()}
            />
            <button type="button" aria-label="Increase bet" disabled={locked || cfg.amount >= MAX_BET} onClick={() => step(1)}>+</button>
          </div>
          <div className="jr-quick">
            {QUICK.map((q) => (
              <button key={q} type="button" disabled={locked} className={cfg.amount === q ? "on" : ""} onClick={() => onCfg({ amount: q })}>
                {fmt(q, { trim: true })}
              </button>
            ))}
          </div>
        </div>

        <MainButton kind={kind} slot={slot} amount={cfg.amount} store={store} fmt={fmt} onClick={onMain} />
      </div>

      {cfg.tab === "auto" && (
        <div className="jr-auto">
          <label className="jr-switch">
            <input type="checkbox" checked={cfg.autoBet} onChange={onAutoBet} />
            <i aria-hidden />
            <span>Auto bet</span>
          </label>
          <div className="jr-autocash">
            <label className="jr-switch">
              <input type="checkbox" checked={cfg.autoCash} disabled={active} onChange={() => onCfg({ autoCash: !cfg.autoCash })} />
              <i aria-hidden />
              <span>Auto cash out at</span>
            </label>
            <span className={`jr-x-input ${cfg.autoCash ? "" : "is-off"}`}>
              <input
                className="tabnum"
                inputMode="decimal"
                aria-label={`Auto cash out multiplier for bet ${idx + 1}`}
                disabled={!cfg.autoCash || active}
                value={cashDraft ?? cfg.autoCashAt.toFixed(2)}
                onChange={(ev) => setCashDraft(ev.target.value)}
                onBlur={commitCash}
                onKeyDown={(ev) => ev.key === "Enter" && (ev.target as HTMLInputElement).blur()}
              />
              <b>x</b>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

function MainButton({
  kind, slot, amount, store, fmt, onClick,
}: {
  kind: "bet" | "cancel" | "cash";
  slot: Slot | null;
  amount: number;
  store: Store;
  fmt: (v: number) => string;
  onClick: () => void;
}) {
  const m = useSyncExternalStore(store.sub, store.get, () => 1);
  if (kind === "cash" && slot) {
    return (
      <button type="button" className="jr-main jr-main-cash" onClick={onClick}>
        <span className="jr-main-l">Cash out</span>
        <span className="jr-main-v tabnum">{fmt(Math.round(slot.stake * m * 100) / 100)}</span>
      </button>
    );
  }
  if (kind === "cancel") {
    return (
      <div className="jr-main-wrap">
        {slot?.status === "queued" && <span className="jr-queued">Waiting for next round</span>}
        <button type="button" className="jr-main jr-main-cancel" onClick={onClick}>
          <span className="jr-main-l">Cancel</span>
        </button>
      </div>
    );
  }
  return (
    <button type="button" className="jr-main jr-main-bet" onClick={onClick}>
      <span className="jr-main-l">Bet</span>
      <span className="jr-main-v tabnum">{fmt(amount)}</span>
    </button>
  );
}

/* =====================================================================
   provably-fair round details
   ===================================================================== */
function RoundDetails({ round, onClose, live }: { round: Round; onClose: () => void; live: boolean }) {
  const [check, setCheck] = useState<null | { hashOk: boolean; crash: number; u: number }>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (live) return;
    let ok = true;
    sha256Hex(round.seed).then((h) => {
      const c = crashFromSeed(round.seed);
      if (ok) setCheck({ hashOk: h === round.hash, crash: c.crash, u: c.u });
    });
    return () => {
      ok = false;
    };
  }, [round, live]);

  useEffect(() => {
    ref.current?.focus();
    const esc = (ev: KeyboardEvent) => ev.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);

  return (
    <div className="jr-modal" role="presentation" onMouseDown={(ev) => ev.target === ev.currentTarget && onClose()}>
      <div className="jr-modal-card" role="dialog" aria-modal="true" aria-labelledby="jr-rd-title" tabIndex={-1} ref={ref}>
        <div className="jr-modal-head">
          <h3 id="jr-rd-title">Round details <small>#{round.id}</small></h3>
          <button type="button" className="jr-x" aria-label="Close" onClick={onClose}>✕</button>
        </div>

        {live ? (
          <>
            <p className="jr-rd-crash"><span>Crash point</span><b>Hidden until the round ends</b></p>
            <dl className="jr-rd">
              <dt>Server seed SHA-256 (published before the round)</dt>
              <dd><code>{round.hash || "…"}</code></dd>
            </dl>
            <p className="jr-rd-note">The seed is revealed when the plane flies away. Hash it with SHA-256 and it must match this value.</p>
          </>
        ) : (
          <>
            <p className="jr-rd-crash">
              <span>Crash point</span>
              <b className={`t-${tierOf(round.crash)}`}>{fmtX(round.crash)}</b>
            </p>
            <dl className="jr-rd">
              <dt>Server seed (revealed)</dt>
              <dd><code>{round.seed}</code></dd>
              <dt>SHA-256 (published before the round)</dt>
              <dd><code>{round.hash}</code></dd>
              <dt>Result</dt>
              <dd>
                u = 0x{round.seed.slice(0, 8)} / 2³² = {round.u.toFixed(8)}
                <br />
                crash = max(1, ⌊0.97 / (1 − u) × 100⌋ / 100) = <b>{fmtX(round.crash)}</b>
              </dd>
            </dl>
            <p className={`jr-rd-verify ${check ? (check.hashOk && check.crash === round.crash ? "ok" : "bad") : ""}`}>
              {!check
                ? "Verifying in your browser…"
                : check.hashOk && check.crash === round.crash
                  ? "✓ Verified in your browser: the hash matches the seed and the seed gives this crash point."
                  : "✗ Verification failed."}
            </p>
          </>
        )}
        <p className="jr-rd-note">3% house edge. The crash point comes only from this seed and never from anyone&apos;s bets.</p>
      </div>
    </div>
  );
}
