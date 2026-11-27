import { memo, useId } from "react";
import type { SymbolKey } from "@/lib/candy";

/*
 * Original candy artwork, drawn as inline SVG (viewBox 0 0 100 100).
 * Every instance gets its own gradient ids via useId, so any number can share a page.
 */

type Kind = SymbolKey | "mult";

const PAL: Record<Kind, [string, string, string]> = {
  // light, mid, dark
  heart: ["#ff9ab8", "#ff2e63", "#a3093a"],
  star: ["#fff3a1", "#ffc21a", "#d06a00"],
  gumdrop: ["#e6a8ff", "#a63df0", "#5b1499"],
  jelly: ["#c8ff9e", "#3ed46a", "#0f7a3c"],
  wrapped: ["#aef3ff", "#1fb6ff", "#0a5fb0"],
  swirl: ["#ffd1ec", "#ff5fb4", "#b81f72"],
  bean: ["#ffd6a1", "#ff8a1f", "#b34700"],
  mint: ["#e9fff8", "#8ff0d2", "#2ea889"],
  mult: ["#ffffff", "#ffd84d", "#7a2bd6"],
};

function CandyArt({ kind, className }: { kind: Kind; className?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const g = `cg${uid}`; // body gradient
  const h = `ch${uid}`; // gloss
  const [lt, md, dk] = PAL[kind];

  const defs = (
    <defs>
      <radialGradient id={g} cx="38%" cy="32%" r="75%">
        <stop offset="0" stopColor={lt} />
        <stop offset="0.45" stopColor={md} />
        <stop offset="1" stopColor={dk} />
      </radialGradient>
      <linearGradient id={h} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fff" stopOpacity="0.95" />
        <stop offset="1" stopColor="#fff" stopOpacity="0" />
      </linearGradient>
      {kind === "mult" && (
        <linearGradient id={`${g}r`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff4d6d" />
          <stop offset="0.2" stopColor="#ffa62b" />
          <stop offset="0.4" stopColor="#ffe14d" />
          <stop offset="0.6" stopColor="#4de07a" />
          <stop offset="0.8" stopColor="#3fb8ff" />
          <stop offset="1" stopColor="#a35cff" />
        </linearGradient>
      )}
    </defs>
  );
  const body = `url(#${g})`;
  const gloss = `url(#${h})`;
  const shade = "rgba(40,0,30,0.35)";

  let art: React.ReactNode;
  switch (kind) {
    case "heart":
      art = (
        <>
          <path d="M50 88C22 68 8 52 8 34a20 20 0 0 1 42-10 20 20 0 0 1 42 10c0 18-14 34-42 54Z" fill={dk} transform="translate(0 3)" opacity="0.6" />
          <path d="M50 86C22 66 8 50 8 32a20 20 0 0 1 42-10 20 20 0 0 1 42 10c0 18-14 34-42 54Z" fill={body} />
          <path d="M50 74C30 60 22 50 22 38" stroke={lt} strokeOpacity="0.45" strokeWidth="3" fill="none" strokeLinecap="round" />
          <ellipse cx="30" cy="27" rx="13" ry="8" fill={gloss} transform="rotate(-30 30 27)" />
          <circle cx="70" cy="30" r="4" fill="#fff" opacity="0.7" />
        </>
      );
      break;
    case "star":
      art = (
        <>
          <path d="M50 6l12 25 27 4-19 19 5 27-25-13-25 13 5-27L11 35l27-4Z" fill={dk} transform="translate(0 4)" opacity="0.6" stroke={dk} strokeWidth="8" strokeLinejoin="round" />
          <path d="M50 6l12 25 27 4-19 19 5 27-25-13-25 13 5-27L11 35l27-4Z" fill={body} stroke={md} strokeWidth="8" strokeLinejoin="round" />
          <path d="M50 22l6 13 14 2-10 10 2 14-12-6" fill="none" stroke={lt} strokeOpacity="0.6" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <ellipse cx="38" cy="30" rx="9" ry="5" fill={gloss} transform="rotate(-35 38 30)" />
        </>
      );
      break;
    case "gumdrop":
      art = (
        <>
          <path d="M14 84c0-40 14-70 36-70s36 30 36 70c-12 6-60 6-72 0Z" fill={dk} transform="translate(0 3)" opacity="0.6" />
          <path d="M14 82c0-40 14-70 36-70s36 30 36 70c-12 6-60 6-72 0Z" fill={body} />
          {[[34, 40], [58, 34], [46, 56], [66, 60], [28, 66], [52, 74], [40, 28]].map(([x, y], i) => (
            <rect key={i} x={x} y={y} width="4" height="4" rx="1" fill="#fff" opacity="0.75" transform={`rotate(${i * 25} ${x + 2} ${y + 2})`} />
          ))}
          <ellipse cx="38" cy="30" rx="8" ry="13" fill={gloss} transform="rotate(25 38 30)" />
        </>
      );
      break;
    case "jelly":
      art = (
        <>
          <rect x="12" y="15" width="76" height="76" rx="18" fill={dk} opacity="0.6" />
          <rect x="12" y="12" width="76" height="74" rx="18" fill={body} />
          <rect x="22" y="22" width="56" height="54" rx="12" fill="none" stroke={lt} strokeOpacity="0.55" strokeWidth="3" />
          <path d="M22 30c0-6 4-8 10-8h22" stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none" opacity="0.85" />
          <circle cx="68" cy="68" r="4" fill="#fff" opacity="0.5" />
        </>
      );
      break;
    case "wrapped":
      art = (
        <>
          <path d="M28 50 6 30v40Z" fill={md} stroke={dk} strokeWidth="3" strokeLinejoin="round" />
          <path d="M72 50 94 30v40Z" fill={md} stroke={dk} strokeWidth="3" strokeLinejoin="round" />
          <path d="M10 38l12 6M10 62l12-6M90 38l-12 6M90 62l-12-6" stroke={lt} strokeWidth="2" opacity="0.7" />
          <ellipse cx="50" cy="53" rx="28" ry="24" fill={dk} opacity="0.6" />
          <ellipse cx="50" cy="50" rx="28" ry="24" fill={body} />
          <path d="M30 42c8 10 32 10 40 0M30 58c8 10 32 10 40 0" stroke="#fff" strokeWidth="4" fill="none" opacity="0.55" strokeLinecap="round" />
          <ellipse cx="40" cy="38" rx="11" ry="6" fill={gloss} transform="rotate(-15 40 38)" />
        </>
      );
      break;
    case "swirl":
      art = (
        <>
          <rect x="46" y="62" width="8" height="34" rx="4" fill="#f4efe6" stroke="#cbbfa8" strokeWidth="2" />
          <circle cx="50" cy="42" r="36" fill={dk} transform="translate(0 3)" opacity="0.6" />
          <circle cx="50" cy="40" r="36" fill={body} />
          <path
            d="M50 40m0 0a4 4 0 0 1 8 0a8 8 0 0 1-16 0a12 12 0 0 1 24 0a16 16 0 0 1-32 0a20 20 0 0 1 40 0a24 24 0 0 1-48 0a28 28 0 0 1 56 0"
            fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity="0.9"
          />
          <ellipse cx="34" cy="20" rx="12" ry="6" fill={gloss} transform="rotate(-25 34 20)" />
        </>
      );
      break;
    case "bean":
      art = (
        <>
          <path d="M22 30c10-18 34-18 46-8 8 6 14 4 20 10 10 12 0 38-24 42-14 2-22-6-34-4-14 2-20-14-8-40Z" fill={dk} transform="translate(0 3)" opacity="0.6" />
          <path d="M22 30c10-18 34-18 46-8 8 6 14 4 20 10 10 12 0 38-24 42-14 2-22-6-34-4-14 2-20-14-8-40Z" fill={body} />
          {[[40, 48], [60, 44], [52, 62], [72, 58], [30, 60]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="2.4" fill={dk} opacity="0.45" />
          ))}
          <ellipse cx="38" cy="26" rx="14" ry="6" fill={gloss} transform="rotate(-12 38 26)" />
        </>
      );
      break;
    case "mint":
      art = (
        <>
          <circle cx="50" cy="53" r="38" fill={dk} opacity="0.6" />
          <circle cx="50" cy="50" r="38" fill={body} />
          {Array.from({ length: 8 }, (_, i) => (
            <path key={i} d="M50 50 46 14a36 36 0 0 1 8 0Z" fill="#fff" opacity="0.85" transform={`rotate(${i * 45 + 10} 50 50)`} />
          ))}
          <circle cx="50" cy="50" r="10" fill={lt} stroke={md} strokeWidth="2" />
          <circle cx="50" cy="50" r="37" fill="none" stroke={dk} strokeOpacity="0.35" strokeWidth="2" />
          <ellipse cx="36" cy="28" rx="13" ry="6" fill={gloss} transform="rotate(-30 36 28)" />
        </>
      );
      break;
    case "mult":
      art = (
        <>
          <circle cx="50" cy="53" r="42" fill="#3b0c6b" opacity="0.7" />
          <circle cx="50" cy="50" r="42" fill={`url(#${g}r)`} />
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} d="M50 50 46 9a41 41 0 0 1 8 0Z" fill="#fff" opacity="0.18" transform={`rotate(${i * 30} 50 50)`} />
          ))}
          <circle cx="50" cy="50" r="30" fill="rgba(40,0,70,0.55)" />
          <circle cx="50" cy="50" r="41" fill="none" stroke="#fff" strokeOpacity="0.6" strokeWidth="2" />
          <ellipse cx="34" cy="24" rx="15" ry="7" fill={gloss} transform="rotate(-30 34 24)" />
        </>
      );
      break;
  }

  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden focusable="false">
      {defs}
      <g style={{ filter: `drop-shadow(0 2px 2px ${shade})` }}>{art}</g>
    </svg>
  );
}

export default memo(CandyArt);
