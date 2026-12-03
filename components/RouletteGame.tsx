"use client";

import { getAlwaysWin } from "@/lib/alwaysWin";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import BettingTable from "./BettingTable";
import Chip from "./Chip";
import AnimatedNumber from "./AnimatedNumber";
import { niceRound, shortAmount, useWallet } from "./Wallet";
import WinBurst from "./WinBurst";
import { GameFullscreenDetails, GameFullscreenLayout, GameFullscreenToggle } from "./GameFullscreenLayout";
import type { SceneSignals, SpinState } from "./Wheel3D";
import { WHEEL_ORDER, betReturn, colorOf, mulberry32, pickTarget, type BetKey } from "@/lib/roulette";
import { DEMO_WIN_RATE } from "@/lib/config";

const Wheel3D = dynamic(() => import("./Wheel3D"), {
  ssr: false,
  loading: () => <div className="wheel3d wheel-loading">Loading table…</div>,
});

/** "video" = real wheel footage (public/media); "3d" = the WebGL fallback in Wheel3D.tsx */
const WHEEL_MODE: "video" | "3d" = "video";
const WHEEL_SRC = "/media/roulette-wheel.mp4";
const WHEEL_POSTER = "/media/roulette-poster.jpg";

/** wheel pockets either side of n, for the result badge */
const neighbours = (n: number) => {
  const i = WHEEL_ORDER.indexOf(n);
  const at = (d: number) => WHEEL_ORDER[(i + d + WHEEL_ORDER.length) % WHEEL_ORDER.length];
  return [at(-1), at(1)] as const;
};

