import GameSettings from "@/components/GameSettings";
import type { Metadata } from "next";
import Crumbs from "@/components/Crumbs";
import GameTiles from "@/components/GameTiles";
import JetRush from "@/components/JetRush";
import LiveTables from "@/components/LiveTables";

export const metadata: Metadata = {
  title: "Jet Rush",
  description: "Jet Rush demo crash game: bet, watch the jet climb and cash out before it flies away. Provably fair, 3% house edge.",
};

export default function JetRushPage() {
  return (
    <>
      <Crumbs items={[{ label: "casino", href: "/" }, { label: "crash games", href: "#" }, { label: "jet rush" }]} />
      <JetRush />
      <GameSettings />

      <GameTiles />

      <div className="sec-head">
        <h2><span className="red-dot" /> TRENDING &amp; LIVE NOW 🔥</h2>
        <span className="rt"><i /> Real-Time Players</span>
      </div>
      <LiveTables />

      <section className="how">
        <div>
          <h3>How Jet Rush works</h3>
          <p>
            Place one or two bets while the next round loads. When the jet takes off the multiplier climbs from 1.00x
            (about 2x after 10 seconds, 10x after 33). Cash out at any moment to win your bet times the current
            multiplier. If the jet flies away first, bets that are still in are lost. Set an auto cash-out to bank a
            target automatically.
          </p>
        </div>
        <ul className="pay">
          <li><span>Win</span><b>Bet × cash-out multiplier</b></li>
          <li><span>House edge · RTP</span><b>3% · 97%</b></li>
          <li><span>Bet range</span><b>₹10 – ₹10,000 per bet</b></li>
          <li><span>Fairness</span><b>SHA-256 seed committed before each round</b></li>
        </ul>
      </section>

      <footer className="foot">
        Demo game with simulated players and bets. No real money. 18+ · Play responsibly.
      </footer>
    </>
  );
}
