"use client";

import { getAlwaysWin } from "@/lib/alwaysWin";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Settings, Volume2, VolumeX, X } from "lucide-react";
import { GameFullscreenLayout } from "../GameFullscreenLayout";
import { niceRound, useWallet } from "../Wallet";
import {
  DEFAULT_MINES, MAX_MINES, MIN_MINES, RTP, TILES, clampMines, fmtMult, gemsLeft, mineRisk, multiplier, placeMines,
  type MinesBet, type MinesRound,
} from "@/lib/mines";
import { playMinesSound, type MinesSound } from "@/lib/minesSound";
import { Bomb } from "./MinesArt";
import MinesControls, { type MainButton, type MinesMode } from "./MinesControls";
import MinesGrid from "./MinesGrid";
import MultiplierLadder from "./MultiplierLadder";

/*
 * Mines game: owns all round state. Money is debited / credited through the shared Casinova
 * wallet (base unit INR, shown in the player's chosen currency), so the header balance,
 * other games and localStorage stay in sync.
 *
 * Round lifecycle (manual):
 *   Start Game → debit bet, place mines (fixed for the round)
 *   → each safe tile raises the multiplier; Cash Out credits bet × multiplier
 *   → a mine loses the bet; Cancel (before the first tile) refunds it.
 */

const PREFS_KEY = "casinova-mines-prefs";
const HISTORY_KEY = "casinova-mines-history";
const HISTORY_MAX = 20;
/** About $1 in the wallet's base unit. Default bet and the −/+ step; min bet is a tenth of it. */
const UNIT_BASE = 85;

type Prefs = { muted: boolean; volume: number; speed: "normal" | "fast" };
const DEFAULT_PREFS: Prefs = { muted: false, volume: 0.7, speed: "normal" };

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/**
 * Space belongs to the focused element when it is a text field or a live button (a keyboard
 * user opening a tile). An opened tile (aria-disabled) does nothing with Space, so the shortcut
 * still works after clicking tiles with the mouse.
 */
const ownsSpace = (el: EventTarget | null) =>
  el instanceof HTMLElement &&
  (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) ||
    (el.tagName === "BUTTON" && el.getAttribute("aria-disabled") !== "true"));

