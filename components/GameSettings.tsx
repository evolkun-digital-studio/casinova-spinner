"use client";

import { Settings } from "lucide-react";
import { setAlwaysWin, useAlwaysWin } from "@/lib/alwaysWin";

/** Small settings section shown under each game: the shared "Always win" test-mode switch. */
export default function GameSettings() {
  const on = useAlwaysWin();
  return (
    <section className="gs" aria-labelledby="gs-title">
      <h3 id="gs-title"><Settings size={16} aria-hidden /> Settings</h3>
      <div className="gs-row">
        <span id="gs-aw">
          <b>Always win</b>
          <small>Test mode: every round pays more than the bet, in all games</small>
        </span>
        <button type="button" role="switch" aria-checked={on} aria-labelledby="gs-aw"
          className={`pk-switch ${on ? "on" : ""}`} onClick={() => setAlwaysWin(!on)}><i /></button>
      </div>
      {on && <p className="gs-on">Always win is ON · results are not random</p>}
    </section>
  );
}
