/** Lobby thumbnail: a small peg pyramid, a falling ball and coloured buckets (inline SVG). */
export function PlinkoThumb() {
  const rows = 5;
  const gap = 14;
  const pegs: [number, number][] = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j < i + 3; j++) pegs.push([60 + (j - (i + 2) / 2) * gap, 18 + i * 13]);
  const buckets = rows + 1;
  return (
    <svg viewBox="0 0 120 100" className="pk-thumb" aria-hidden>
      <defs>
        <radialGradient id="pk-thumb-ball" cx="35%" cy="35%" r="70%">
          <stop offset="0" stopColor="#f4ffe0" /><stop offset=".5" stopColor="#a6ff4d" /><stop offset="1" stopColor="#22b34a" />
        </radialGradient>
      </defs>
      <circle cx="60" cy="7" r="4.5" fill="#050505" stroke="#7dff3a" strokeWidth="1.2" />
      {pegs.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.7" fill="#d6e0d8" />)}
      {Array.from({ length: buckets }, (_, k) => {
        const d = Math.abs(k - rows / 2) / (rows / 2);
        return <rect key={k} x={60 + (k - rows / 2) * gap - 6} y="80" width="12" height="9" rx="2.5" fill={`hsl(${150 * (1 - d)} 95% 55%)`} />;
      })}
      <circle cx="67" cy="40" r="4" fill="url(#pk-thumb-ball)" style={{ filter: "drop-shadow(0 0 4px #7dff3a)" }} />
    </svg>
  );
}