export default function MinesGame() {
  const wallet = useWallet();
  const { currency, toDisplay, toBase, fmt } = wallet;
  const dec = currency.decimals;

  /* ---------- preferences (sound, speed): remembered in localStorage ---------- */
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const prefsLoaded = useRef(false);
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
  const speed = prefs.speed === "fast" ? 0.5 : 1;
  const speedRef = useRef(speed);
  speedRef.current = speed;

  const sound = useCallback((kind: MinesSound, step = 0) => {
    const p = prefsRef.current;
    if (!p.muted) playMinesSound(kind, p.volume, step);
  }, []);

  /* ---------- timers: every delayed UI change goes through here so unmount clears them ---------- */
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const later = useCallback((fn: () => void, ms: number) => {
    const t = setTimeout(() => { timers.current.delete(t); fn(); }, ms);
    timers.current.add(t);
  }, []);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    const set = timers.current;
    return () => {
      mounted.current = false;
      set.forEach(clearTimeout);
      set.clear();
    };
  }, []);

  /* ---------- toast, win popup, shake ---------- */
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const toastId = useRef(0);
  const showToast = useCallback((text: string) => {
    const id = ++toastId.current;
    setToast({ id, text });
    later(() => setToast((t) => (t?.id === id ? null : t)), 1900);
  }, [later]);
  const [popup, setPopup] = useState<{ id: number; win: string; mult: number } | null>(null);
  const [shake, setShake] = useState(false);

  /* ---------- bet amount (in display currency) ---------- */
  const unit = niceRound(toDisplay(UNIT_BASE));
  const minBet = +(unit / 10).toFixed(dec);
  const maxBet = Math.floor(toDisplay(wallet.balance) * 10 ** dec) / 10 ** dec;
  const fmtIn = useCallback((v: number) => String(+v.toFixed(dec)), [dec]);
  const [betDraft, setBetDraft] = useState("1");
  // new currency → reset the bet to that currency's "about $1"
  const unitRef = useRef(unit);
  unitRef.current = unit;
  useEffect(() => setBetDraft(String(+unitRef.current.toPrecision(6))), [currency.code]);
  const bet = parseFloat(betDraft) || 0;
  const clampBet = (v: number) => Math.max(minBet, Math.min(v, Math.max(minBet, maxBet)));
  const commitBet = () => setBetDraft(fmtIn(clampBet(bet)));
  const stepBet = (op: "min" | "minus" | "plus" | "max") => {
    sound("click");
    const next = op === "min" ? minBet : op === "max" ? maxBet : op === "minus" ? bet - unit : bet + unit;
    setBetDraft(fmtIn(clampBet(next)));
  };

  /* ---------- mines + round ---------- */
  const [mines, setMinesState] = useState(DEFAULT_MINES);
  const [round, setRound] = useState<MinesRound | null>(null);
  const roundRef = useRef<MinesRound | null>(null);
  const setR = useCallback((r: MinesRound | null) => { roundRef.current = r; setRound(r); }, []);
  const [revealed, setRevealed] = useState(false);
  const roundId = useRef(0);

  const [mode, setMode] = useState<MinesMode>("manual");
  const [autoPicks, setAutoPicks] = useState<number[]>([]);
  const [autoRunning, setAutoRunning] = useState(false);
  const [autoStopping, setAutoStopping] = useState(false);
  const [autoLeft, setAutoLeft] = useState<number | null>(null);
  const autoStop = useRef(false);
  const [autoCount, setAutoCount] = useState("0");
  const [autoProfit, setAutoProfit] = useState("0");
  const [autoLoss, setAutoLoss] = useState("0");

  const playing = round?.status === "playing";
  const locked = playing || autoRunning;

  const setMines = (m: number) => {
    if (locked) return;
    const next = clampMines(m);
    sound("click");
    setMinesState(next);
    // a finished board belongs to the old mine count: clear it so the board matches the ladder
    if (roundRef.current) { setR(null); setRevealed(false); }
    setAutoPicks((p) => p.slice(0, TILES - next));
  };

  /* ---------- recent bets (persisted) ---------- */
  const [history, setHistory] = useState<MinesBet[]>([]);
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
  const record = useCallback((r: MinesRound, mult: number, payout: number) => {
    setHistory((h) => [{ id: Date.now() + r.id, time: Date.now(), stake: r.stake, mines: r.mines, mult, payout, win: payout > 0 }, ...h].slice(0, HISTORY_MAX));
  }, []);

  /* ---------- round actions ---------- */

  /** Debits the stake and places the mines. Returns the new round, or null if it could not start. */
  const begin = useCallback((auto: boolean): MinesRound | null => {
    if (bet < minBet) { showToast(`Minimum bet is ${currency.symbol}${fmtIn(minBet)}`); return null; }
    const stake = toBase(bet);
    if (!wallet.debit(stake)) { showToast("Insufficient balance"); return null; }
    const r: MinesRound = { id: ++roundId.current, stake, mines, board: placeMines(mines), opened: [], status: "playing", hit: null, auto };
    setR(r);
    setRevealed(false);
    setPopup(null);
    return r;
  }, [bet, minBet, mines, toBase, wallet, showToast, currency.symbol, fmtIn, setR]);

  const cashOut = useCallback((from: MinesRound) => {
    // always settle the live round, never a stale copy: guards double clicks and auto + full-board races
    const r = roundRef.current;
    const k = r?.opened.length ?? 0;
    if (!r || r.id !== from.id || r.status !== "playing" || k === 0) return;
    const mult = multiplier(r.mines, k);
    const payout = Math.round(r.stake * mult * 1e6) / 1e6;
    wallet.credit(payout);
    setR({ ...r, status: "won" });
    setRevealed(true);
    record(r, mult, payout);
    sound("cashout");
    if (!r.auto) {
      const id = r.id;
      setPopup({ id, win: fmt(payout), mult });
      later(() => setPopup((p) => (p?.id === id ? null : p)), 3200);
    }
  }, [wallet, setR, record, sound, fmt, later]);

  /** Opens tile i in round r. Returns the updated round. */
  const open = useCallback((r: MinesRound, i: number): MinesRound => {
    if (r.board[i] && getAlwaysWin()) {
      // "Always win" test mode: move this mine to another unopened safe tile
      const j = r.board.findIndex((m, k) => !m && k !== i && !r.opened.includes(k));
      if (j >= 0) {
        const board = [...r.board];
        board[i] = false;
        board[j] = true;
        r = { ...r, board };
      }
    }
    if (r.board[i]) {
      const lost: MinesRound = { ...r, status: "lost", hit: i };
      setR(lost);
      record(r, 0, 0);
      sound("boom");
      setShake(true);
      later(() => setShake(false), 500 * speedRef.current);
      later(() => roundRef.current?.id === r.id && setRevealed(true), 450 * speedRef.current);
      return lost;
    }
    const next: MinesRound = { ...r, opened: [...r.opened, i] };
    setR(next);
    sound("gem", next.opened.length);
    // every gem found: nothing left to risk, so bank it automatically
    if (next.opened.length === TILES - r.mines) cashOut(next);
    return roundRef.current ?? next;
  }, [setR, record, sound, later, cashOut]);

  const startManual = () => {
    if (begin(false)) sound("click");
  };

  const cancel = () => {
    const r = roundRef.current;
    if (!r || r.status !== "playing" || r.opened.length) return;
    wallet.credit(r.stake, true); // silent refund
    setR(null);
    sound("click");
    showToast("Bet cancelled and refunded");
  };

  const onPick = (i: number) => {
    const r = roundRef.current;
    if (r?.status === "playing") {
      if (!r.auto && !r.opened.includes(i)) open(r, i);
      return;
    }
    if (mode === "manual") {
      showToast("Please press “Start Game”");
      return;
    }
    if (autoRunning) return;
    setPopup(null);
    // Auto mode, idle: toggle the tile in the autobet selection
    if (r) { setR(null); setRevealed(false); }
    setAutoPicks((p) => {
      if (p.includes(i)) return p.filter((x) => x !== i);
      if (p.length >= TILES - mines) {
        showToast(`With ${mines} mines you can pick up to ${TILES - mines} tiles`);
        return p;
      }
      return [...p, i];
    });
    sound("click");
  };

  /* ---------- autobet ---------- */
  const runAuto = async () => {
    const picks = [...autoPicks];
    if (!picks.length) { showToast("Pick at least one tile on the board"); return; }
    const count = parseInt(autoCount) || 0;
    const stopProfit = toBase(parseFloat(autoProfit) || 0);
    const stopLoss = toBase(parseFloat(autoLoss) || 0);
    autoStop.current = false;
    setAutoRunning(true);
    setAutoStopping(false);
    let played = 0;
    let net = 0;
    setAutoLeft(count || null);
    while (!autoStop.current && mounted.current && (!count || played < count)) {
      let r = begin(true);
      if (!r) break;
      sound("click");
      await wait(260 * speedRef.current);
      for (const i of picks) {
        r = open(r, i);
        if (r.status !== "playing") break;
        await wait(170 * speedRef.current);
      }
      // survived every pick (and the board was not fully cleared, which auto-cashes in open())
      if (r.status === "playing") cashOut(r);
      const payout = r.status === "lost" ? 0 : Math.round(r.stake * multiplier(r.mines, r.opened.length) * 1e6) / 1e6;
      net += payout - r.stake;
      played++;
      if (count) setAutoLeft(count - played);
      if (stopProfit > 0 && net >= stopProfit) { showToast("Stop on profit reached"); break; }
      if (stopLoss > 0 && -net >= stopLoss) { showToast("Stop on loss reached"); break; }
      await wait(900 * speedRef.current);
    }
    if (!mounted.current) return;
    setAutoRunning(false);
    setAutoStopping(false);
    setAutoLeft(null);
  };

  // leaving the page mid-autobet: stop after the current round
  useEffect(() => () => { autoStop.current = true; }, []);

  // leaving the page mid-round: refund an untouched bet, otherwise bank what was won so far
  const creditRef = useRef(wallet.credit);
  creditRef.current = wallet.credit;
  useEffect(() => () => {
    const r = roundRef.current;
    if (!r || r.status !== "playing" || r.auto) return;
    creditRef.current(r.opened.length ? r.stake * multiplier(r.mines, r.opened.length) : r.stake, true);
  }, []);

  /* ---------- main button ---------- */
  let main: MainButton;
  if (mode === "auto") {
    main = autoRunning
      ? { label: autoStopping ? "Stopping…" : "Stop Autobet", kind: "stop", disabled: autoStopping,
          onClick: () => { autoStop.current = true; setAutoStopping(true); } }
      : { label: "Start Autobet", kind: "start", disabled: !autoPicks.length, onClick: () => void runAuto() };
  } else if (playing && round!.opened.length) {
    const r = round!;
    main = { label: "Cash Out", kind: "cashout", sub: fmt(r.stake * multiplier(r.mines, r.opened.length)), onClick: () => roundRef.current && cashOut(roundRef.current) };
  } else if (playing) {
    main = { label: "Cancel", kind: "cancel", onClick: cancel };
  } else {
    main = { label: "Start Game", kind: "start", onClick: startManual };
  }
  const mainRef = useRef(main);
  mainRef.current = main;

  // Space = Start / Cash Out (manual mode). Focused buttons and inputs keep their own Space.
  const settingsOpenRef = useRef(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (mode !== "manual" || e.code !== "Space" || e.repeat || ownsSpace(e.target) || settingsOpenRef.current) return;
      const m = mainRef.current;
      if ((m.kind !== "start" && m.kind !== "cashout") || m.disabled) return;
      e.preventDefault(); // no page scroll
      m.onClick();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode]);

  /* ---------- derived display values ---------- */
  const shownMines = round?.mines ?? mines;
  const openedCount = round?.opened.length ?? 0;
  const nextPayout = playing && !round!.auto && openedCount < TILES - shownMines
    ? fmt(round!.stake * multiplier(shownMines, openedCount + 1)) : null;
  const autoSummary = autoPicks.length
    ? `${fmtMult(multiplier(mines, autoPicks.length))} · win ${currency.symbol}${fmtIn(bet * multiplier(mines, autoPicks.length))}`
    : null;

  const [settingsOpen, setSettingsOpen] = useState(false);
  settingsOpenRef.current = settingsOpen;

  return (
    <GameFullscreenLayout className="mines-fullscreen">
      <div className="mn" style={{ ["--mn-speed" as string]: speed }}>
        {/* ---------- top bar ---------- */}
        <header className="mn-top">
          <Link href="/" className="mn-icon-btn" aria-label="Back to lobby"><ArrowLeft size={18} aria-hidden /></Link>
          <h1 className="mn-logo">
            <Bomb className="mn-logo-ic" spark="neon" />
            <span>MINES</span>
          </h1>
          <div className="mn-top-r">
            <span className="mn-balance">
              <span>Balance:</span>
              <b className="tabnum">{fmt(wallet.balance)}</b>
            </span>
            <button type="button" className="mn-icon-btn" aria-pressed={!prefs.muted}
              aria-label={prefs.muted ? "Turn sound on" : "Turn sound off"}
              onClick={() => setPrefs((p) => ({ ...p, muted: !p.muted }))}>
              {prefs.muted ? <VolumeX size={18} aria-hidden /> : <Volume2 size={18} aria-hidden />}
            </button>
            <button type="button" className="mn-icon-btn" aria-label="Settings" aria-haspopup="dialog" onClick={() => setSettingsOpen(true)}>
              <Settings size={18} aria-hidden />
            </button>
          </div>
        </header>

        <div className="mn-body">
          <aside className={`mn-side ${locked ? "is-locked" : ""}`} aria-label="Bet controls">
            <MinesControls
              mode={mode}
              onMode={(m) => { if (!locked) { setMode(m); setPopup(null); sound("click"); } }}
              locked={locked}
              symbol={currency.symbol}
              bet={betDraft}
              onBet={setBetDraft}
              onBetCommit={commitBet}
              onBetStep={stepBet}
              mines={mines}
              onMines={setMines}
              main={main}
              details={{ gems: gemsLeft(shownMines, openedCount), risk: mineRisk(shownMines, openedCount), opened: openedCount }}
              auto={{
                count: autoCount, profit: autoProfit, loss: autoLoss,
                onCount: setAutoCount, onProfit: setAutoProfit, onLoss: setAutoLoss,
                onCommit: () => {
                  setAutoCount(String(parseInt(autoCount) || 0));
                  setAutoProfit(fmtIn(parseFloat(autoProfit) || 0));
                  setAutoLoss(fmtIn(parseFloat(autoLoss) || 0));
                },
                picks: autoPicks.length, summary: autoSummary, left: autoLeft,
              }}
            />
          </aside>

          <section className="mn-play" aria-label="Mines board">
            <MultiplierLadder mines={shownMines} step={openedCount} target={mode === "auto" && !locked ? autoPicks.length : 0} />
            <MinesGrid
              round={round}
              revealed={revealed}
              autoPicks={mode === "auto" ? autoPicks : []}
              nextPayout={nextPayout}
              onPick={onPick}
              toast={toast}
              popup={popup}
              onClosePopup={() => setPopup(null)}
              shake={shake}
            />
          </section>
        </div>

        <RecentBets history={history} fmt={fmt} onClear={() => setHistory([])} />

        {settingsOpen && (
          <SettingsModal prefs={prefs} onChange={(p) => setPrefs((x) => ({ ...x, ...p }))} onClose={() => setSettingsOpen(false)} />
        )}
      </div>
    </GameFullscreenLayout>
  );
}

