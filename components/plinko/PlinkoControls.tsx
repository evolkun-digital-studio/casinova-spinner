"use client";

import { Minus, Play, Plus, RefreshCw, Square } from "lucide-react";
import { RISKS, type Risk } from "@/lib/plinko/tables";

export type AutoSpeed = "slow" | "normal" | "fast";
export const AUTO_COUNTS = [10, 25, 50, 100, 0] as const; // 0 = ∞

export type AutoSettings = { count: number; profit: string; loss: string; speed: AutoSpeed };

type Props = {
  risk: Risk;
  onRisk: (r: Risk) => void;
  /** balls still falling: risk can't change */
  riskLocked: boolean;
  onPlay: () => void;
  symbol: string;
  bet: string;
  onBet: (v: string) => void;
  onBetCommit: () => void;
  onBetOp: (op: "minus" | "plus" | "half" | "double" | "max") => void;
  chips: { label: string; value: number }[];
  onChip: (v: number) => void;
  /** shake the bet box (insufficient balance) */
  shake: boolean;
  auto: AutoSettings;
  onAuto: (a: Partial<AutoSettings>) => void;
  autoOpen: boolean;
  autoRunning: boolean;
  /** "12 / 50" while running */
  autoProgress: string | null;
  onAutoButton: () => void;
  onAutoStart: () => void;
};

export default function PlinkoControls(p: Props) {
  const betLocked = p.autoRunning;
  return (
    <div className="pk-controls">
      <div className="pk-ctl-row">
        {/* risk */}
        <div className="pk-ctl-group">
          <span className="pk-ctl-label" id="pk-risk-l">Risk level</span>
          <div className="mn-seg pk-risk" role="radiogroup" aria-labelledby="pk-risk-l">
            {RISKS.map((r) => (
              <button key={r} type="button" role="radio" aria-checked={p.risk === r} className={p.risk === r ? "on" : ""}
                disabled={p.riskLocked && p.risk !== r} onClick={() => p.onRisk(r)}>
                {r[0].toUpperCase() + r.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {/* play + auto */}
        <div className="pk-round-btns">
          <button type="button" className="pk-play" aria-label="Drop a ball (Space)" aria-keyshortcuts="Space" onClick={p.onPlay} disabled={p.autoRunning}>
            <Play size={30} fill="currentColor" aria-hidden />
          </button>
          <button
            type="button"
            className={`pk-auto-btn ${p.autoRunning ? "is-stop" : ""} ${p.autoOpen ? "on" : ""}`}
            aria-label={p.autoRunning ? "Stop auto play" : "Auto play settings"}
            aria-expanded={p.autoRunning ? undefined : p.autoOpen}
            onClick={p.onAutoButton}
          >
            {p.autoRunning ? <Square size={18} fill="currentColor" aria-hidden /> : <RefreshCw size={20} aria-hidden />}
            <small>{p.autoRunning ? "STOP" : "AUTO"}</small>
          </button>
        </div>

        {/* bet amount */}
        <div className="pk-ctl-group pk-bet">
          <label className="pk-ctl-label" htmlFor="pk-bet">Bet amount</label>
          <div className={`pk-bet-row ${p.shake ? "is-shaking" : ""}`}>
            <button type="button" className="pk-step" aria-label="Decrease bet" disabled={betLocked} onClick={() => p.onBetOp("minus")}><Minus size={14} aria-hidden /></button>
            <span className="mn-field-box pk-bet-box">
              <span className="mn-cur" aria-hidden>{p.symbol}</span>
              <input id="pk-bet" inputMode="decimal" autoComplete="off" value={p.bet} disabled={betLocked}
                onChange={(e) => p.onBet(e.target.value.replace(/[^\d.]/g, ""))} onBlur={p.onBetCommit}
                onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} />
            </span>
            <button type="button" className="pk-step" aria-label="Increase bet" disabled={betLocked} onClick={() => p.onBetOp("plus")}><Plus size={14} aria-hidden /></button>
            <button type="button" className="pk-step pk-txt" aria-label="Halve bet" disabled={betLocked} onClick={() => p.onBetOp("half")}>½</button>
            <button type="button" className="pk-step pk-txt" aria-label="Double bet" disabled={betLocked} onClick={() => p.onBetOp("double")}>2x</button>
          </div>
        </div>
      </div>

      {/* quick chips */}
      <div className="pk-chips" role="group" aria-label="Quick bet amounts">
        {p.chips.map((c) => (
          <button key={c.label} type="button" disabled={betLocked} onClick={() => p.onChip(c.value)}>{c.label}</button>
        ))}
        <button type="button" disabled={betLocked} onClick={() => p.onBetOp("max")}>MAX</button>
      </div>

      {/* auto settings */}
      {(p.autoOpen || p.autoRunning) && (
        <div className="pk-auto" role="group" aria-label="Auto play settings">
          <fieldset className="pk-auto-grid" disabled={p.autoRunning}>
            <div className="pk-ctl-group">
              <span className="pk-ctl-label" id="pk-count-l">Number of balls</span>
              <div className="mn-seg" role="radiogroup" aria-labelledby="pk-count-l">
                {AUTO_COUNTS.map((c) => (
                  <button key={c} type="button" role="radio" aria-checked={p.auto.count === c} className={p.auto.count === c ? "on" : ""} onClick={() => p.onAuto({ count: c })}>
                    {c || "∞"}
                  </button>
                ))}
              </div>
            </div>
            <label className="pk-ctl-group" htmlFor="pk-profit">
              <span className="pk-ctl-label">Stop on profit</span>
              <span className="mn-field-box pk-small-box"><span className="mn-cur" aria-hidden>{p.symbol}</span>
                <input id="pk-profit" inputMode="decimal" value={p.auto.profit} onChange={(e) => p.onAuto({ profit: e.target.value.replace(/[^\d.]/g, "") })} />
              </span>
            </label>
            <label className="pk-ctl-group" htmlFor="pk-loss">
              <span className="pk-ctl-label">Stop on loss</span>
              <span className="mn-field-box pk-small-box"><span className="mn-cur" aria-hidden>{p.symbol}</span>
                <input id="pk-loss" inputMode="decimal" value={p.auto.loss} onChange={(e) => p.onAuto({ loss: e.target.value.replace(/[^\d.]/g, "") })} />
              </span>
            </label>
            <div className="pk-ctl-group">
              <span className="pk-ctl-label" id="pk-speed-l">Drop speed</span>
              <div className="mn-seg" role="radiogroup" aria-labelledby="pk-speed-l">
                {(["slow", "normal", "fast"] as const).map((s) => (
                  <button key={s} type="button" role="radio" aria-checked={p.auto.speed === s} className={p.auto.speed === s ? "on" : ""} onClick={() => p.onAuto({ speed: s })}>
                    {s[0].toUpperCase() + s.slice(1)}
                  </button>
                ))}
              </div>
            </div>
          </fieldset>
          {p.autoRunning
            ? <p className="pk-auto-status tabnum" aria-live="polite">Auto play running · {p.autoProgress}</p>
            : <button type="button" className="mn-main pk-auto-start" onClick={p.onAutoStart}><span className="mn-main-l">Start Auto Play</span><i className="mn-main-bar" aria-hidden /></button>}
        </div>
      )}
    </div>
  );
}