/** muted looping footage of a real wheel; no overlays, no glow */
function WheelVideo({ dim, fallback }: { dim: boolean; fallback: React.ReactNode }) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);
  // the error can fire before hydration attaches onError, so also check after mount
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (v.error || v.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) setFailed(true);
    else v.play().catch(() => {});
  }, []);
  return (
    <div className={`wheel-video ${dim ? "is-dim" : ""}`}>
      {failed ? (
        fallback
      ) : (
        <video
          ref={ref}
          src={WHEEL_SRC}
          poster={WHEEL_POSTER}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          aria-hidden
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}

/* ---------- timings (ms) ---------- */
const BET_MS = 15000;
const SPIN_MS = 9000;
const RESULT_MS = 7500;
const LUCKY_REVEAL_MS = 1400;
/** YOU WIN count-up; the wallet is credited when it finishes */
const WIN_COUNT_MS = 2200;

/** base (INR) chip values; re-denominated into the selected currency at render */
const CHIPS = [10, 50, 100, 500, 1000, 5000];
const MULTS = [50, 50, 100, 100, 100, 150, 200, 250, 300, 500];
const NAMES = [
  "Mohammed", "Ahmed", "Khalid", "Saeed", "Rashid", "Hamad", "Sultan", "Khalifa", "Zayed", "Mansour",
  "Fatima", "Aisha", "Maryam", "Shamma", "Moza", "Latifa", "Hessa", "Maitha", "Alia", "Salama",
];
const SIM_KEYS: BetKey[] = [
  "red", "black", "odd", "even", "low", "high", "dozen:1", "dozen:2", "dozen:3", "col:1", "col:2", "col:3",
];
const SIM_AMOUNTS = [100, 200, 500, 500, 1000, 1000, 2000, 2500, 5000, 10000];

type Phase = "betting" | "spinning" | "result";
type Stage = "none" | "badge" | "win" | "credited";
type LiveBet = { id: number; name: string; key: BetKey; amount: number; win?: number };

const seed = mulberry32(5);
const SEED_HISTORY = Array.from({ length: 100 }, () => Math.floor(seed() * 37));

const betName = (k: BetKey) => {
  if (k.startsWith("n:")) return `Straight ${k.slice(2)}`;
  if (k.startsWith("dozen:")) return `${["1st", "2nd", "3rd"][Number(k.slice(6)) - 1]} 12`;
  if (k.startsWith("col:")) return `Column ${k.slice(4)}`;
  return { red: "Red", black: "Black", odd: "Odd", even: "Even", low: "1-18", high: "19-36" }[k] ?? k;
};

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
/** "Khalid42" → "KH" */
const initials = (name: string) => name.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase() || "?";

function useIsMobile() {
  const [m, setM] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 760px)");
    const on = () => setM(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return m;
}

export default function RouletteGame() {
  const wallet = useWallet();
  const vertical = useIsMobile();

  const [phase, setPhase] = useState<Phase>("betting");
  const [remaining, setRemaining] = useState(BET_MS);
  const [history, setHistory] = useState<number[]>(SEED_HISTORY);
  const [round, setRound] = useState(1179448);
  const [bets, setBets] = useState<Record<BetKey, number>>({});
  const [chipIdx, setChipIdx] = useState(3);
  const [lucky, setLucky] = useState<Record<number, number>>({});
  const [result, setResult] = useState<{ n: number; ret: number; staked: number } | null>(null);
  const [stage, setStage] = useState<Stage>("none");
  const [toast, setToast] = useState<string | null>(null);
  const [players, setPlayers] = useState(2847);
  const [liveBets, setLiveBets] = useState<LiveBet[]>([]);
  const [pot, setPot] = useState(0);
  const [tab, setTab] = useState<"bets" | "stats">("bets");

  const phaseRef = useRef<Phase>("betting");
  const phaseEnd = useRef(0);
  const betsRef = useRef<Record<BetKey, number>>({});
  const stack = useRef<{ key: BetKey; amt: number }[]>([]);
  const lastBets = useRef<Record<BetKey, number>>({});
  const luckyRef = useRef<Record<number, number>>({});
  const lastNum = useRef(SEED_HISTORY[0]);
  const roundBets = useRef<LiveBet[]>([]);
  const betId = useRef(1);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const toastT = useRef<ReturnType<typeof setTimeout>>(undefined);
  const walletRef = useRef(wallet);
  walletRef.current = wallet;

  const spinRef = useRef<SpinState>({ from: SEED_HISTORY[0], target: SEED_HISTORY[0], start: 0, dur: 1 });
  const signalsRef = useRef<SceneSignals>({ phase: "betting", highlight: null });

  const flash = useCallback((m: string) => {
    setToast(m);
    clearTimeout(toastT.current);
    toastT.current = setTimeout(() => setToast(null), 1800);
  }, []);

  const sync = () => setBets({ ...betsRef.current });

  /* ---------- game loop ---------- */
  useEffect(() => {
    const later = (fn: () => void, ms: number) => timers.current.push(setTimeout(fn, ms));

    const simBet = () => {
      if (phaseRef.current !== "betting") return;
      const key = Math.random() < 0.35 ? `n:${Math.floor(Math.random() * 37)}` : pick(SIM_KEYS);
      const b: LiveBet = {
        id: betId.current++,
        name: `${pick(NAMES)}${Math.floor(Math.random() * 90 + 10)}`,
        key,
        amount: pick(SIM_AMOUNTS),
      };
      roundBets.current.push(b);
      setLiveBets((l) => [b, ...l].slice(0, 30));
      setPot((p) => p + b.amount);
      later(simBet, 220 + Math.random() * 520);
    };

    const startBetting = () => {
      phaseRef.current = "betting";
      phaseEnd.current = Date.now() + BET_MS;
      signalsRef.current = { phase: "betting", highlight: null };
      betsRef.current = {};
      stack.current = [];
      roundBets.current = [];
      luckyRef.current = {};
      setLucky({});
      sync();
      setLiveBets([]);
      setPot(0);
      setResult(null);
      setStage("none");
      setPhase("betting");
      later(simBet, 400);
      later(startSpin, BET_MS);
    };

    const startSpin = () => {
      // fair uniform draw unless the demo boost is on (see lib/config.ts)
      const target = pickTarget(betsRef.current, getAlwaysWin() ? 1 : DEMO_WIN_RATE);
      spinRef.current = { from: lastNum.current, target, start: performance.now(), dur: SPIN_MS };
      phaseRef.current = "spinning";
      phaseEnd.current = Date.now() + SPIN_MS;
      signalsRef.current = { phase: "spinning", highlight: null };
      setPhase("spinning");

      later(() => {
        const count = 1 + Math.floor(Math.random() * 3);
        const l: Record<number, number> = {};
        while (Object.keys(l).length < count) l[Math.floor(Math.random() * 37)] = pick(MULTS);
        luckyRef.current = l;
        setLucky(l);
      }, LUCKY_REVEAL_MS);

      later(() => resolve(target), SPIN_MS + 150);
    };

    const resolve = (n: number) => {
      lastNum.current = n;
      const l = luckyRef.current;
      let ret = 0;
      let staked = 0;
      for (const [k, v] of Object.entries(betsRef.current)) {
        staked += v;
        ret += v * betReturn(k, n, l);
      }
      if (staked > 0) lastBets.current = { ...betsRef.current };

      // settle the simulated players too
      const settled = roundBets.current.map((b) => ({ ...b, win: b.amount * betReturn(b.key, n, l) }));
      if (ret > 0) settled.push({ id: -n - 1000, name: "You", key: "Your bets", amount: staked, win: ret });
      setLiveBets(
        settled
          .filter((b) => (b.win ?? 0) > 0)
          .sort((a, b) => (b.win ?? 0) - (a.win ?? 0))
          .slice(0, 30)
      );

      phaseRef.current = "result";
      phaseEnd.current = Date.now() + RESULT_MS;
      signalsRef.current = { phase: "result", highlight: n };
      setResult({ n, ret, staked });
      setStage("badge");
      setPhase("result");
      setHistory((h) => [n, ...h].slice(0, 100));

      if (ret > 0) {
        later(() => setStage("win"), 900);
        // credit once the YOU WIN amount has finished counting up
        later(() => walletRef.current.credit(ret), 900 + WIN_COUNT_MS);
        later(() => setStage("credited"), 900 + WIN_COUNT_MS + 1400);
      }
      later(() => {
        setRound((r) => r + 1);
        startBetting();
      }, RESULT_MS);
    };

    startBetting();
    const tick = setInterval(() => setRemaining(Math.max(0, phaseEnd.current - Date.now())), 100);
    const crowd = setInterval(() => setPlayers((p) => Math.max(1800, p + Math.round((Math.random() - 0.45) * 30))), 2200);
    return () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
      clearInterval(tick);
      clearInterval(crowd);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- chips in the selected currency ---------- */
  const chips = useMemo(
    () => CHIPS.map((c) => {
      const d = niceRound(wallet.toDisplay(c));
      return { tier: c, display: d, base: wallet.toBase(d) };
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [wallet.currency.code, wallet.currency.rate]
  );
  const chip = chips[chipIdx].base;
  const money = (v: number) => wallet.fmt(v, { trim: true });

  /* ---------- bets ---------- */
  const place = (key: BetKey, amt = chip) => {
    if (phaseRef.current !== "betting") {
      flash("Bets are closed for this round");
      return false;
    }
    if (!walletRef.current.debit(amt)) {
      flash("Insufficient balance. Tap Deposit to top up");
      return false;
    }
    betsRef.current = { ...betsRef.current, [key]: (betsRef.current[key] || 0) + amt };
    stack.current.push({ key, amt });
    return true;
  };
  const onBet = (key: BetKey) => place(key) && sync();
  const undo = () => {
    const last = stack.current.pop();
    if (!last || phaseRef.current !== "betting") return;
    wallet.credit(last.amt, true);
    const next = { ...betsRef.current, [last.key]: betsRef.current[last.key] - last.amt };
    if (next[last.key] <= 0) delete next[last.key];
    betsRef.current = next;
    sync();
  };
  const clear = () => {
    if (phaseRef.current !== "betting") return;
    wallet.credit(Object.values(betsRef.current).reduce((a, b) => a + b, 0), true);
    betsRef.current = {};
    stack.current = [];
    sync();
  };
  const double = () => {
    const cur = { ...betsRef.current };
    if (!Object.keys(cur).length) return flash("Place a bet first");
    for (const [k, v] of Object.entries(cur)) if (!place(k, v)) break;
    sync();
  };
  const rebet = () => {
    if (!Object.keys(lastBets.current).length) return flash("No previous bet to repeat");
    for (const [k, v] of Object.entries(lastBets.current)) if (!place(k, v)) break;
    sync();
  };

  /* ---------- stats ---------- */
  const stats = useMemo(() => {
    const freq = Array(37).fill(0) as number[];
    let red = 0, black = 0, zero = 0, odd = 0, even = 0;
    history.forEach((n) => {
      freq[n]++;
      const c = colorOf(n);
      if (c === "red") red++;
      else if (c === "black") black++;
      else zero++;
      if (n) (n % 2 ? odd++ : even++);
    });
    const ranked = freq.map((count, n) => ({ n, count })).sort((a, b) => b.count - a.count || a.n - b.n);
    const t = history.length;
    const pct = (v: number) => Math.round((v / t) * 100);
    return { hot: ranked.slice(0, 5), cold: ranked.slice(-5).reverse(), red: pct(red), black: pct(black), zero: pct(zero), odd: pct(odd), even: pct(even) };
  }, [history]);

  const totalBet = Object.values(bets).reduce((a, b) => a + b, 0);
  const secs = Math.ceil(remaining / 1000);
  const luckyList = Object.entries(lucky).map(([n, m]) => ({ n: Number(n), m }));
  // capsules only while the ball spins; afterwards the badge and table tags show the multiplier
  const showLucky = phase === "spinning" && luckyList.length > 0;
  const winNum = phase === "result" && result ? result.n : null;
  const progress = phase === "betting" ? remaining / BET_MS : 0;
  const status =
    phase === "betting" ? `Place your bets · ${secs}` : phase === "spinning" ? `No more bets · ${secs}` : `Winning number · ${secs}`;

  return (
    <GameFullscreenLayout className="roulette-fullscreen">
    <div className="game-layout rl">
      <section className="game" aria-label="Live roulette">
        {/* top bar */}
        <div className="game-bar">
          <span className="live-pill"><i /> LIVE</span>
          <span className="gb-title">Casinova Lucky Roulette</span>
          <span className="gb-item">Balance <b><AnimatedNumber value={wallet.toDisplay(wallet.balance)} duration={stage === "win" ? 2200 : 300} format={(v) => wallet.fmtDisplay(v)} /></b></span>
          <span className="gb-item">Bet <b>{wallet.fmt(totalBet)}</b></span>
          <span className="gb-item">Win <b>{wallet.fmt(result && stage !== "badge" ? result.ret : 0)}</b></span>
          <span className="gb-item gb-muted">#{round} · {players.toLocaleString("en-IN")} playing</span>
          <GameFullscreenToggle />
        </div>

        {/* wheel stage */}
        <div className="stage">
          {WHEEL_MODE === "video" ? (
            <WheelVideo
              dim={phase === "result"}
              fallback={<Wheel3D spinRef={spinRef} signalsRef={signalsRef} />}
            />
          ) : (
            <div className={`wheel-video ${phase === "result" ? "is-dim" : ""}`}>
              <Wheel3D spinRef={spinRef} signalsRef={signalsRef} />
            </div>
          )}

          {/* stream-style overlays: progress bar, results strip, status */}
          <div className="rl-progress" aria-hidden><i style={{ transform: `scaleX(${progress})` }} /></div>

          <ol className="rl-recent" aria-label="Recent results">
            {history.slice(0, 14).map((n, i) => (
              <li key={`${round}-${i}`} className={`rl-rn rl-${colorOf(n)} ${i === 0 && phase !== "spinning" ? "is-new" : ""}`}>{n}</li>
            ))}
          </ol>

          <div className={`rl-status is-${phase}`} role="status" aria-live="polite">
            {phase === "result" ? <span key={`s-${round}`} className="rl-gold">{status}</span> : status}
          </div>

          {showLucky && (
            <div className="rl-lucky" aria-label="Lucky numbers">
              {luckyList.map(({ n, m }) => (
                <span key={n} className={`rl-capsule ${winNum === n ? "is-hit" : ""}`}>
                  <b>{n}</b>
                  <em>{m}x</em>
                </span>
              ))}
            </div>
          )}

          {winNum !== null && (
            <div className="win-badge" key={`b-${round}`}>
              <span className="wb-side rl-gold">{neighbours(winNum)[0]}</span>
              <span className={`wb-num wb-${colorOf(winNum)}`}>
                {winNum}
                {lucky[winNum] ? <em>{lucky[winNum]}x</em> : null}
              </span>
              <span className="wb-side rl-gold">{neighbours(winNum)[1]}</span>
            </div>
          )}

          {result && result.ret > 0 && (stage === "win" || stage === "credited") && (
            <WinBurst
              key={`w-${round}`}
              leaving={stage === "credited"}
              amount={wallet.toDisplay(result.ret)}
              format={(v) => wallet.fmtDisplay(v, { symbol: false, trim: true })}
            />
          )}
          {result && result.staked > 0 && result.ret === 0 && stage === "badge" && (
            <div className="you-lose" key={`l-${round}`}>Better luck next spin</div>
          )}
        </div>

        {/* board */}
        <div className="board">
          <div className="board-controls">
            <div className="chips" role="radiogroup" aria-label="Chip value">
              {chips.map((c, i) => (
                <button
                  key={c.tier}
                  type="button"
                  role="radio"
                  aria-checked={chipIdx === i}
                  title={wallet.fmtDisplay(c.display, { trim: true })}
                  aria-label={`Chip ${wallet.fmtDisplay(c.display, { trim: true })}`}
                  className={`chip-btn ${chipIdx === i ? "is-on" : ""}`}
                  disabled={phase !== "betting"}
                  onClick={() => setChipIdx(i)}
                >
                  <Chip value={c.tier} size={64} label={shortAmount(c.display)} />
                </button>
              ))}
            </div>
            <div className="actions">
              <button type="button" onClick={undo} disabled={phase !== "betting"}><span className="act-ico" aria-hidden>↶</span>Undo</button>
              <button type="button" onClick={clear} disabled={phase !== "betting"}><span className="act-ico" aria-hidden>✕</span>Clear</button>
              <button type="button" onClick={double} disabled={phase !== "betting"}>x2 Double</button>
              <button type="button" onClick={rebet} disabled={phase !== "betting"}><span className="act-ico" aria-hidden>⟳</span>Rebet</button>
            </div>
          </div>
          <BettingTable label={(v) => shortAmount(wallet.toDisplay(v))} bets={bets} onBet={onBet} winning={winNum} locked={phase !== "betting"} lucky={lucky} vertical={vertical} />
          {toast && <div className="toast" role="alert">{toast}</div>}
        </div>
      </section>

      {/* side panel */}
      <GameFullscreenDetails className="side rl-details">
        <summary>Live bets · Statistics · Recent results</summary>
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === "bets"} className={tab === "bets" ? "on" : ""} onClick={() => setTab("bets")}>
            {phase === "result" ? "Winners" : "Live bets"}
          </button>
          <button role="tab" aria-selected={tab === "stats"} className={tab === "stats" ? "on" : ""} onClick={() => setTab("stats")}>Statistics</button>
        </div>

        {tab === "bets" ? (
          <>
            <div className="pot">
              <span>{phase === "result" ? "Paid this round" : "Total bets this round"}</span>
              <b>{money(phase === "result" ? liveBets.reduce((a, b) => a + (b.win ?? 0), 0) : pot)}</b>
            </div>
            <ul className="bet-feed">
              {liveBets.length === 0 && <li className="empty">{phase === "result" ? "No winners this round" : "Waiting for bets…"}</li>}
              {liveBets.map((b) => (
                <li key={b.id} className={b.win ? "won" : ""}>
                  <span className="bf-avatar">{b.name === "You" ? "YOU" : initials(b.name)}</span>
                  <span className="bf-name">{b.name}<small>{betName(b.key)}</small></span>
                  <span className="bf-amt">{b.win ? `+${money(b.win)}` : money(b.amount)}</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="stats">
            <h4>Last 100 spins</h4>
            <div className="split">
              <span className="s-red" style={{ flexBasis: `${stats.red}%` }}>{stats.red}%</span>
              <span className="s-green" style={{ flexBasis: `${Math.max(stats.zero, 7)}%` }}>{stats.zero}%</span>
              <span className="s-black" style={{ flexBasis: `${stats.black}%` }}>{stats.black}%</span>
            </div>
            <div className="split alt">
              <span style={{ flexBasis: `${stats.odd}%` }}>Odd {stats.odd}%</span>
              <span style={{ flexBasis: `${stats.even}%` }}>Even {stats.even}%</span>
            </div>
            <h4>Hot</h4>
            <div className="balls">{stats.hot.map((h) => <span key={h.n}><b className={`rn rn-${colorOf(h.n)}`}>{h.n}</b><small>{h.count}×</small></span>)}</div>
            <h4>Cold</h4>
            <div className="balls">{stats.cold.map((h) => <span key={h.n}><b className={`rn rn-${colorOf(h.n)}`}>{h.n}</b><small>{h.count}×</small></span>)}</div>
            <h4>History</h4>
            <div className="hist">{history.slice(0, 30).map((n, i) => <span key={i} className={`rn rn-sm rn-${colorOf(n)}`}>{n}</span>)}</div>
          </div>
        )}
        <p className="side-note">Demo table. Players, bets and results are simulated.</p>
      </GameFullscreenDetails>
    </div>
    </GameFullscreenLayout>
  );
}
