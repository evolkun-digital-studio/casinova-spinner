/**
 * Original poster-style cover art for the lobby cards (inline SVG, 200×280).
 * The title and provider line are rendered in HTML over the bottom of each cover.
 */
export type CoverKind = "mines" | "plinko" | "roulette" | "jet" | "candy";

const Sparks = ({ color, seed }: { color: string; seed: number }) => (
  <g fill={color}>
    {Array.from({ length: 18 }, (_, i) => {
      const r = ((i * 97 + seed * 31) % 100) / 100;
      const s = ((i * 53 + seed * 17) % 100) / 100;
      return <circle key={i} cx={10 + r * 180} cy={10 + s * 170} r={0.6 + ((i + seed) % 3) * 0.6} opacity={0.35 + (i % 4) * 0.15} />;
    })}
  </g>
);

function Mines() {
  return (
    <>
      <defs>
        <radialGradient id="cv-mn-bg" cx="50%" cy="40%" r="75%"><stop offset="0" stopColor="#ff9a2e" /><stop offset=".45" stopColor="#a8340d" /><stop offset="1" stopColor="#1c0703" /></radialGradient>
        <linearGradient id="cv-mn-gem" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#e9ffd0" /><stop offset=".45" stopColor="#7dff3a" /><stop offset="1" stopColor="#13863a" /></linearGradient>
        <radialGradient id="cv-mn-bomb" cx="35%" cy="30%" r="70%"><stop offset="0" stopColor="#6b6b6b" /><stop offset=".5" stopColor="#262626" /><stop offset="1" stopColor="#050505" /></radialGradient>
      </defs>
      <rect width="200" height="280" fill="url(#cv-mn-bg)" />
      <Sparks color="#ffd28a" seed={1} />
      {/* grid tiles in the background */}
      <g opacity=".22" fill="#000">
        {Array.from({ length: 16 }, (_, i) => <rect key={i} x={14 + (i % 4) * 44} y={150 + Math.floor(i / 4) * 30} width="38" height="24" rx="5" />)}
      </g>
      {/* bomb */}
      <g transform="translate(132 78) rotate(18)">
        <path d="M6 -40 q12 -14 24 -6" stroke="#c9a46a" strokeWidth="3" fill="none" />
        <circle cx="31" cy="-46" r="7" fill="#ffe27a" opacity=".9" />
        <circle cx="31" cy="-46" r="13" fill="#ffb02e" opacity=".35" />
        <rect x="-6" y="-42" width="16" height="10" rx="2" fill="#3a3a3a" />
        <circle r="34" fill="url(#cv-mn-bomb)" />
        <ellipse cx="-11" cy="-13" rx="9" ry="6" fill="#fff" opacity=".25" />
      </g>
      {/* gem */}
      <g transform="translate(78 128)" style={{ filter: "drop-shadow(0 0 14px rgba(125,255,58,.7))" }}>
        <path d="M-46 -22 L-24 -48 L24 -48 L46 -22 L0 42 Z" fill="url(#cv-mn-gem)" />
        <path d="M-46 -22 L46 -22 M-24 -48 L-12 -22 L0 42 L12 -22 L24 -48 M-12 -22 L0 -48 L12 -22" stroke="#0b5a26" strokeWidth="1.6" fill="none" opacity=".55" />
        <path d="M-24 -48 L-12 -22 L-46 -22 Z" fill="#fff" opacity=".35" />
      </g>
    </>
  );
}

