"use client";

import { betReturn, colorOf, type BetKey } from "@/lib/roulette";
import Chip, { chipTierValue } from "./Chip";

type Props = {
  bets: Record<BetKey, number>;
  onBet: (key: BetKey) => void;
  winning: number | null;
  locked: boolean;
  lucky: Record<number, number>;
  vertical: boolean;
  /** base amount → chip label in the selected currency */
  label: (v: number) => string;
};

const NUMBERS = Array.from({ length: 36 }, (_, i) => i + 1);
const OUTSIDE: { key: BetKey; label: string }[] = [
  { key: "low", label: "1-18" },
  { key: "even", label: "Even" },
  { key: "red", label: "" },
  { key: "black", label: "" },
  { key: "odd", label: "Odd" },
  { key: "high", label: "19-36" },
];
const MAX_STACK = 4;

/** grid placement for both orientations */
function place(key: BetKey, vertical: boolean): React.CSSProperties {
  if (key.startsWith("n:")) {
    const n = Number(key.slice(2));
    if (n === 0) return vertical ? { gridColumn: "3 / 6", gridRow: "1" } : { gridColumn: "1", gridRow: "1 / 4" };
    return vertical
      ? { gridColumn: String(((n - 1) % 3) + 3), gridRow: String(Math.ceil(n / 3) + 1) }
      : { gridColumn: String(Math.ceil(n / 3) + 1), gridRow: String(3 - ((n - 1) % 3)) };
  }
  if (key.startsWith("col:")) {
    const c = Number(key.slice(4));
    return vertical ? { gridColumn: String(c + 2), gridRow: "14" } : { gridColumn: "14", gridRow: String(4 - c) };
  }
  if (key.startsWith("dozen:")) {
    const d = Number(key.slice(6));
    return vertical
      ? { gridColumn: "2", gridRow: `${(d - 1) * 4 + 2} / span 4` }
      : { gridColumn: `${(d - 1) * 4 + 2} / span 4`, gridRow: "4" };
  }
  const i = OUTSIDE.findIndex((o) => o.key === key);
  return vertical ? { gridColumn: "1", gridRow: `${i * 2 + 2} / span 2` } : { gridColumn: `${i * 2 + 2} / span 2`, gridRow: "5" };
}

/** the marker the dealer puts on the winning number: clear body, white top */
function Dolly() {
  return (
    <svg className="bt-dolly" viewBox="0 0 20 26" aria-hidden>
      <path d="M3 7v12c0 2.2 3.1 4 7 4s7-1.8 7-4V7" fill="#d8d2c4" stroke="#6b6558" strokeWidth="1" />
      <path d="M3 13c0 2.2 3.1 4 7 4s7-1.8 7-4" fill="none" stroke="#6b6558" strokeWidth="0.8" opacity="0.6" />
      <ellipse cx="10" cy="7" rx="7" ry="4" fill="#fff" stroke="#6b6558" strokeWidth="1" />
    </svg>
  );
}

/** a short stack of flat chips, offset upward, with the total on the top chip */
function ChipStack({ amount, text, size }: { amount: number; text: string; size: number }) {
  const tier = chipTierValue(amount);
  const count = Math.max(1, Math.min(MAX_STACK, Math.round(amount / tier)));
  return (
    <span className="chip-stack" style={{ width: size, height: size * 1.06 + (count - 1) * 2 }}>
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className="chip-layer" style={{ transform: `translateY(${-i * 2}px)` }}>
          <Chip value={tier} size={size} label={i === count - 1 ? text : ""} />
        </span>
      ))}
    </span>
  );
}

export default function BettingTable({ bets, onBet, winning, locked, lucky, vertical, label }: Props) {
  const settled = winning !== null;

  const cell = (key: BetKey, cls: string, content: React.ReactNode, aria: string) => {
    const n = key.startsWith("n:") ? Number(key.slice(2)) : null;
    const isLucky = n !== null && lucky[n];
    const covers = winning !== null && betReturn(key, winning) > 0;
    const isWinNum = winning !== null && n === winning;
    const stake = bets[key] ?? 0;
    const ret = winning !== null && stake ? stake * betReturn(key, winning, lucky) : 0;
    const chipState = !settled || !stake ? "" : ret > 0 ? "is-won" : "is-lost";
    return (
      <button
        key={key}
        type="button"
        className={`bt-cell ${cls} ${covers ? "is-hit" : ""} ${isWinNum ? "is-win" : ""} ${isLucky ? "is-lucky" : ""}`}
        style={place(key, vertical)}
        onClick={() => onBet(key)}
        aria-label={aria}
        disabled={locked}
      >
        <span className={`bt-label ${vertical && cls.includes("bt-side") ? "bt-vert" : ""}`}>{content}</span>
        {isLucky ? <span className="lucky-tag">{lucky[n!]}x</span> : null}
        {isWinNum ? <Dolly /> : null}
        {stake ? (
          // keyed by amount so the drop animation replays on every added chip
          <span key={stake} className={`bet-chip ${chipState}`}>
            <ChipStack amount={stake} text={label(stake)} size={vertical ? 30 : 40} />
            {chipState === "is-won" && <span className="chip-payout">+{label(ret - stake)}</span>}
          </span>
        ) : null}
      </button>
    );
  };

  return (
    <div className={`bt-wrap ${vertical ? "is-vertical" : ""}`}>
      <div className="bt-rail">
        <div className={`bt-grid ${locked ? "is-locked" : ""}`}>
          {/* empty felt in the corners of the layout */}
          {(vertical
            ? [{ gridColumn: "1 / 3", gridRow: "1" }, { gridColumn: "1 / 3", gridRow: "14" }]
            : [{ gridColumn: "1", gridRow: "4 / 6" }, { gridColumn: "14", gridRow: "4 / 6" }]
          ).map((st, i) => <span key={`blank-${i}`} className="bt-blank" style={st} aria-hidden />)}
          {cell("n:0", "bt-zero", "0", "Bet on zero")}
          {NUMBERS.map((n) => cell(`n:${n}`, `bt-num bt-${colorOf(n)}`, n, `Bet on ${n}`))}
          {[1, 2, 3].map((c) => cell(`col:${c}`, "bt-out bt-col", "2 to 1", `Column ${c}`))}
          {[1, 2, 3].map((d) =>
            cell(
              `dozen:${d}`,
              "bt-out bt-side bt-dozen",
              <>{d}<sup>{["st", "nd", "rd"][d - 1]}</sup> 12</>,
              `Dozen ${d}`
            )
          )}
          {OUTSIDE.map((o) =>
            cell(
              o.key,
              "bt-out bt-side",
              o.label || (
                <svg className={`diamond diamond-${o.key}`} viewBox="0 0 40 24" aria-hidden>
                  <path d="M20 1.5 L38.5 12 L20 22.5 L1.5 12 Z" />
                </svg>
              ),
              o.key
            )
          )}
        </div>
      </div>
    </div>
  );
}
