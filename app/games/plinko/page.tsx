import GameSettings from "@/components/GameSettings";
import type { Metadata } from "next";
import GameTiles from "@/components/GameTiles";
import LiveTables from "@/components/LiveTables";
import PlinkoGame from "@/components/plinko/PlinkoGame";

export const metadata: Metadata = {
  title: "Plinko",
  description: "Plinko demo game: drop balls through 8–16 rows of pegs and land multipliers up to 1000x. Low, medium and high risk, about 99% RTP.",
};

export default function PlinkoPage() {
  return (
    <>
      <PlinkoGame />
      <GameSettings />

      <GameTiles />

      <div className="sec-head">
        <h2><span className="red-dot" /> TRENDING &amp; LIVE NOW 🔥</h2>
        <span className="rt"><i /> Real-Time Players</span>
      </div>
      <LiveTables />

      <section className="how">
        <div>
          <h3>How Plinko works</h3>
          <p>
            Choose a bet, the number of rows (8 to 16) and a risk level, then drop a ball. It bounces off one peg per
            row, left or right with equal chance, and lands in a bucket. You win your bet times that bucket&apos;s
            multiplier. The middle buckets are hit most often and pay the least; the edges are rare and pay the most.
          </p>
        </div>
        <ul className="pay">
          <li><span>Win</span><b>Bet × bucket multiplier</b></li>
          <li><span>Top multiplier (16 rows, high)</span><b>1000x</b></li>
          <li><span>Return to player</span><b>98.4% – 99%</b></li>
          <li><span>Shortcut</span><b>Space = drop a ball</b></li>
        </ul>
      </section>

      <footer className="foot">Demo game with simulated players. No real money. 18+ · Play responsibly.</footer>
    </>
  );
}