function Plinko() {
  const pegs: [number, number][] = [];
  for (let r = 0; r < 9; r++) for (let j = 0; j < r + 3; j++) pegs.push([100 + (j - (r + 2) / 2) * 17, 52 + r * 17]);
  const cols = ["#ff3d3d", "#ff7a1f", "#ffb21f", "#ffe01f", "#7dff3a", "#ffe01f", "#ffb21f", "#ff7a1f", "#ff3d3d"];
  return (
    <>
      <defs>
        <radialGradient id="cv-pk-bg" cx="50%" cy="25%" r="85%"><stop offset="0" stopColor="#3b2cff" /><stop offset=".5" stopColor="#1a0f8a" /><stop offset="1" stopColor="#060326" /></radialGradient>
        <radialGradient id="cv-pk-ball" cx="35%" cy="35%" r="70%"><stop offset="0" stopColor="#f4ffe0" /><stop offset=".5" stopColor="#a6ff4d" /><stop offset="1" stopColor="#22b34a" /></radialGradient>
      </defs>
      <rect width="200" height="280" fill="url(#cv-pk-bg)" />
      <Sparks color="#9fb4ff" seed={2} />
      {pegs.map(([x, y], i) => (
        <g key={i}>
          <rect x={x - 2.6} y={y - 5} width="5.2" height="9" rx="2.6" fill="#c9d4ff" />
          <rect x={x - 2.6} y={y - 5} width="5.2" height="3.5" rx="1.7" fill="#fff" />
        </g>
      ))}
      {cols.map((c, k) => <rect key={k} x={100 + (k - 4) * 17 - 7.5} y="210" width="15" height="11" rx="3" fill={c} opacity=".9" />)}
      <circle cx="100" cy="26" r="11" fill="url(#cv-pk-ball)" style={{ filter: "drop-shadow(0 0 12px #7dff3a)" }} />
      <circle cx="96" cy="22" r="3" fill="#fff" opacity=".7" />
    </>
  );
}

function Roulette() {
  const n = 18;
  return (
    <>
      <defs>
        <radialGradient id="cv-rl-bg" cx="50%" cy="38%" r="80%"><stop offset="0" stopColor="#d8243f" /><stop offset=".5" stopColor="#6d0b1c" /><stop offset="1" stopColor="#150206" /></radialGradient>
        <linearGradient id="cv-rl-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff0b0" /><stop offset=".5" stopColor="#e9c25a" /><stop offset="1" stopColor="#8a6216" /></linearGradient>
      </defs>
      <rect width="200" height="280" fill="url(#cv-rl-bg)" />
      <Sparks color="#ffd98a" seed={3} />
      <g transform="translate(100 112)">
        <circle r="74" fill="url(#cv-rl-gold)" />
        <circle r="66" fill="#2a0a0f" />
        {Array.from({ length: n }, (_, i) => {
          const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
          const p = (a: number, r: number) => `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`;
          return <path key={i} d={`M${p(a0, 64)} A64 64 0 0 1 ${p(a1, 64)} L${p(a1, 40)} A40 40 0 0 0 ${p(a0, 40)} Z`} fill={i === 0 ? "#12a050" : i % 2 ? "#0b0b0b" : "#d3173a"} stroke="#e9c25a" strokeWidth=".6" />;
        })}
        <circle r="38" fill="url(#cv-rl-gold)" />
        <circle r="26" fill="#5a3a0c" />
        <path d="M0 -30 L5 0 L0 30 L-5 0 Z M-30 0 L0 -5 L30 0 L0 5 Z" fill="url(#cv-rl-gold)" />
        <circle r="7" fill="#fff4c8" />
        <circle cx="38" cy="-48" r="6" fill="#fff" style={{ filter: "drop-shadow(0 0 6px #fff)" }} />
      </g>
    </>
  );
}

