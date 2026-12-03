import GameSettings from "@/components/GameSettings";
import type { Metadata } from "next";
import Crumbs from "@/components/Crumbs";
import GameTiles from "@/components/GameTiles";
import LiveTables from "@/components/LiveTables";
import SweetBurstGame from "@/components/SweetBurstGame";

export const metadata: Metadata = {
  title: "Sweet Burst",
  description: "Sweet Burst demo: a 6x5 candy tumble game. Match 8+ candies anywhere, chain tumbles and land rainbow multipliers up to x50.",
};

export default function CandyPage() {
  return (
    <>
      <Crumbs items={[{ label: "casino", href: "/" }, { label: "slots", href: "#" }, { label: "sweet burst" }]} />
      <SweetBurstGame />
      <GameSettings />

      <GameTiles />

      <div className="sec-head">
        <h2><span className="red-dot" /> TRENDING &amp; LIVE NOW 🔥</h2>
        <span className="rt"><i /> Real-Time Players</span>
      </div>
      <LiveTables />

      <section className="how">
        <div>
          <h3>How Sweet Burst works</h3>
          <p>
            Pick a bet and spin. Thirty candies drop onto a 6 × 5 grid. Eight or more of the same candy anywhere on the
            grid wins. Winning candies pop, the ones above tumble down and new candies fall in, so one spin can win
            several times in a row. Rainbow multiplier candies (x2 to x50) stay on the grid; if the spin wins, all of
            them are added together and the total win is multiplied by that number.
          </p>
        </div>
        <ul className="pay">
          <li><span>Heart · 8 / 10 / 12+</span><b>10x · 25x · 50x</b></li>
          <li><span>Star · 8 / 10 / 12+</span><b>2.5x · 10x · 25x</b></li>
          <li><span>Rainbow multipliers</span><b>x2 – x50, summed</b></li>
          <li><span>Theoretical RTP (simulated)</span><b>≈ 95%</b></li>
        </ul>
      </section>

      <footer className="foot">
        Demo game with simulated players and wins. No real money. 18+ · Play responsibly.
      </footer>
    </>
  );
}
