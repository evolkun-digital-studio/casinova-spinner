"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { TileIcon } from "./Icons";

const TILES = [
  { label: "Lobby", kind: "pad", href: "#" },
  { label: "Roulette", kind: "roulette", href: "/" },
  { label: "Sweet Burst", kind: "candy", href: "/candy" },
  { label: "Mines", kind: "mines", href: "/games/mines" },
  { label: "Plinko", kind: "plinko", href: "/games/plinko" },
  { label: "Slots", kind: "slots", href: "#" },
  { label: "Crash Games", kind: "crash", href: "/jet-rush" },
  { label: "Live Casino", kind: "live", href: "#" },
  { label: "Game Shows", kind: "shows", href: "#" },
  { label: "Card Games", kind: "cards", href: "#" },
];

/** Category tiles row; the tile for the current route is highlighted. */
export default function GameTiles() {
  const pathname = usePathname();
  return (
    <div className="tiles" role="list">
      {TILES.map((t) => {
        const on = t.href === pathname;
        return (
          <Link href={t.href} role="listitem" key={t.label} className={`tile ${on ? "on" : ""}`} aria-current={on ? "page" : undefined}>
            <span className="tile-art"><TileIcon kind={t.kind} /></span>
            <span className="tile-label">{t.label}</span>
          </Link>
        );
      })}
    </div>
  );
}
