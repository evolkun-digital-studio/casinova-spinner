"use client";

import { useState } from "react";
import { fmtX } from "@/lib/plinko/tables";

export type PlinkoBet = { id: number; time: number; stake: number; mult: number; payout: number; user?: string };

const timeOf = (t: number) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

/** "My Bets" / "All Bets" card. All Bets is a simulated demo feed. */
export default function BetHistory({ mine, all, fmt, onClear }: {
  mine: PlinkoBet[]; all: PlinkoBet[]; fmt: (base: number) => string; onClear: () => void;
}) {
  const [tab, setTab] = useState<"mine" | "all">("mine");
  const rows = tab === "mine" ? mine : all;

  return (
    <section className="pk-hist" aria-label="Bet history">
      <div className="pk-hist-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "mine"} className={tab === "mine" ? "on" : ""} onClick={() => setTab("mine")}>My Bets</button>
        <button type="button" role="tab" aria-selected={tab === "all"} className={tab === "all" ? "on" : ""} onClick={() => setTab("all")}>
          All Bets <i className="pk-live-dot" aria-hidden />
        </button>
      </div>
      <div className="pk-hist-scroll">
        <table className="mn-table pk-table">
          <thead>
            <tr>
              <th>{tab === "mine" ? "Time" : "Player"}</th>
              <th>Bet</th>
              <th>Multiplier</th>
              <th>Payout</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((b) => {
              const win = b.mult >= 1;
              return (
                <tr key={b.id}>
                  <td>{tab === "mine" ? timeOf(b.time) : b.user}</td>
                  <td className="tabnum">{fmt(b.stake)}</td>
                  <td className={`tabnum ${b.mult >= 10 ? "pk-big" : ""}`}>{fmtX(b.mult)}</td>
                  <td className={`tabnum ${win ? "mn-win" : "pk-lose"}`}>{fmt(b.payout)}</td>
                </tr>
              );
            })}
            {!rows.length && (
              <tr><td colSpan={4} className="mn-empty">You haven&apos;t placed any bets yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="pk-hist-foot">
        {tab === "mine"
          ? mine.length > 0 && <button type="button" className="mn-link" onClick={onClear}>Clear history</button>
          : <small>Simulated players · demo only</small>}
      </div>
    </section>
  );
}
