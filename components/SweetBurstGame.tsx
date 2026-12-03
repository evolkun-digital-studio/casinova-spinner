"use client";

import { getAlwaysWin } from "@/lib/alwaysWin";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AnimatedNumber from "./AnimatedNumber";
import { GameFullscreenLayout, GameFullscreenToggle } from "./GameFullscreenLayout";
import CandyArt from "./CandyArt";
import Chip, { chipTierValue } from "./Chip";
import { shortAmount, useWallet } from "./Wallet";
import { COLS, MAX_WIN_X, MIN_MATCH, MULT, MULT_VALUES, ROWS, SYMBOLS, createIds, playSpin, randomGrid, simulate, type Grid } from "@/lib/candy";
import { mulberry32 } from "@/lib/roulette";

/* ---------- config ---------- */
/** bet ladder in base currency (INR) */
const BETS = [10, 20, 50, 100, 200, 500, 1000];
const AUTO_SPINS = 10;
const INSUFFICIENT = "Insufficient balance. Tap Deposit to top up";

/** animation timings (ms) at normal speed; turbo halves them */
const T = {
  clear: 300,
  dropCol: 70, // column stagger on a fresh drop
  dropRow: 35,
  drop: 520,
  settle: 160,
  glow: 720,
  pop: 400,
  fall: 420,
  fallCol: 30,
  mult: 1400,
  countSweet: 1400,
  countBig: 2600,
  countMega: 3600,
  hold: 800,
};

const NAMES = [
  "Mohammed", "Ahmed", "Khalid", "Saeed", "Rashid", "Hamad", "Sultan", "Khalifa", "Zayed", "Mansour",
  "Fatima", "Aisha", "Maryam", "Shamma", "Moza", "Latifa", "Hessa", "Maitha", "Alia", "Salama",
];
const FEED_X = [20, 22, 25, 28, 30, 35, 40, 45, 52, 60, 75, 88, 104, 120, 150, 210, 260, 340, 480, 750];

type Fx = "" | "win" | "pop" | "mhit";
type View = { id: number; s: number; m: number; c: number; r: number; from?: number; delay: number; fx: Fx };
type Tier = "sweet" | "big" | "mega";
type FeedItem = { id: number; name: string; bet: number; x: number; you?: boolean };

const symKey = (s: number) => (s === MULT ? "mult" : SYMBOLS[s].key);
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const ABORT = Symbol("abort");

/** grid → absolutely-positioned candy views */
function toViews(grid: Grid, enter: "all" | Set<number> | null, speed: number): View[] {
  const out: View[] = [];
  grid.forEach((col, c) => {
    const fresh = enter === "all" ? ROWS : enter ? col.filter((x) => enter.has(x.id)).length : 0;
    col.forEach((cell, r) => {
      const isNew = enter === "all" || (enter instanceof Set && enter.has(cell.id));
      const delay =
        enter === "all"
          ? (c * T.dropCol + (ROWS - 1 - r) * T.dropRow) * speed
          : c * T.fallCol * speed;
      out.push({
        id: cell.id, s: cell.s, m: cell.m, c, r, fx: "",
        delay,
        from: isNew ? (enter === "all" ? r - ROWS - 1 : r - fresh) : undefined,
      });
    });
  });
  // stable DOM order (new ids are always larger, so they append)
  return out.sort((a, b) => a.id - b.id);
}

function initialViews() {
  // deterministic so server and client markup match
  const grid = randomGrid(mulberry32(11), createIds(1));
  return toViews(grid, null, 1);
}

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

/* ---------- confetti ---------- */
function Confetti({ count }: { count: number }) {
  const bits = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        i,
        left: Math.random() * 100,
        delay: Math.random() * 900,
        dur: 1600 + Math.random() * 1400,
        rot: Math.round(Math.random() * 720 - 360),
        drift: Math.round(Math.random() * 120 - 60),
        color: pick(["#7dff3a", "#ff5fb4", "#ffd84d", "#3fb8ff", "#a35cff", "#ff4d6d", "#ffffff"]),
        round: Math.random() < 0.3,
      })),
    [count]
  );
  return (
    <div className="sb-confetti" aria-hidden>
      {bits.map((b) => (
        <i
          key={b.i}
          className={b.round ? "round" : ""}
          style={{
            left: `${b.left}%`,
            background: b.color,
            animationDelay: `${b.delay}ms`,
            animationDuration: `${b.dur}ms`,
            ["--rot" as string]: `${b.rot}deg`,
            ["--drift" as string]: `${b.drift}px`,
          }}
        />
      ))}
    </div>
  );
}

