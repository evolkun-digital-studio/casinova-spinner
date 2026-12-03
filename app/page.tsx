import GameSettings from "@/components/GameSettings";
import Crumbs from "@/components/Crumbs";
import FeaturedGames from "@/components/FeaturedGames";
import GameTiles from "@/components/GameTiles";
import RouletteGame from "@/components/RouletteGame";
import LiveTables from "@/components/LiveTables";

export default function Home() {
  return (
    <>
      <Crumbs items={[{ label: "casino", href: "/" }, { label: "live casino", href: "#" }, { label: "roulette" }]} />
      <RouletteGame />
      <GameSettings />

      <GameTiles />

      <FeaturedGames />

      <div className="sec-head">
        <h2><span className="red-dot" /> TRENDING &amp; LIVE NOW 🔥</h2>
        <span className="rt"><i /> Real-Time Players</span>
      </div>
      <LiveTables />

      <section className="how">
        <div>
          <h3>How Lucky Roulette works</h3>
          <p>
            Place chips during the 15-second window. When betting closes, 1 to 3 lucky numbers are drawn with
            multipliers up to x500. A straight-up bet on a lucky number pays that multiplier instead of 35:1.
            Everything else pays standard European odds.
          </p>
        </div>
        <ul className="pay">
          <li><span>Straight up</span><b>35:1 · Lucky up to 500:1</b></li>
          <li><span>Column / Dozen</span><b>2:1</b></li>
          <li><span>Red · Black · Odd · Even · 1-18 · 19-36</span><b>1:1</b></li>
        </ul>
      </section>

      <footer className="foot">
        Demo build with simulated players, bets and results. No real money. 18+ · Play responsibly.
      </footer>
    </>
  );
}
