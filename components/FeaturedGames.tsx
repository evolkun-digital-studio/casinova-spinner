"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Cover, type CoverKind } from "./CoverArt";

/** Lobby row of Casinova games: tall poster cards with a live "Playing" count under each. */
const GAMES: { title: string; href: string; kind: CoverKind; tag?: string; base: number }[] = [
  { title: "Mines", href: "/games/mines", kind: "mines", tag: "NEW", base: 214 },
  { title: "Plinko", href: "/games/plinko", kind: "plinko", tag: "NEW", base: 187 },
  { title: "Lucky Roulette", href: "/", kind: "roulette", base: 342 },
  { title: "Jet Rush", href: "/jet-rush", kind: "jet", base: 268 },
  { title: "Sweet Burst", href: "/candy", kind: "candy", base: 129 },
];

/** Simulated player counts that drift a little every few seconds (the site's players are simulated). */
function usePlayers() {
  const [counts, setCounts] = useState(() => GAMES.map((g) => g.base));
  useEffect(() => {
    const id = setInterval(() => {
      setCounts((c) => c.map((n, i) => Math.max(GAMES[i].base - 40, Math.min(GAMES[i].base + 40, n + Math.round((Math.random() - 0.5) * 8)))));
    }, 4000);
    return () => clearInterval(id);
  }, []);
  return counts;
}

export default function FeaturedGames() {
  const players = usePlayers();
  const [all, setAll] = useState(false);
  return (
    <section className="featured" aria-labelledby="featured-title">
      <div className="fg-head">
        <div className="fg-title">
          <span className="fg-icon" aria-hidden>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M7 7h10a5 5 0 0 1 0 10c-1.4 0-2.3-.7-3-1.5h-4c-.7.8-1.6 1.5-3 1.5A5 5 0 0 1 7 7Zm0 3.2v1.3H5.7v1.4H7v1.3h1.4v-1.3h1.3v-1.4H8.4v-1.3H7Zm9.3.2a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8Zm-1.8 1.9a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8Z" /></svg>
          </span>
          <h2 id="featured-title" className="fg-pill">Casinova Originals</h2>
        </div>
        <button type="button" className="fg-all" aria-expanded={all} aria-controls="fg-list" onClick={() => setAll((v) => !v)}>
          {all ? "Show Less" : "View All"}
        </button>
      </div>
      <ul id="fg-list" className={`fg-list ${all ? "is-all" : ""}`}>
        {GAMES.map((g, i) => (
          <li key={g.title} className="fg-card">
            <Link href={g.href} className="fg-art" aria-label={`Play ${g.title}`}>
              <Cover kind={g.kind} />
              {g.tag && <span className="fg-tag">{g.tag}</span>}
              <span className="fg-name">
                <b>{g.title}</b>
                <small>CASINOVA</small>
              </span>
              <span className="fg-hover" aria-hidden><span>Play</span></span>
            </Link>
            <div className="fg-players">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden><path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm0 2c-4.4 0-8 2.2-8 5v2h16v-2c0-2.8-3.6-5-8-5Z" /></svg>
              <span suppressHydrationWarning>{players[i]} Playing</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
