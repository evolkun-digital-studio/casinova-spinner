const s = { width: 22, height: 22, fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

export const IconMenu = () => (
  <svg viewBox="0 0 24 24" {...s} width={28} height={28}><path d="M4 6h16M4 12h16M4 18h16" /></svg>
);
export const IconSearch = () => (
  <svg viewBox="0 0 24 24" {...s}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
);
export const IconHome = () => (
  <svg viewBox="0 0 24 24" {...s} width={16} height={16}><path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /></svg>
);
export const IconCasino = () => (
  <svg viewBox="0 0 24 24" {...s}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3" /></svg>
);
export const IconSports = () => (
  <svg viewBox="0 0 24 24" {...s}><circle cx="12" cy="12" r="9" /><path d="m12 7 4 3-1.5 4.5h-5L8 10z" /></svg>
);
export const IconWallet = () => (
  <svg viewBox="0 0 24 24" {...s} width={18} height={18}><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M16 12h2M3 9h18" /></svg>
);

/* category tile art: filled, neon */
export const TileIcon = ({ kind }: { kind: string }) => {
  const g = "url(#neon)";
  const defs = (
    <defs>
      <linearGradient id="neon" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#b6ff5c" />
        <stop offset="1" stopColor="#2fd35a" />
      </linearGradient>
    </defs>
  );
  switch (kind) {
    case "roulette":
      return (
        <svg viewBox="0 0 48 48" width="52" height="52">{defs}
          <circle cx="24" cy="24" r="20" fill="#e2203f" />
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} d="M24 24 L24 4 A20 20 0 0 1 34 6.7Z" fill={i % 2 ? "#141414" : "#e2203f"} transform={`rotate(${i * 30} 24 24)`} />
          ))}
          <circle cx="24" cy="24" r="11" fill="#1d1d1d" stroke={g} strokeWidth="2" />
          <circle cx="24" cy="24" r="4" fill={g} />
        </svg>
      );
    case "slots":
      return (
        <svg viewBox="0 0 48 48" width="52" height="52">{defs}
          {[4, 18, 32].map((x) => (
            <g key={x}><rect x={x} y="10" width="12" height="26" rx="3" fill="#f4f4f4" /><text x={x + 6} y="29" textAnchor="middle" fontSize="15" fontWeight="900" fill="#e2203f">7</text></g>
          ))}
        </svg>
      );
    case "candy":
      return (
        <svg viewBox="0 0 48 48" width="52" height="52">
          <defs>
            <radialGradient id="tile-candy" cx="38%" cy="32%" r="75%">
              <stop offset="0" stopColor="#ffd1ec" />
              <stop offset="0.45" stopColor="#ff5fb4" />
              <stop offset="1" stopColor="#b81f72" />
            </radialGradient>
          </defs>
          <rect x="22" y="30" width="4" height="16" rx="2" fill="#f4efe6" />
          <circle cx="24" cy="20" r="17" fill="url(#tile-candy)" />
          <path d="M24 20a2 2 0 0 1 4 0a4 4 0 0 1-8 0a6 6 0 0 1 12 0a8 8 0 0 1-16 0a10 10 0 0 1 20 0a12 12 0 0 1-24 0" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
          <ellipse cx="17" cy="10" rx="6" ry="3" fill="#fff" opacity="0.7" transform="rotate(-25 17 10)" />
        </svg>
      );
    case "crash":
      return (
        <svg viewBox="0 0 48 48" width="52" height="52"><path d="M24 4c3 8 12 12 12 24a12 12 0 0 1-24 0c0-6 3-9 5-12 1 4 3 5 4 5 0-7 3-12 3-17Z" fill="#ff8a1f" /><path d="M24 26c2 3 5 4 5 9a5 5 0 0 1-10 0c0-3 3-5 5-9Z" fill="#ffd34d" /></svg>
      );
    case "mines":
      return (
        <svg viewBox="0 0 48 48" width="52" height="52">{defs}
          <path d="M6 18 15 8h18l9 10-18 24Z" fill={g} />
          <path d="M15 8h18l-5 10h-8Z" fill="#e4ffc4" />
          <path d="M6 18h14l4 24ZM28 18h14L24 42Z" fill="#1d8f3c" opacity=".55" />
        </svg>
      );
    case "plinko":
      return (
        <svg viewBox="0 0 48 48" width="52" height="52">{defs}
          {[0, 1, 2, 3].flatMap((i) => Array.from({ length: i + 2 }, (_, j) => (
            <circle key={`${i}-${j}`} cx={24 + (j - (i + 1) / 2) * 8} cy={10 + i * 8} r="1.8" fill="#d6e0d8" />
          )))}
          {[0, 1, 2, 3, 4].map((k) => <rect key={k} x={24 + (k - 2) * 8 - 3.2} y="40" width="6.4" height="5" rx="1.5" fill={["#ff5a3d", "#ffd34d", "#7dff3a", "#ffd34d", "#ff5a3d"][k]} />)}
          <circle cx="28" cy="22" r="3.4" fill={g} />
        </svg>
      );
    case "live":
      return (
        <svg viewBox="0 0 48 48" width="52" height="52"><path d="M8 16 24 8l16 8v18l-16 8-16-8z" fill="#e2203f" /><path d="M8 16l16 8 16-8M24 24v18" stroke="#9e0f27" strokeWidth="2" fill="none" />{[[16, 14], [24, 17], [32, 14], [14, 28], [19, 33], [30, 31]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.2" fill="#fff" />)}</svg>
      );
    case "shows":
      return (
        <svg viewBox="0 0 48 48" width="52" height="52"><rect x="8" y="18" width="32" height="24" rx="3" fill="#ffc53d" /><rect x="6" y="13" width="36" height="8" rx="2" fill="#ff5470" /><rect x="21" y="13" width="6" height="29" fill="#ff5470" /><path d="M24 13c-4-8-12-6-8-1M24 13c4-8 12-6 8-1" stroke="#ff5470" strokeWidth="3" fill="none" /></svg>
      );
    case "cards":
      return (
        <svg viewBox="0 0 48 48" width="52" height="52">{defs}<rect x="10" y="9" width="20" height="30" rx="3" fill={g} transform="rotate(-14 20 24)" /><rect x="20" y="9" width="20" height="30" rx="3" fill="none" stroke={g} strokeWidth="3" transform="rotate(12 30 24)" /></svg>
      );
    default:
      return (
        <svg viewBox="0 0 48 48" width="52" height="52">{defs}<rect x="4" y="16" width="40" height="18" rx="9" fill={g} /><path d="M14 21v8M10 25h8" stroke="#0b1a0d" strokeWidth="3" /><circle cx="31" cy="23" r="2.5" fill="#0b1a0d" /><circle cx="36" cy="27" r="2.5" fill="#0b1a0d" /></svg>
      );
  }
};
