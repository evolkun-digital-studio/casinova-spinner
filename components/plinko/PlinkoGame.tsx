"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, CircleHelp, Settings, Volume2, VolumeX, X } from "lucide-react";
import AnimatedNumber from "../AnimatedNumber";
import { GameFullscreenLayout, GameFullscreenToggle } from "../GameFullscreenLayout";
import { niceRound, shortAmount, useWallet } from "../Wallet";
import { getAlwaysWin, setAlwaysWin, useAlwaysWin } from "@/lib/alwaysWin";
import { BIG_WIN, rollBucket, rollPath, rollWinningPath } from "@/lib/plinko/game";
import { playBigWin, playLand, playTick } from "@/lib/plinko/sound";
import { MAX_ROWS, MIN_ROWS, RISKS, fmtX, rtp, rtpReport, table, type Risk } from "@/lib/plinko/tables";
import BetHistory, { type PlinkoBet } from "./BetHistory";
import PlinkoBoard, { type PlinkoBoardHandle } from "./PlinkoBoard";
import PlinkoControls, { type AutoSettings } from "./PlinkoControls";
import RowsSelector from "./RowsSelector";

/*
 * Plinko game: owns bets, balls in flight, auto play, history and preferences.
 * Money goes through the shared Casinova wallet (base unit INR, shown in the player's
 * currency). A ball's outcome is rolled and its stake debited the moment it is dropped;
 * the payout is credited when the animation lands it in the bucket.
 */

const PREFS_KEY = "casinova-plinko-prefs";
const HISTORY_KEY = "casinova-plinko-history";
const HISTORY_MAX = 50;
const ALL_MAX = 30;
/** About $1 in the wallet's base unit: default bet, −/+ step and chip unit. */
const UNIT_BASE = 85;
const MAX_IN_FLIGHT = 80;
const DURATION = { normal: 2600, fast: 1600 } as const;
const AUTO_GAP = { slow: 900, normal: 450, fast: 200 } as const;
const CHIP_STEPS = [1, 5, 10, 25, 50, 100];
const FAKE_USERS = ["neonwolf", "luckyLuna", "r0ll3r", "kingkash", "stakeQueen", "bigballer", "mira_88", "ozzy", "jetsetter", "pegmaster", "dropz", "viktor7"];

type Prefs = { muted: boolean; volume: number; ballSpeed: "normal" | "fast" };
const DEFAULT_PREFS: Prefs = { muted: false, volume: 0.6, ballSpeed: "normal" };

let rtpLogged = false;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/**
 * Space belongs to text fields and to buttons focused from the keyboard (they press themselves).
 * A button that only has focus because it was clicked with the mouse does not keep Space.
 */
const ownsSpace = (el: EventTarget | null) =>
  el instanceof HTMLElement &&
  (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || (el.tagName === "BUTTON" && el.matches(":focus-visible")));