/* ---------- main ---------- */
export default function SweetBurstGame() {
  const wallet = useWallet();
  const reduced = usePrefersReducedMotion();

  const [views, setViews] = useState<View[]>(initialViews);
  const [clearing, setClearing] = useState(false);
  const [betIdx, setBetIdx] = useState(3);
  const [busy, setBusy] = useState(false);
  const [autoLeft, setAutoLeft] = useState(0);
  const [turbo, setTurbo] = useState(false);
  const [info, setInfo] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [spinWin, setSpinWin] = useState(0);
  const [status, setStatus] = useState("Match 8+ candies anywhere to win");
  const [tag, setTag] = useState<{ id: number; text: string } | null>(null);
  const [mult, setMult] = useState<{ id: number; sum: number } | null>(null);
  const [panel, setPanel] = useState<{ id: number; amount: number; tier: Tier; x: number; dur: number } | null>(null);
  const [players, setPlayers] = useState(2630);
  const [feed, setFeed] = useState<FeedItem[]>([]);

  const walletRef = useRef(wallet);
  walletRef.current = wallet;
  const alive = useRef(true);
  const busyRef = useRef(false);
  const autoStop = useRef(false);
  const pending = useRef(0); // won but not yet credited (credited on unmount if we navigate away mid-spin)
  const ids = useRef(createIds(1000));
  const fxId = useRef(1);
  const feedId = useRef(1);
  const toastT = useRef<ReturnType<typeof setTimeout>>(undefined);
  const speedRef = useRef(1);
  speedRef.current = (turbo ? 0.5 : 1) * (reduced ? 0.4 : 1);
  const betRef = useRef(BETS[betIdx]);
  betRef.current = BETS[betIdx];

  const bet = BETS[betIdx];
  const speed = speedRef.current;

  const flash = useCallback((m: string) => {
    setToast(m);
    clearTimeout(toastT.current);
    toastT.current = setTimeout(() => setToast(null), 2200);
  }, []);

  /** sleep scaled by turbo / reduced motion; aborts the spin if we unmounted */
  const wait = useCallback(async (ms: number) => {
    await sleep(ms * speedRef.current);
    if (!alive.current) throw ABORT;
  }, []);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      clearTimeout(toastT.current);
      if (pending.current > 0) walletRef.current.credit(pending.current);
      pending.current = 0;
    };
  }, []);

  /* ---------- dev-only RTP check (chunked so the page stays responsive) ---------- */
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    let cancelled = false;
    let done = 0;
    let paid = 0;
    let hits = 0;
    const total = 100_000;
    const chunk = () => {
      if (cancelled) return;
      const r = simulate(5000);
      done += r.spins;
      paid += r.rtp * r.spins;
      hits += r.hitRate * r.spins;
      if (done < total) setTimeout(chunk, 0);
      else
        console.info(
          `[Sweet Burst] simulated RTP over ${done.toLocaleString()} spins: ${((paid / done) * 100).toFixed(2)}% · hit rate ${((hits / done) * 100).toFixed(1)}%`
        );
    };
    const t = setTimeout(chunk, 2000);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, []);

  /* ---------- simulated room: players online + big-win feed ---------- */
  useEffect(() => {
    const t = setInterval(() => setPlayers((p) => Math.max(1800, p + Math.round((Math.random() - 0.48) * 24))), 2000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const make = (): FeedItem => ({
      id: feedId.current++,
      name: `${pick(NAMES)}${Math.floor(Math.random() * 90 + 10)}`,
      bet: pick([10, 20, 50, 50, 100, 100, 200, 500, 1000]),
      x: pick(FEED_X),
    });
    setFeed(Array.from({ length: 8 }, make));
    let t: ReturnType<typeof setTimeout>;
    const loop = () => {
      t = setTimeout(() => {
        setFeed((f) => [make(), ...f].slice(0, 14));
        loop();
      }, 1000 + Math.random() * 1000);
    };
    loop();
    return () => clearTimeout(t);
  }, []);

  /* ---------- one spin ---------- */
  const spin = useCallback(async (): Promise<boolean> => {
    if (busyRef.current) return false;
    const stake = betRef.current;
    if (!walletRef.current.debit(stake)) {
      flash(INSUFFICIENT);
      return false;
    }
    busyRef.current = true;
    setBusy(true);
    setPanel(null);
    setMult(null);
    setTag(null);
    setSpinWin(0);
    setStatus("Good luck!");

    let res = playSpin(Math.random, ids.current);
    // "Always win" test mode: redraw until the spin pays more than the bet
    for (let k = 0; getAlwaysWin() && res.totalX <= 1 && k < 5000; k++) res = playSpin(Math.random, ids.current);
    const total = Math.round(res.totalX * stake * 100) / 100;
    pending.current = total;

    try {
      // old candies fall out, new ones drop in column by column
      setClearing(true);
      await wait(T.clear + COLS * 25);
      setClearing(false);
      setViews(toViews(res.initial, "all", speedRef.current));
      await wait(T.drop + (COLS - 1) * T.dropCol + (ROWS - 1) * T.dropRow + T.settle);

      let base = 0;
      for (let i = 0; i < res.steps.length; i++) {
        const step = res.steps[i];
        const popped = new Set(step.popped);
        const stepWin = step.wins.reduce((a, w) => a + w.pay, 0) * stake;
        base += stepWin;

        // glow the winners
        setViews((vs) => vs.map((v) => ({ ...v, from: undefined, fx: popped.has(v.id) ? "win" : "" })));
        setSpinWin(base);
        setTag({ id: fxId.current++, text: `+${walletRef.current.fmt(stepWin, { trim: true })}` });
        setStatus(
          step.wins
            .map((w) => `${w.count} × ${SYMBOLS[w.s].name} pays ${walletRef.current.fmt(w.pay * stake, { trim: true })}`)
            .join(" · ") + (i > 0 ? ` · Tumble ${i + 1}` : "")
        );
        await wait(T.glow);

        // pop + sparkle
        setViews((vs) => vs.map((v) => (popped.has(v.id) ? { ...v, fx: "pop" } : v)));
        await wait(T.pop);

        // tumble: survivors fall, new candies drop from the top
        const before = new Set<number>();
        (i === 0 ? res.initial : res.steps[i - 1].grid).forEach((col) => col.forEach((c) => before.add(c.id)));
        const entering = new Set<number>();
        step.grid.forEach((col) => col.forEach((c) => !before.has(c.id) && entering.add(c.id)));
        setViews(toViews(step.grid, entering, speedRef.current));
        await wait(T.fall + (COLS - 1) * T.fallCol + T.settle);
      }

      // multipliers: summed and applied once the tumbling is over
      if (res.totalX > 0 && res.multSum > 0) {
        setViews((vs) => vs.map((v) => ({ ...v, from: undefined, fx: v.s === MULT ? "mhit" : "" })));
        setMult({ id: fxId.current++, sum: res.multSum });
        setStatus(`Multipliers x${res.multSum}! ${walletRef.current.fmt(base, { trim: true })} × ${res.multSum}`);
        await wait(T.mult * 0.55);
        setSpinWin(total);
        await wait(T.mult * 0.45);
        setMult(null);
      }

      if (total > 0) {
        const x = res.totalX;
        const tier: Tier = x >= 50 ? "mega" : x >= 20 ? "big" : "sweet";
        const dur = (tier === "mega" ? T.countMega : tier === "big" ? T.countBig : T.countSweet) * speedRef.current;
        setStatus(x >= MAX_WIN_X ? `Max win reached: ${MAX_WIN_X}x` : `You won ${x.toLocaleString("en-IN")}x your bet`);
        setPanel({ id: fxId.current++, amount: total, tier, x, dur });
        await wait(dur / speedRef.current);
        walletRef.current.credit(total);
        pending.current = 0;
        if (tier !== "sweet") setFeed((f) => [{ id: feedId.current++, name: "You", bet: stake, x, you: true }, ...f].slice(0, 14));
        await wait(T.hold);
        setPanel(null);
      } else {
        setStatus("No win this spin. Try again!");
      }
      return true;
    } catch (e) {
      if (e !== ABORT) throw e;
      return false;
    } finally {
      busyRef.current = false;
      if (alive.current) {
        setBusy(false);
        setViews((vs) => vs.map((v) => (v.fx || v.from !== undefined ? { ...v, fx: "", from: undefined } : v)));
      }
    }
  }, [flash, wait]);

  const auto = useCallback(async () => {
    if (busyRef.current) return;
    autoStop.current = false;
    for (let left = AUTO_SPINS; left > 0; left--) {
      if (autoStop.current || !alive.current) break;
      setAutoLeft(left);
      if (walletRef.current.get() + 1e-6 < betRef.current) {
        flash(INSUFFICIENT);
        break;
      }
      const ok = await spin();
      if (!ok) break;
      try {
        await wait(250);
      } catch {
        break;
      }
    }
    if (alive.current) setAutoLeft(0);
  }, [flash, spin, wait]);

  // close the paytable with Escape
  useEffect(() => {
    if (!info) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setInfo(false);
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [info]);

  const running = busy || autoLeft > 0;
  const fmt = (v: number) => wallet.fmt(v, { trim: true });
  const hasWin = views.some((v) => v.fx === "win" || v.fx === "pop");

  return (
    <GameFullscreenLayout className="sweet-fullscreen">
    <div className="game-layout">
      <section className="game sb-game" aria-label="Sweet Burst candy game">
        {/* top bar */}
        <div className="game-bar">
          <span className="live-pill"><i /> LIVE</span>
          <span className="gb-title">Sweet Burst</span>
          <span className="gb-item">Balance <b><AnimatedNumber value={wallet.toDisplay(wallet.balance)} duration={panel ? 2000 : 300} format={(v) => wallet.fmtDisplay(v)} /></b></span>
          <span className="gb-item">Bet <b>{wallet.fmt(bet)}</b></span>
          <span className="gb-item">Win <b className={spinWin > 0 ? "neon" : ""}><AnimatedNumber value={wallet.toDisplay(spinWin)} duration={500 * speed} format={(v) => wallet.fmtDisplay(v)} /></b></span>
          <span className="gb-item gb-muted"><span className="sb-dot" /> {players.toLocaleString("en-IN")} playing</span>
          <GameFullscreenToggle />
        </div>

        {/* candy land */}
        <div className="sb-stage" style={{ ["--t" as string]: speed }}>
          <div className="sb-frame">
            <div className={`sb-board ${clearing ? "is-clearing" : ""} ${hasWin ? "has-win" : ""}`} role="img" aria-label={`Candy grid, ${COLS} by ${ROWS}`}>
              {views.map((v) => (
                <div
                  key={v.id}
                  className={`cb-cell ${v.from !== undefined ? "enter" : ""} ${v.fx ? `fx-${v.fx}` : ""}`}
                  style={{
                    ["--c" as string]: v.c,
                    ["--r" as string]: v.r,
                    ["--from" as string]: v.from ?? v.r,
                    ["--delay" as string]: `${Math.round(v.delay)}ms`,
                  }}
                >
                  <span className="cb-glow" />
                  <span className="cb-candy">
                    <CandyArt kind={symKey(v.s)} />
                    {v.s === MULT && <b className="cb-mult">x{v.m}</b>}
                  </span>
                  {v.fx === "pop" && (
                    <span className="cb-burst">
                      <span className="cb-ring" />
                      {Array.from({ length: 8 }, (_, k) => <i key={k} style={{ ["--a" as string]: `${k * 45 + 20}deg` }} />)}
                    </span>
                  )}
                </div>
              ))}

              {tag && <span key={tag.id} className="sb-tag">{tag.text}</span>}

              {mult && (
                <div key={mult.id} className="sb-mult">
                  <small>Total multiplier</small>
                  <b>x{mult.sum}</b>
                </div>
              )}

              {panel && (
                <div key={panel.id} className={`sb-win tier-${panel.tier}`} role="status" aria-live="assertive">
                  {panel.tier !== "sweet" && <Confetti count={panel.tier === "mega" ? 90 : 50} />}
                  <div className="sb-win-card">
                    <span className="sb-win-title">{panel.tier === "mega" ? "MEGA WIN" : panel.tier === "big" ? "BIG WIN" : "SWEET WIN"}</span>
                    <AnimatedNumber
                      className="sb-win-amt tabnum"
                      value={wallet.toDisplay(panel.amount)}
                      from={0}
                      duration={panel.dur}
                      format={(v) => wallet.fmtDisplay(v, { trim: true })}
                    />
                    <span className="sb-win-x">{panel.x.toLocaleString("en-IN")}x bet</span>
                  </div>
                </div>
              )}

              {info && (
                <div className="sb-info" role="dialog" aria-modal="false" aria-label="Paytable and rules">
                  <div className="sb-info-head">
                    <h3>Paytable</h3>
                    <button type="button" className="sb-close" onClick={() => setInfo(false)} aria-label="Close paytable">✕</button>
                  </div>
                  <p className="sb-info-sub">Payouts for your current bet of {fmt(bet)}. Matches can be anywhere on the grid.</p>
                  <table className="sb-pay">
                    <thead>
                      <tr><th scope="col">Candy</th><th scope="col">8-9</th><th scope="col">10-11</th><th scope="col">12+</th></tr>
                    </thead>
                    <tbody>
                      {SYMBOLS.map((s) => (
                        <tr key={s.key}>
                          <th scope="row"><CandyArt kind={s.key} className="sb-pay-ico" /> <span>{s.name}</span></th>
                          {s.pays.map((p, i) => <td key={i}>{fmt(p * bet)}<small>{p}x</small></td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="sb-rules">
                    <p><CandyArt kind="mult" className="sb-pay-ico" /> <b>Rainbow multipliers</b> (x{MULT_VALUES[0][0]} to x{MULT_VALUES[MULT_VALUES.length - 1][0]}) can land on any cell. If the spin wins, all multipliers left on the grid are added together and the total win is multiplied by that sum.</p>
                    <p><b>Tumble:</b> {MIN_MATCH}+ matching candies pop, everything above falls down and new candies drop in. This repeats until there are no more wins.</p>
                    <p>Max win {MAX_WIN_X.toLocaleString("en-IN")}x bet · Theoretical RTP ≈ 95% (simulated) · Demo only, no real money · 18+</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* controls */}
        <div className="sb-controls">
          {toast && <div className="toast" role="alert">{toast}</div>}
          <p className="sb-status" aria-live="polite">{status}</p>

          <div className="sb-bet" role="group" aria-label="Bet amount">
            <small>Bet</small>
            <div className="sb-bet-row">
              <button type="button" className="sb-step" onClick={() => setBetIdx((i) => Math.max(0, i - 1))} disabled={running || betIdx === 0} aria-label="Lower bet">−</button>
              <span key={bet} className="sb-bet-chip">
                <Chip value={chipTierValue(bet)} label={shortAmount(wallet.toDisplay(bet))} size={36} />
              </span>
              <b className="tabnum">{fmt(bet)}</b>
              <button type="button" className="sb-step" onClick={() => setBetIdx((i) => Math.min(BETS.length - 1, i + 1))} disabled={running || betIdx === BETS.length - 1} aria-label="Raise bet">+</button>
            </div>
          </div>

          <button type="button" className={`sb-spin ${busy ? "is-busy" : ""}`} onClick={() => void spin()} disabled={running} aria-label="Spin">
            <svg viewBox="0 0 24 24" width="38" height="38" aria-hidden>
              <path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4.5h-4.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>SPIN</span>
          </button>

          <div className="sb-opts">
            <button type="button" className={`sb-opt ${turbo ? "on" : ""}`} aria-pressed={turbo} onClick={() => setTurbo((t) => !t)} disabled={running}>
              ⚡ Turbo
            </button>
            {autoLeft > 0 ? (
              <button type="button" className="sb-opt on" onClick={() => { autoStop.current = true; }}>
                ■ Stop · {autoLeft}
              </button>
            ) : (
              <button type="button" className="sb-opt" onClick={() => void auto()} disabled={running}>
                ⟳ Auto {AUTO_SPINS}
              </button>
            )}
            <button type="button" className={`sb-opt ${info ? "on" : ""}`} aria-pressed={info} onClick={() => setInfo((o) => !o)} disabled={running}>
              ⓘ Paytable
            </button>
          </div>
        </div>
      </section>

      {/* side panel */}
      <aside className="side sb-side">
        <div className="sb-side-head">
          <h3>Recent big wins</h3>
          <span className="rt"><i /> Live</span>
        </div>
        <ul className="bet-feed sb-feed">
          {feed.map((f) => (
            <li key={f.id} className={`won ${f.you ? "is-you" : ""}`}>
              <span className="bf-avatar">{f.you ? "★" : f.name[0]}</span>
              <span className="bf-name">
                {f.you ? "You" : `${f.name.slice(0, 3)}***${f.name.slice(-2)}`}
                <small>Bet {wallet.fmt(f.bet, { trim: true })} · <em>x{f.x.toLocaleString("en-IN")}</em></small>
              </span>
              <span className="bf-amt">+{wallet.fmt(f.bet * f.x, { trim: true })}</span>
            </li>
          ))}
        </ul>
        <p className="side-note">Demo game. Players and wins in this feed are simulated. No real money · 18+</p>
      </aside>
    </div>
    </GameFullscreenLayout>
  );
}
