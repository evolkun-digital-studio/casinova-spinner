"use client";

import { Info, Minus, Plus } from "lucide-react";
import { Bomb, Gem } from "./MinesArt";
import { MAX_MINES, MIN_MINES, QUICK_MINES, TILES, fmtPct } from "@/lib/mines";

export type MinesMode = "manual" | "auto";

export type MainButton = {
  label: string;
  /** small line under the label, e.g. the current win on "Cash Out" */
  sub?: string;
  kind: "start" | "cancel" | "cashout" | "stop";
  disabled?: boolean;
  onClick: () => void;
};

/** A money field: currency symbol + free-typed draft, committed (clamped) on blur / Enter. */
function MoneyInput({ id, label, symbol, value, onChange, onCommit, disabled, hint }: {
  id: string; label: string; symbol: string; value: string; disabled?: boolean; hint?: string;
  onChange: (v: string) => void; onCommit: () => void;
}) {
  return (
    <label className="mn-field" htmlFor={id}>
      <span className="mn-field-label">
        {label}
        {hint && <span className="mn-info" title={hint} aria-label={hint}><Info size={12} aria-hidden /></span>}
      </span>
      <span className="mn-field-box">
        <span className="mn-cur" aria-hidden>{symbol}</span>
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ""))}
          onBlur={onCommit}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        />
      </span>
    </label>
  );
}

type Props = {
  mode: MinesMode;
  onMode: (m: MinesMode) => void;
  /** a round or autobet is running: inputs are dimmed and disabled */
  locked: boolean;
  symbol: string;
  bet: string;
  onBet: (v: string) => void;
  onBetCommit: () => void;
  onBetStep: (op: "min" | "minus" | "plus" | "max") => void;
  mines: number;
  onMines: (m: number) => void;
  main: MainButton;
  /** Game details card values */
  details: { gems: number; risk: number; opened: number };
  auto: {
    count: string; profit: string; loss: string;
    onCount: (v: string) => void; onProfit: (v: string) => void; onLoss: (v: string) => void;
    onCommit: () => void;
    picks: number;
    /** e.g. "x2.68 · win $2.68" for the current selection */
    summary: string | null;
    left: number | null;
  };
};

export default function MinesControls({ mode, onMode, locked, symbol, bet, onBet, onBetCommit, onBetStep, mines, onMines, main, details, auto }: Props) {
  return (
    <div className="mn-panel">
      {/* Manual / Auto tabs */}
      <div className="mn-tabs" role="tablist" aria-label="Bet mode">
        {(["manual", "auto"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            className={`mn-tab ${mode === m ? "on" : ""}`}
            disabled={locked && mode !== m}
            onClick={() => onMode(m)}
          >
            {m === "manual" ? "Manual" : "Auto"}
            {m === "auto" && <span className="mn-caret" aria-hidden>▾</span>}
            <i className="mn-dot" aria-hidden />
          </button>
        ))}
      </div>

      <fieldset className="mn-inputs" disabled={locked}>
        <legend className="sr-only">Bet settings</legend>
        <MoneyInput id="mn-bet" label="Bet Amount" hint="Your stake for each round" symbol={symbol}
          value={bet} onChange={onBet} onCommit={onBetCommit} />

        <div className="mn-steps">
          <button type="button" onClick={() => onBetStep("min")}>min</button>
          <button type="button" onClick={() => onBetStep("minus")} aria-label="Decrease bet"><Minus size={14} aria-hidden /></button>
          <button type="button" onClick={() => onBetStep("plus")} aria-label="Increase bet"><Plus size={14} aria-hidden /></button>
          <button type="button" onClick={() => onBetStep("max")}>max</button>
        </div>

        {/* Mines selector: quick picks around a −/value/+ stepper */}
        <div className="mn-mines" role="group" aria-label="Number of mines">
          {QUICK_MINES.slice(0, 2).map((q) => (
            <button key={q} type="button" className={`mn-q ${mines === q ? "on" : ""}`} aria-pressed={mines === q} onClick={() => onMines(q)}>{q}</button>
          ))}
          <button type="button" className="mn-adj" aria-label="Fewer mines" disabled={locked || mines <= MIN_MINES} onClick={() => onMines(mines - 1)}>
            <Minus size={14} aria-hidden />
          </button>
          <span className="mn-mines-val" aria-live="polite">
            <small>Mines</small>
            <b className="tabnum">{mines}</b>
          </span>
          <button type="button" className="mn-adj" aria-label="More mines" disabled={locked || mines >= MAX_MINES} onClick={() => onMines(mines + 1)}>
            <Plus size={14} aria-hidden />
          </button>
          {QUICK_MINES.slice(2).map((q) => (
            <button key={q} type="button" className={`mn-q ${mines === q ? "on" : ""}`} aria-pressed={mines === q} onClick={() => onMines(q)}>{q}</button>
          ))}
        </div>

        {mode === "auto" && (
          <div className="mn-auto">
            <label className="mn-field" htmlFor="mn-count">
              <span className="mn-field-label">Number of bets <small>(0 = ∞)</small></span>
              <span className="mn-field-box">
                <input id="mn-count" inputMode="numeric" value={auto.count}
                  onChange={(e) => auto.onCount(e.target.value.replace(/\D/g, "").slice(0, 4))} onBlur={auto.onCommit} />
                <span className="mn-cur" aria-hidden>∞</span>
              </span>
            </label>
            <div className="mn-auto-row">
              <MoneyInput id="mn-profit" label="Stop on profit" symbol={symbol} value={auto.profit} onChange={auto.onProfit} onCommit={auto.onCommit} />
              <MoneyInput id="mn-loss" label="Stop on loss" symbol={symbol} value={auto.loss} onChange={auto.onLoss} onCommit={auto.onCommit} />
            </div>
            <p className="mn-auto-note">
              {auto.picks
                ? <>{auto.picks} {auto.picks === 1 ? "tile" : "tiles"} selected{auto.summary && <> · <b>{auto.summary}</b></>}</>
                : "Click tiles on the board to pick them for every autobet round."}
            </p>
          </div>
        )}
      </fieldset>

      <button
        type="button"
        className={`mn-main mn-main-${main.kind}`}
        disabled={main.disabled}
        onClick={main.onClick}
        aria-keyshortcuts={mode === "manual" ? "Space" : undefined}
      >
        <span className="mn-main-l">{main.label}</span>
        {main.sub && <span className="mn-main-sub tabnum">{main.sub}</span>}
        <i className="mn-main-bar" aria-hidden />
      </button>
      {mode === "auto" && auto.left !== null && <p className="mn-auto-left tabnum" aria-live="polite">{auto.left} bets left</p>}

      <section className="mn-details" aria-label="Game details">
        <h3>Game details</h3>
        <dl>
          <div><dt><Gem className="mn-d-ic" /> Gems left</dt><dd className="tabnum">{details.gems}</dd></div>
          <div><dt><Bomb className="mn-d-ic" /> Mine risk</dt><dd className="tabnum">{fmtPct(details.risk)}</dd></div>
          <div>
            <dt><span className="mn-d-ic mn-d-grid" aria-hidden><i /><i /><i /><i /></span> Opened tiles</dt>
            <dd className="tabnum">{details.opened}/{TILES}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
