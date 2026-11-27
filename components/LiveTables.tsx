"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import CandyArt from "./CandyArt";
import JetPlane from "./JetPlane";

const TABLES = [
  { name: "Jet Rush", min: "₹10", max: "₹10,000", hue: "#e8174a", players: 3140, kind: "jet", href: "/jet-rush", tag: "NEW" },
  { name: "Sweet Burst", min: "₹10", max: "₹1,000", hue: "#ff5fb4", players: 2630, kind: "candy", href: "/candy", tag: "NEW" },
  { name: "Speed Roulette", min: "₹20", max: "₹5L", hue: "#e2203f", players: 1840, kind: "wheel", href: "/" },
  { name: "Auto Roulette", min: "₹10", max: "₹2L", hue: "#2fd35a", players: 960, kind: "wheel" },
  { name: "VIP Roulette", min: "₹1,000", max: "₹25L", hue: "#ffc53d", players: 312, kind: "wheel" },
  { name: "Teen Patti Live", min: "₹100", max: "₹5L", hue: "#ff7a1f", players: 2210, kind: "cards" },
] as { name: string; min: string; max: string; hue: string; players: number; kind: string; href?: string; tag?: string }[];

export default function LiveTables() {
  const [counts, setCounts] = useState(TABLES.map((t) => t.players));
  useEffect(() => {
    const id = setInterval(
      () => setCounts((c) => c.map((v) => Math.max(50, v + Math.round((Math.random() - 0.45) * 18)))),
      2000
    );
    return () => clearInterval(id);
  }, []);

  return (
    <div className="tables">
      {TABLES.map((t, i) => (
        <Link href={t.href ?? "#"} key={t.name} className="table-card" style={{ ["--hue" as string]: t.hue }}>
          <div className="tc-art">
            <span className="tc-rank">#{i + 1}</span>
            <span className="tc-live"><i /> {counts[i].toLocaleString("en-IN")}</span>
            {t.tag && <span className="tc-tag">{t.tag}</span>}
            {t.kind === "wheel" ? (
              <span className="tc-wheel" aria-hidden />
            ) : t.kind === "jet" ? (
              <span className="tc-jet" aria-hidden><JetPlane /></span>
            ) : t.kind === "candy" ? (
              <span className="tc-candy" aria-hidden>
                <CandyArt kind="heart" />
                <CandyArt kind="mult" />
                <CandyArt kind="swirl" />
              </span>
            ) : (
              <span className="tc-cards" aria-hidden><i /><i /></span>
            )}
          </div>
          <div className="tc-body">
            <b>{t.name}</b>
            <small>{t.min} – {t.max}</small>
          </div>
        </Link>
      ))}
    </div>
  );
}
