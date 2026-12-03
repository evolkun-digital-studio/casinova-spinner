import GameSettings from "@/components/GameSettings";
import type { Metadata } from "next";
import GameTiles from "@/components/GameTiles";
import LiveTables from "@/components/LiveTables";
import MinesGame from "@/components/mines/MinesGame";

export const metadata: Metadata = {
  title: "Mines",
  description: "Mines demo game: pick your mine count, uncover gems on a 5×5 board and cash out before you hit a bomb. 95% RTP.",
};

export default function MinesPage() {
  return (
    <>
      <MinesGame />
      <GameSettings />

      <GameTiles />

      <div className="sec-head">
        <h2><span className="red-dot" /> TRENDING &amp; LIVE NOW 🔥</h2>
        <span className="rt"><i /> Real-Time Players</span>
      </div>
      <LiveTables />

      <section className="how">
        <div>
          <h3>How Mines works</h3>
          <p>
            Choose your bet and how many mines (1 to 24) hide among the 25 tiles, then press Start Game. The mines
            are placed when the round starts and never move. Every gem you uncover raises the multiplier; cash out
            whenever you like to win your bet times the current multiplier. Uncover a mine and the bet is lost.
          </p>
        </div>
        <ul className="pay">
          <li><span>Win</span><b>Bet × multiplier at cash out</b></li>
          <li><span>7 mines · 1 / 2 / 3 gems</span><b>x1.32 · x1.86 · x2.68</b></li>
          <li><span>Return to player</span><b>95%</b></li>
          <li><span>Shortcut</span><b>Space = Start / Cash Out</b></li>
        </ul>
      </section>

      <footer className="foot">
        Demo game. No real money. 18+ · Play responsibly.
      </footer>
    </>
  );
}