/* ================= recent bets ================= */

function RecentBets({ history, fmt, onClear }: { history: MinesBet[]; fmt: (v: number) => string; onClear: () => void }) {
  return (
    <section className="mn-history" aria-label="Recent bets">
      <div className="mn-history-head">
        <h2>Recent bets</h2>
        {history.length > 0 && <button type="button" className="mn-link" onClick={onClear}>Clear</button>}
      </div>
      <div className="mn-table-wrap">
        <table className="mn-table">
          <thead>
            <tr><th>Time</th><th>Bet</th><th>Mines</th><th>Multiplier</th><th>Payout</th><th>Result</th></tr>
          </thead>
          <tbody>
            {history.map((b) => (
              <tr key={b.id}>
                <td>{new Date(b.time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</td>
                <td className="tabnum">{fmt(b.stake)}</td>
                <td className="tabnum">{b.mines}</td>
                <td className="tabnum">{b.win ? fmtMult(b.mult) : "–"}</td>
                <td className={`tabnum ${b.win ? "mn-win" : "mn-loss"}`}>{b.win ? `+${fmt(b.payout)}` : `-${fmt(b.stake)}`}</td>
                <td><span className={`mn-badge ${b.win ? "win" : "loss"}`}>{b.win ? "Win" : "Loss"}</span></td>
              </tr>
            ))}
            {!history.length && (
              <tr><td colSpan={6} className="mn-empty">Your last {HISTORY_MAX} rounds will show here.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* ================= settings modal ================= */

function SettingsModal({ prefs, onChange, onClose }: { prefs: Prefs; onChange: (p: Partial<Prefs>) => void; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); onClose(); }
      if (e.key !== "Tab" || !boxRef.current) return;
      // keep focus inside the dialog
      const f = boxRef.current.querySelectorAll<HTMLElement>("button, input");
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      prev?.focus?.({ preventScroll: true });
    };
  }, [onClose]);

  return (
    <div className="mn-modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={boxRef} className="mn-modal" role="dialog" aria-modal="true" aria-labelledby="mn-set-title">
        <div className="mn-modal-head">
          <h2 id="mn-set-title">Settings</h2>
          <button ref={closeRef} type="button" className="mn-icon-btn" aria-label="Close settings" onClick={onClose}><X size={18} aria-hidden /></button>
        </div>

        <div className="mn-set-row">
          <span id="mn-speed-l">Animation speed</span>
          <div className="mn-seg" role="radiogroup" aria-labelledby="mn-speed-l">
            {(["normal", "fast"] as const).map((s) => (
              <button key={s} type="button" role="radio" aria-checked={prefs.speed === s} className={prefs.speed === s ? "on" : ""} onClick={() => onChange({ speed: s })}>
                {s === "normal" ? "Normal" : "Fast"}
              </button>
            ))}
          </div>
        </div>

        <div className="mn-set-row">
          <label htmlFor="mn-vol">Sound volume</label>
          <div className="mn-vol">
            <input id="mn-vol" type="range" min={0} max={100} value={Math.round(prefs.volume * 100)}
              onChange={(e) => onChange({ volume: +e.target.value / 100, muted: +e.target.value === 0 })}
              onPointerUp={() => playMinesSound("gem", prefs.volume)} />
            <span className="tabnum">{Math.round(prefs.volume * 100)}%</span>
          </div>
        </div>

        <div className="mn-rules">
          <h3>How to play</h3>
          <ol>
            <li>Set your bet and choose how many mines (1–24) hide among the 25 tiles.</li>
            <li>Press <b>Start Game</b> (or Space). The mines are placed and stay fixed for the round.</li>
            <li>Open tiles one by one. Every gem raises your multiplier; the ladder shows what comes next.</li>
            <li>Hit <b>Cash Out</b> at any time to win bet × multiplier. Hit a mine and the bet is lost.</li>
            <li>More mines means higher multipliers and more risk. Return to player is {Math.round(RTP * 100)}%.</li>
            <li><b>Auto</b>: pick tiles on the board, set the number of bets and stop limits, then start autobet.</li>
          </ol>
          <p className="mn-rules-note">Mines: {MIN_MINES}–{MAX_MINES} · Positions come from your browser&apos;s secure random generator.</p>
        </div>
      </div>
    </div>
  );
}
