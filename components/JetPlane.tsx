import { useId } from "react";

/**
 * Jet Rush plane: an original red jet-prop racer, side view, nose to the right.
 * Swept fin and wing, bubble canopy, white speed stripe, yellow bolt roundel and a jet
 * exhaust at the tail. The propeller (.jp-prop) is spun by CSS around its own centre.
 */
export default function JetPlane({ className = "", flame = true }: { className?: string; flame?: boolean }) {
  const id = useId().replace(/:/g, "");
  const body = `jp-body-${id}`;
  const glass = `jp-glass-${id}`;
  const fire = `jp-fire-${id}`;
  return (
    <svg className={`jet-plane ${className}`} viewBox="0 0 120 60" aria-hidden focusable="false">
      <defs>
        <linearGradient id={body} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff5a74" />
          <stop offset="0.45" stopColor="#e8173f" />
          <stop offset="1" stopColor="#9c0c26" />
        </linearGradient>
        <linearGradient id={glass} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e9f8ff" />
          <stop offset="0.5" stopColor="#7fd0ff" />
          <stop offset="1" stopColor="#2a6fa8" />
        </linearGradient>
        <linearGradient id={fire} x1="1" y1="0" x2="0" y2="0">
          <stop offset="0" stopColor="#fff3b0" />
          <stop offset="0.4" stopColor="#ffb02e" />
          <stop offset="1" stopColor="#ff4d1f" stopOpacity="0" />
        </linearGradient>
      </defs>

      {flame && <path className="jp-flame" d="M15 27 L1 31 L15 35 Z" fill={`url(#${fire})`} />}

      {/* far-side tailplane */}
      <path d="M16 30 L7 27 L23 28 Z" fill="#7d0a1f" />
      {/* swept fin */}
      <path d="M15 27 L8 7 Q8 5 10.5 5 L17 5 Q19 5 20 7 L35 24 Z" fill={`url(#${body})`} />
      <path d="M11 8 L17 8 L20.5 12 L12.5 12 Z" fill="#fff" opacity="0.9" />

      {/* fuselage */}
      <path
        d="M14 25.5 C 32 19, 70 17.5, 92 21.5 C 101 23.2, 105.5 27, 105.5 31.5 C 105.5 36, 100.5 39, 91 40 C 66 42.5, 33 41, 14 35 Z"
        fill={`url(#${body})`}
      />
      {/* belly shade */}
      <path d="M16 34 C 40 39.5, 72 40, 96 38 C 92 40.5, 66 42.5, 33 41 C 25 40, 19 37.5, 16 34 Z" fill="#7d0a1f" opacity="0.55" />
      {/* speed stripe */}
      <path d="M18 30.6 C 46 33.5, 78 33.6, 104.5 30.4" stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <path d="M22 33.6 C 48 36, 74 36, 96 34.4" stroke="#ffd23f" strokeWidth="1" fill="none" strokeLinecap="round" opacity="0.9" />

      {/* canopy */}
      <path d="M60 22 C 63 12.5, 79 11.5, 87 21.6 Z" fill={`url(#${glass})`} stroke="#5c0718" strokeWidth="1" />
      <path d="M65 19 C 68 15, 74 14.4, 78 15.4" stroke="#fff" strokeWidth="1.4" fill="none" strokeLinecap="round" opacity="0.85" />

      {/* roundel: yellow bolt on a dark disc */}
      <circle cx="42" cy="27.5" r="4.6" fill="#2b0710" />
      <path d="M43.4 23.8 L39.8 28.2 L42.2 28.2 L40.8 31.4 L44.6 26.6 L42.2 26.6 Z" fill="#ffd23f" />

      {/* swept wing (near side) */}
      <path d="M46 34.5 L31 51.5 Q30 53.5 32.5 53.5 L41 53.5 Q43 53.5 44.5 52 L70 35.5 Z" fill="#b3102f" />
      <path d="M46 34.5 L70 35.5 L66 38 L45 37 Z" fill="#7d0a1f" opacity="0.6" />
      <path d="M33 51 L43.5 51" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" opacity="0.8" />

      {/* nose spinner + propeller */}
      <path d="M103 26.5 Q110 28.5 110 31.5 Q110 34.5 103 36.5 Z" fill="#d9dde3" stroke="#8b929c" strokeWidth="0.8" />
      <g className="jp-prop">
        <ellipse cx="110" cy="31.5" rx="2.2" ry="16" fill="#cfd5dd" opacity="0.18" />
        <path d="M109 31.5 Q107.4 22 109.4 15.8 Q110.6 15 111.2 16 Q112.4 22 111 31.5 Z" fill="#2a2d33" />
        <path d="M109 31.5 Q107.4 41 109.4 47.2 Q110.6 48 111.2 47 Q112.4 41 111 31.5 Z" fill="#2a2d33" />
        <path d="M109.6 17 L110.6 17" stroke="#ffd23f" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M109.6 46 L110.6 46" stroke="#ffd23f" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="110" cy="31.5" r="1.6" fill="#8b929c" />
      </g>
    </svg>
  );
}

/** Three-blade propeller used as the "waiting for next round" loader. */
export function PropLoader() {
  return (
    <svg className="jr-prop-loader" viewBox="0 0 64 64" aria-hidden focusable="false">
      <circle cx="32" cy="32" r="29" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="2" />
      <g className="jr-prop-spin">
        {[0, 120, 240].map((a) => (
          <path
            key={a}
            d="M32 32 C 27 24, 27 10, 32 5 C 37 10, 37 24, 32 32 Z"
            fill="#e8174a"
            transform={`rotate(${a} 32 32)`}
          />
        ))}
        <circle cx="32" cy="32" r="5.5" fill="#d9dde3" stroke="#8b929c" strokeWidth="1" />
      </g>
    </svg>
  );
}
