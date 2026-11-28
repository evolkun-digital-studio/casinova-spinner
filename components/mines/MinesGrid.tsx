"use client";

import { GameFullscreenToggle } from "../GameFullscreenLayout";
import { Bomb, Gem } from "./MinesArt";
import { TILES, fmtMult, type MinesRound } from "@/lib/mines";

/** 12 spark directions for the explosion burst. */
const SPARKS = Array.from({ length: 12 }, (_, i) => i * 30 + (i % 2) * 12);

type Props = {
  round: MinesRound | null;
  /** the whole board is shown (after a loss or a cash out) */
  revealed: boolean;
  /** tiles chosen for autobet */
  autoPicks: number[];
  /** payout label for the next safe click, shown on hover */
  nextPayout: string | null;
  onPick: (i: number) => void;
  toast: { id: number; text: string } | null;
  popup: { win: string; mult: number } | null;
  onClosePopup: () => void;
  shake: boolean;
};

export default function MinesGrid({ round, revealed, autoPicks, nextPayout, onPick, toast, popup, onClosePopup, shake }: Props) {
  const playing = round?.status === "playing";

  return (
    <div className="mn-stage">
      {toast && (
        <div key={toast.id} className="mn-toast" role="status">
          {toast.text}
        </div>
      )}

      <div className={`mn-grid ${shake ? "is-shaking" : ""} ${revealed ? "is-revealed" : ""}`} role="group" aria-label="Mines board, 5 by 5">
        {Array.from({ length: TILES }, (_, i) => {
          const opened = !!round?.opened.includes(i);
          const hit = round?.hit === i;
          const mine = !!round?.board[i];
          const shown = opened || hit || (revealed && !!round);
          const picked = autoPicks.includes(i) && !shown;
          const row = Math.floor(i / 5) + 1;
          const col = (i % 5) + 1;

          let state = "hidden";
          if (shown) state = mine ? "mine" : "gem";
          const label = `Tile row ${row} column ${col}: ${
            state === "hidden" ? (picked ? "selected for autobet" : "hidden") : state === "gem" ? "gem" : hit ? "mine, exploded" : "mine"
          }`;

          const cls = [
            "mn-tile",
            `is-${state}`,
            opened || hit ? "is-own" : "",
            shown && !opened && !hit ? "is-faded" : "",
            hit ? "is-hit" : "",
            picked ? "is-picked" : "",
            playing && !shown ? "is-live" : "",
          ].filter(Boolean).join(" ");

          return (
            <div key={i} className="mn-cell">
              <button
                type="button"
                className={cls}
                style={{ ["--d" as string]: `${(opened || hit ? 0 : i) * 14}ms` }}
                aria-label={label}
                aria-disabled={shown || undefined}
                onClick={() => !shown && onPick(i)}
              >
                <span className="mn-face">
                  {state === "gem" && <Gem className="mn-gem" />}
                  {state === "mine" && <Bomb className="mn-bomb" />}
                  {state === "hidden" && playing && nextPayout && <span className="mn-hint tabnum">{nextPayout}</span>}
                </span>
                {hit && (
                  <span className="mn-burst" aria-hidden>
                    <i className="mn-flash" />
                    {SPARKS.map((a) => <i key={a} className="mn-spark" style={{ ["--a" as string]: `${a}deg` }} />)}
                  </span>
                )}
              </button>
            </div>
          );
        })}
      </div>

      {popup && (
        <button type="button" className="mn-popup" onClick={onClosePopup} aria-live="assertive">
          <small>You won</small>
          <b className="tabnum">{popup.win}</b>
          <span className="tabnum">{fmtMult(popup.mult)}</span>
        </button>
      )}

      <div className="mn-fs">
        <GameFullscreenToggle />
      </div>
    </div>
  );
}