export default function PlinkoGame() {
  const wallet = useWallet();
  const { currency, toDisplay, toBase, fmt } = wallet;
  const dec = currency.decimals;

  // RTP check for every table, once, in development only
  useEffect(() => {
    if (process.env.NODE_ENV === "production" || rtpLogged) return;
    rtpLogged = true;
    console.info("[Plinko] RTP per table (target 97–99%)");
    console.table(rtpReport());
  }, []);

  /* ---------- preferences ---------- */
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const prefsLoaded = useRef(false);
  const alwaysWin = useAlwaysWin();
  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "null");
      if (p && typeof p === "object") setPrefs({ ...DEFAULT_PREFS, ...p });
    } catch {}
    prefsLoaded.current = true;
  }, []);
  useEffect(() => {
    if (!prefsLoaded.current) return;
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch {}
  }, [prefs]);
  const vol = () => (prefsRef.current.muted ? 0 : prefsRef.current.volume);

  /* ---------- toast + shake ---------- */
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const toastId = useRef(0);
  const showToast = useCallback((text: string) => {
    const id = ++toastId.current;
    setToast({ id, text });
    setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 1900);
  }, []);
  const [shake, setShake] = useState(false);

  /* ---------- board settings ---------- */
  const [rows, setRows] = useState(12);
  const [risk, setRisk] = useState<Risk>("medium");
  const mults = useMemo(() => table(rows, risk), [rows, risk]);
  const setup = useRef({ rows, risk });
  setup.current = { rows, risk };

  /* ---------- bet amount (display currency) ---------- */
  const unit = niceRound(toDisplay(UNIT_BASE));
  const minBet = +(unit / 10).toFixed(dec);
  const maxBet = Math.floor(toDisplay(wallet.balance) * 10 ** dec) / 10 ** dec;
  const fmtIn = useCallback((v: number) => String(+v.toFixed(dec)), [dec]);
  const [betDraft, setBetDraft] = useState("1");
  const unitRef = useRef(unit);
  unitRef.current = unit;
  useEffect(() => setBetDraft(String(+unitRef.current.toPrecision(6))), [currency.code]);
  const bet = parseFloat(betDraft) || 0;
  const betRef = useRef(bet);
  betRef.current = bet;
  const clampBet = (v: number) => Math.max(minBet, Math.min(v, Math.max(minBet, maxBet)));
  const setBet = (v: number) => setBetDraft(fmtIn(clampBet(v)));
  const chips = CHIP_STEPS.map((m) => {
    const value = +(unit * m).toPrecision(6);
    return { value, label: `${currency.symbol}${shortAmount(value)}` };
  });

  /* ---------- history ---------- */
  const [history, setHistory] = useState<PlinkoBet[]>([]);
  const historyLoaded = useRef(false);
  useEffect(() => {
    try {
      const h = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]");
      if (Array.isArray(h)) setHistory(h.slice(0, HISTORY_MAX));
    } catch {}
    historyLoaded.current = true;
  }, []);
  useEffect(() => {
    if (!historyLoaded.current) return;
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history)); } catch {}
  }, [history]);

  // simulated "All Bets" feed (demo only)
  const [allBets, setAllBets] = useState<PlinkoBet[]>([]);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    let id = 0;
    const tick = () => {
      const n = MIN_ROWS + Math.floor(Math.random() * (MAX_ROWS - MIN_ROWS + 1));
      const r = RISKS[Math.floor(Math.random() * 3)];
      const mult = table(n, r)[rollBucket(n)];
      const stake = UNIT_BASE * CHIP_STEPS[Math.floor(Math.random() ** 2 * CHIP_STEPS.length)];
      const user = FAKE_USERS[Math.floor(Math.random() * FAKE_USERS.length)];
      setAllBets((a) => [{ id: ++id, time: Date.now(), stake, mult, payout: stake * mult, user }, ...a].slice(0, ALL_MAX));
      t = setTimeout(tick, 500 + Math.random() * 1300);
    };
    t = setTimeout(tick, 400);
    return () => clearTimeout(t);
  }, []);

  /* ---------- balls in flight ---------- */
  const board = useRef<PlinkoBoardHandle>(null);
  const pending = useRef(new Map<number, { stake: number; mult: number; payout: number; auto: boolean }>());
  const ballId = useRef(0);
  const [inFlight, setInFlight] = useState(0);
  const [last, setLast] = useState<{ mult: number; payout: number } | null>(null);
  const [countUp, setCountUp] = useState(false);

  /* ---------- auto play ---------- */
  const [auto, setAuto] = useState<AutoSettings>({ count: 25, profit: "0", loss: "0", speed: "normal" });
  const [autoOpen, setAutoOpen] = useState(false);
  const [autoRunning, setAutoRunning] = useState(false);
  const [autoDone, setAutoDone] = useState(0);
  const autoStop = useRef(false);
  const autoNet = useRef(0);
  const autoLimits = useRef({ profit: 0, loss: 0 });
  const mounted = useRef(true);

  /** Drops one ball. Returns false if it could not (balance, limits). */
  const drop = useCallback((isAuto: boolean): boolean => {
    if (pending.current.size >= MAX_IN_FLIGHT) { showToast("Let some balls land first"); return false; }
    const b = betRef.current;
    if (b < minBet) { showToast(`Minimum bet is ${currency.symbol}${fmtIn(minBet)}`); return false; }
    const stake = toBase(b);
    if (!wallet.debit(stake)) {
      setShake(true);
      setTimeout(() => setShake(false), 450);
      showToast("Insufficient balance");
      return false;
    }
    const { rows: n, risk: r } = setup.current;
    const mults = table(n, r);
    // outcome decided here, before any animation ("Always win" test mode only picks winning buckets)
    const { path, bucket } = getAlwaysWin() ? rollWinningPath(n, mults) : rollPath(n);
    const mult = mults[bucket];
    const payout = Math.round(stake * mult * 1e6) / 1e6;
    const id = ++ballId.current;
    pending.current.set(id, { stake, mult, payout, auto: isAuto });
    setInFlight(pending.current.size);
    board.current?.drop({ id, path, bucket, label: `+${fmt(payout)}`, win: mult >= 1, big: mult >= BIG_WIN });
    return true;
  }, [minBet, toBase, wallet, fmt, showToast, currency.symbol, fmtIn]);

  const onLand = useCallback((id: number) => {
    const p = pending.current.get(id);
    if (!p) return;
    pending.current.delete(id);
    setInFlight(pending.current.size);
    // only 2x+ wins float "+" in the header, so a stream of small results stays readable
    if (p.payout > 0) wallet.credit(p.payout, p.mult < 2);
    const big = p.mult >= BIG_WIN;
    if (big) {
      playBigWin(vol());
      setCountUp(true);
      setTimeout(() => setCountUp(false), 2400);
    } else playLand(vol(), p.mult);
    setLast({ mult: p.mult, payout: p.payout });
    setHistory((h) => [{ id: Date.now() * 100 + (id % 100), time: Date.now(), stake: p.stake, mult: p.mult, payout: p.payout }, ...h].slice(0, HISTORY_MAX));
    if (p.auto) {
      autoNet.current += p.payout - p.stake;
      const { profit, loss } = autoLimits.current;
      if (!autoStop.current && profit > 0 && autoNet.current >= profit) { autoStop.current = true; showToast("Stop on profit reached"); }
      if (!autoStop.current && loss > 0 && -autoNet.current >= loss) { autoStop.current = true; showToast("Stop on loss reached"); }
    }
  }, [wallet, showToast]); // eslint-disable-line react-hooks/exhaustive-deps

  const onPeg = useCallback((row: number) => playTick(vol(), row, setup.current.rows), []); // eslint-disable-line react-hooks/exhaustive-deps

  const runAuto = async () => {
    autoStop.current = false;
    autoNet.current = 0;
    autoLimits.current = { profit: toBase(parseFloat(auto.profit) || 0), loss: toBase(parseFloat(auto.loss) || 0) };
    setAutoRunning(true);
    setAutoDone(0);
    let dropped = 0;
    while (mounted.current && !autoStop.current && (!auto.count || dropped < auto.count)) {
      if (!drop(true)) break;
      dropped++;
      setAutoDone(dropped);
      await wait(AUTO_GAP[auto.speed]);
    }
    if (!mounted.current) return;
    setAutoRunning(false);
  };

  // leaving the page: stop auto play and pay out every ball still falling (results are already decided)
  const creditRef = useRef(wallet.credit);
  creditRef.current = wallet.credit;
  useEffect(() => {
    mounted.current = true;
    const map = pending.current;
    return () => {
      mounted.current = false;
      autoStop.current = true;
      map.forEach((p) => p.payout > 0 && creditRef.current(p.payout, true));
      map.clear();
    };
  }, []);

  const locked = inFlight > 0 || autoRunning;

  /* ---------- keyboard: Space = drop ---------- */
  const [modal, setModal] = useState<"help" | "settings" | null>(null);
  const keyState = useRef({ modal, autoRunning, drop });
  keyState.current = { modal, autoRunning, drop };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" || ownsSpace(e.target)) return;
      const s = keyState.current;
      if (s.modal || s.autoRunning) return;
      e.preventDefault();
      // a mouse-focused button would otherwise click itself on keyup
      if (e.target instanceof HTMLButtonElement) e.target.blur();
      s.drop(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* ---------- mobile: history collapses into a tab ---------- */
  const histRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const q = window.matchMedia("(max-width: 900px)");
    const sync = () => { if (histRef.current) histRef.current.open = !q.matches; };
    sync();
    q.addEventListener("change", sync);
    return () => q.removeEventListener("change", sync);
  }, []);

  const status = last
    ? `x${+last.mult.toFixed(2)} — ${last.mult >= 1 ? `You won ${fmt(last.payout)}` : `${fmt(last.payout)} returned`}`
    : "Place your bet";

  return (
    <GameFullscreenLayout className="plinko-fullscreen">
      <div className="mn pk">
        {/* ---------- top bar ---------- */}
        <header className="mn-top">
          <Link href="/" className="mn-icon-btn" aria-label="Back to lobby"><ArrowLeft size={18} aria-hidden /></Link>
          <h1 className="mn-logo">
            <svg viewBox="0 0 32 32" className="mn-logo-ic" aria-hidden>
              <defs>
                <radialGradient id="pk-logo-ball" cx="35%" cy="35%" r="70%">
                  <stop offset="0" stopColor="#f4ffe0" /><stop offset=".5" stopColor="#a6ff4d" /><stop offset="1" stopColor="#22b34a" />
                </radialGradient>
              </defs>
              <circle cx="16" cy="16" r="11" fill="url(#pk-logo-ball)" />
            </svg>
            <span>PLINKO</span>
          </h1>
          <div className="mn-top-r">
            <span className={`mn-balance ${countUp ? "pk-balance-win" : ""}`}>
              <span>Balance:</span>
              <b>
                <AnimatedNumber value={toDisplay(wallet.balance)} duration={countUp ? 2000 : 300}
                  format={(v) => wallet.fmtDisplay(v)} />
              </b>
            </span>
            <button type="button" className="mn-icon-btn" aria-pressed={!prefs.muted}
              aria-label={prefs.muted ? "Turn sound on" : "Turn sound off"}
              onClick={() => setPrefs((p) => ({ ...p, muted: !p.muted }))}>
              {prefs.muted ? <VolumeX size={18} aria-hidden /> : <Volume2 size={18} aria-hidden />}
            </button>
            <button type="button" className="mn-icon-btn" aria-label="How to play" aria-haspopup="dialog" onClick={() => setModal("help")}>
              <CircleHelp size={18} aria-hidden />
            </button>
            <button type="button" className="mn-icon-btn" aria-label="Settings" aria-haspopup="dialog" onClick={() => setModal("settings")}>
              <Settings size={18} aria-hidden />
            </button>
          </div>
        </header>

        <div className="pk-body">
          {/* left: history (a collapsible tab on mobile) */}
          <details ref={histRef} className="pk-side" open>
            <summary>Bet history</summary>
            <BetHistory mine={history} all={allBets} fmt={fmt} onClear={() => setHistory([])} />
          </details>

          {/* centre: board */}
          <section className="pk-main" aria-label="Plinko board">
            <div className="pk-board">
              {toast && <div key={toast.id} className="mn-toast" role="status">{toast.text}</div>}
              <PlinkoBoard ref={board} rows={rows} multipliers={mults} duration={DURATION[prefs.ballSpeed]} onPeg={onPeg} onLand={onLand} />
              <div className="mn-fs"><GameFullscreenToggle /></div>
            </div>
            <p className={`pk-status tabnum ${last && last.mult >= 1 ? "is-win" : ""}`} aria-live="polite">
              {status}
              {inFlight > 0 && <small> · {inFlight} {inFlight === 1 ? "ball" : "balls"} falling</small>}
            </p>
          </section>

          {/* right: rows */}
          <RowsSelector rows={rows} onRows={(r) => !locked && setRows(r)} disabled={locked} />

          {/* bottom: controls */}
          <PlinkoControls
            risk={risk}
            onRisk={(r) => !locked && setRisk(r)}
            riskLocked={locked}
            onPlay={() => drop(false)}
            symbol={currency.symbol}
            bet={betDraft}
            onBet={setBetDraft}
            onBetCommit={() => setBet(bet)}
            onBetOp={(op) => setBet(op === "minus" ? bet - unit : op === "plus" ? bet + unit : op === "half" ? bet / 2 : op === "double" ? bet * 2 : maxBet)}
            chips={chips}
            onChip={setBet}
            shake={shake}
            auto={auto}
            onAuto={(a) => setAuto((x) => ({ ...x, ...a }))}
            autoOpen={autoOpen}
            autoRunning={autoRunning}
            autoProgress={`${autoDone} / ${auto.count || "∞"}`}
            onAutoButton={() => (autoRunning ? (autoStop.current = true) : setAutoOpen((o) => !o))}
            onAutoStart={() => void runAuto()}
          />
        </div>

        {modal === "help" && (
          <Modal title="How to play Plinko" onClose={() => setModal(null)}>
            <div className="mn-rules">
              <ol>
                <li>Set your bet, pick <b>rows</b> (8–16) and a <b>risk level</b>, then press <b>Play</b> or Space. Each ball costs one bet.</li>
                <li>The ball bounces off one peg per row, going left or right with equal chance, and lands in a bucket.</li>
                <li>You win <b>bet × the bucket&apos;s multiplier</b>. Middle buckets are hit most often and pay least; edge buckets are rare and pay most.</li>
                <li><b>More rows</b> spread the results wider, so the edges pay more. <b>Higher risk</b> makes the middle pay less and the edges pay much more.</li>
                <li>Drop as many balls as you like; several can fall at once. <b>Auto</b> drops a set number for you and can stop on a profit or loss.</li>
              </ol>
              <p className="mn-rules-note">
                Return to player for these settings ({rows} rows, {risk}): {(rtp(rows, risk) * 100).toFixed(2)}%.
                Every table is 98.4–99%. Results come from your browser&apos;s secure random generator.
              </p>
            </div>
          </Modal>
        )}
        {modal === "settings" && (
          <Modal title="Settings" onClose={() => setModal(null)}>
            <div className="mn-set-row">
              <span id="pk-aw-l">
                Always win <small className="pk-set-note">Test mode: every round pays more than the bet, in all games</small>
              </span>
              <button type="button" role="switch" aria-checked={alwaysWin} aria-labelledby="pk-aw-l"
                className={`pk-switch ${alwaysWin ? "on" : ""}`}
                onClick={() => setAlwaysWin(!alwaysWin)}><i /></button>
            </div>
            <div className="mn-set-row">
              <span id="pk-bs-l">Ball speed</span>
              <div className="mn-seg" role="radiogroup" aria-labelledby="pk-bs-l">
                {(["normal", "fast"] as const).map((s) => (
                  <button key={s} type="button" role="radio" aria-checked={prefs.ballSpeed === s} className={prefs.ballSpeed === s ? "on" : ""}
                    onClick={() => setPrefs((p) => ({ ...p, ballSpeed: s }))}>{s === "normal" ? "Normal" : "Fast"}</button>
                ))}
              </div>
            </div>
            <div className="mn-set-row">
              <label htmlFor="pk-vol">Sound volume</label>
              <div className="mn-vol">
                <input id="pk-vol" type="range" min={0} max={100} value={Math.round(prefs.volume * 100)}
                  onChange={(e) => setPrefs((p) => ({ ...p, volume: +e.target.value / 100, muted: +e.target.value === 0 }))}
                  onPointerUp={() => playLand(prefsRef.current.volume, 2)} />
                <span className="tabnum">{Math.round(prefs.volume * 100)}%</span>
              </div>
            </div>
          </Modal>
        )}
      </div>
    </GameFullscreenLayout>
  );
}

/** Accessible dialog in the shared Casinova game style (focus trap, Esc, backdrop click). */
function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // runs once per open: the parent re-renders often (live feed), which must not move focus
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); onCloseRef.current(); }
      if (e.key !== "Tab" || !box.current) return;
      const f = box.current.querySelectorAll<HTMLElement>("button, input");
      const first = f[0], lastEl = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      prev?.focus?.({ preventScroll: true });
    };
  }, []);
  return (
    <div className="mn-modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} className="mn-modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="mn-modal-head">
          <h2>{title}</h2>
          <button ref={close} type="button" className="mn-icon-btn" aria-label="Close" onClick={onClose}><X size={18} aria-hidden /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
