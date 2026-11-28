import Link from "next/link";
import { TileIcon } from "./Icons";
import { MinesThumb } from "./mines/MinesArt";
import { PlinkoThumb } from "./plinko/PlinkoArt";

/** Lobby cards for Casinova's games: thumbnail, title, tagline and a Play button. */
const GAMES = [
  { title: "Mines", href: "/games/mines", tag: "NEW", blurb: "Uncover gems, dodge the bombs, cash out any time.", thumb: <MinesThumb /> },
  { title: "Plinko", href: "/games/plinko", tag: "NEW", blurb: "Drop the ball, chase multipliers up to 1000x.", thumb: <PlinkoThumb /> },
  { title: "Roulette", href: "/", blurb: "Live 3D Lucky Roulette with x500 lucky numbers.", thumb: <TileIcon kind="roulette" /> },
  { title: "Jet Rush", href: "/jet-rush", blurb: "Cash out before the jet flies away.", thumb: <TileIcon kind="crash" /> },
  { title: "Sweet Burst", href: "/candy", blurb: "Tumbling candies and rainbow multipliers.", thumb: <TileIcon kind="candy" /> },
];

export default function FeaturedGames() {
  return (
    <section className="featured" aria-labelledby="featured-title">
      <div className="sec-head">
        <h2 id="featured-title">CASINOVA ORIGINALS</h2>
      </div>
      <ul className="fg-list">
        {GAMES.map((g) => (
          <li key={g.title} className="fg-card">
            <Link href={g.href} className="fg-art" tabIndex={-1} aria-hidden>
              {g.thumb}
              {g.tag && <span className="fg-tag">{g.tag}</span>}
            </Link>
            <div className="fg-body">
              <div>
                <b>{g.title}</b>
                <small>{g.blurb}</small>
              </div>
              <Link href={g.href} className="btn-neon fg-play" aria-label={`Play ${g.title}`}>Play</Link>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
