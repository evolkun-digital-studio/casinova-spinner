import { useId } from "react";

/* Inline SVG art for Mines: no image files needed. useId keeps gradient ids unique per instance. */

/** Faceted neon-green/cyan gem. */
export function Gem({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id={`${id}t`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f2fff6" />
          <stop offset="1" stopColor="#a8ffd8" />
        </linearGradient>
        <linearGradient id={`${id}p`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#66ffc4" />
          <stop offset="1" stopColor="#12a874" />
        </linearGradient>
      </defs>
      <path d="M8 26 20 13h24l12 13-24 29Z" fill={`url(#${id}p)`} />
      <path d="M20 13h24l-6 13H26Z" fill={`url(#${id}t)`} />
      <path d="M8 26 20 13l6 13Z" fill="#8dffd2" />
      <path d="M44 13 56 26H38Z" fill="#3de3ad" />
      <path d="M26 26h12L32 55Z" fill="#7affc9" />
      <path d="M8 26h18l6 29Z" fill="#2fd39a" />
      <path d="M38 26h18L32 55Z" fill="#139f74" />
      <path d="M8 26 20 13h24l12 13-24 29Z" fill="none" stroke="rgba(255,255,255,.55)" strokeWidth="1" strokeLinejoin="round" />
      <path d="M22 16.5h9" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".9" />
    </svg>
  );
}

/** Round bomb with fuse and spark. `spark` recolours the spark (neon for the logo). */
export function Bomb({ className, spark = "warm" }: { className?: string; spark?: "warm" | "neon" }) {
  const id = useId();
  const [s1, s2] = spark === "neon" ? ["#d9ff9e", "#7dff3a"] : ["#fff3a6", "#ffb21f"];
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <radialGradient id={`${id}b`} cx="38%" cy="36%" r="70%">
          <stop offset="0" stopColor="#5a5f5b" />
          <stop offset=".55" stopColor="#24282a" />
          <stop offset="1" stopColor="#0a0b0c" />
        </radialGradient>
      </defs>
      <circle cx="30" cy="38" r="20" fill={`url(#${id}b)`} />
      <ellipse cx="23" cy="30" rx="6" ry="3.6" fill="#fff" opacity=".22" transform="rotate(-35 23 30)" />
      <rect x="34" y="14" width="10" height="9" rx="2" fill="#3a3f3c" transform="rotate(38 39 18.5)" />
      <path d="M42 14c3-5 7-6 10-4" fill="none" stroke="#c9b48a" strokeWidth="2.4" strokeLinecap="round" />
      <g transform="translate(53 9)">
        <path d="M0-7 1.8-1.8 7 0 1.8 1.8 0 7-1.8 1.8-7 0-1.8-1.8Z" fill={s2} />
        <circle r="2.4" fill={s1} />
      </g>
    </svg>
  );
}

/** Small 3×3 board used as the lobby thumbnail for the Mines game card. */
export function MinesThumb() {
  const cells = ["g", "", "g", "", "b", "g", "g", "", ""];
  return (
    <div className="mn-thumb" aria-hidden>
      {cells.map((c, i) => (
        <span key={i} className={c ? `on ${c === "b" ? "bomb" : ""}` : ""}>
          {c === "g" && <Gem />}
          {c === "b" && <Bomb />}
        </span>
      ))}
    </div>
  );
}