function Jet() {
  return (
    <>
      <defs>
        <linearGradient id="cv-jt-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0b1d4d" /><stop offset=".6" stopColor="#3a1a7a" /><stop offset="1" stopColor="#ff5a3c" /></linearGradient>
        <linearGradient id="cv-jt-trail" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#ff8a2e" stopOpacity="0" /><stop offset="1" stopColor="#ffd24d" /></linearGradient>
        <linearGradient id="cv-jt-body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#9fb0c8" /></linearGradient>
      </defs>
      <rect width="200" height="280" fill="url(#cv-jt-bg)" />
      <Sparks color="#ffffff" seed={4} />
      <path d="M0 230 Q80 200 120 120 L132 128 Q96 214 0 250 Z" fill="url(#cv-jt-trail)" opacity=".85" />
      <g transform="translate(136 92) rotate(-38)" style={{ filter: "drop-shadow(0 0 10px rgba(255,210,77,.6))" }}>
        <path d="M-42 0 Q-40 -9 -20 -9 L34 -6 Q50 0 34 6 L-20 9 Q-40 9 -42 0 Z" fill="url(#cv-jt-body)" />
        <path d="M-4 -7 L-22 -38 L-10 -38 L16 -6 Z M-4 7 L-22 38 L-10 38 L16 6 Z" fill="#d3173a" />
        <path d="M-38 -4 L-48 -20 L-40 -20 L-28 -5 Z" fill="#d3173a" />
        <ellipse cx="26" cy="-2" rx="9" ry="3.5" fill="#1d3b78" />
        <circle cx="-44" cy="0" r="6" fill="#ffd24d" />
      </g>
      <text x="100" y="196" textAnchor="middle" fontFamily="Roboto, sans-serif" fontWeight="900" fontSize="30" fill="#7dff3a" style={{ filter: "drop-shadow(0 0 8px rgba(125,255,58,.8))" }}>12.48x</text>
    </>
  );
}

function Candy() {
  const c = (x: number, y: number, r: number, fill: string, k: number) => (
    <g key={k} transform={`translate(${x} ${y})`}>
      <circle r={r} fill={fill} />
      <circle cx={-r * 0.35} cy={-r * 0.35} r={r * 0.32} fill="#fff" opacity=".55" />
    </g>
  );
  return (
    <>
      <defs>
        <radialGradient id="cv-cd-bg" cx="50%" cy="40%" r="80%"><stop offset="0" stopColor="#ff7ad9" /><stop offset=".5" stopColor="#a1238f" /><stop offset="1" stopColor="#24062a" /></radialGradient>
        <linearGradient id="cv-cd-rb" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#ff3d3d" /><stop offset=".25" stopColor="#ffd21f" /><stop offset=".5" stopColor="#7dff3a" /><stop offset=".75" stopColor="#3dc8ff" /><stop offset="1" stopColor="#b44dff" /></linearGradient>
      </defs>
      <rect width="200" height="280" fill="url(#cv-cd-bg)" />
      <Sparks color="#ffe0f6" seed={5} />
      <path d="M10 170 A90 90 0 0 1 190 170" stroke="url(#cv-cd-rb)" strokeWidth="12" fill="none" opacity=".85" strokeLinecap="round" />
      {/* wrapped candy */}
      <g transform="translate(100 104) rotate(-18)" style={{ filter: "drop-shadow(0 0 10px rgba(255,255,255,.4))" }}>
        <path d="M-34 0 L-56 -18 L-52 0 L-56 18 Z M34 0 L56 -18 L52 0 L56 18 Z" fill="#ffd21f" />
        <ellipse rx="36" ry="26" fill="#ff3d8a" />
        <path d="M-24 -18 Q0 0 -18 22 M-4 -26 Q20 -4 2 26 M16 -22 Q34 0 22 18" stroke="#fff" strokeWidth="5" fill="none" opacity=".85" />
      </g>
      {[c(42, 168, 15, "#3dc8ff", 1), c(158, 164, 16, "#7dff3a", 2), c(70, 206, 12, "#ffd21f", 3), c(134, 208, 13, "#b44dff", 4), c(38, 60, 9, "#ffd21f", 5), c(166, 54, 11, "#3dc8ff", 6)]}
    </>
  );
}

const ART: Record<CoverKind, () => React.JSX.Element> = { mines: Mines, plinko: Plinko, roulette: Roulette, jet: Jet, candy: Candy };

export function Cover({ kind }: { kind: CoverKind }) {
  const Art = ART[kind];
  return (
    <svg viewBox="0 0 200 280" preserveAspectRatio="xMidYMid slice" className="cv" aria-hidden>
      <Art />
    </svg>
  );
}
