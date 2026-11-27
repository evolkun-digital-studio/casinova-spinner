/*
 * Flat poker chip: solid disc, 6 white edge blocks (every 60°), 12 inner dashes (every 30°),
 * a white ring and the value in the centre. A darker band under the face gives it thickness.
 */

const P = (r: number, d: number) => {
  const t = (d * Math.PI) / 180;
  return `${(50 + r * Math.sin(t)).toFixed(2)} ${(50 - r * Math.cos(t)).toFixed(2)}`;
};
// edge blocks: r 35.8 → 45.6, ±9.5°
const block = (a: number) =>
  `M${P(35.8, a - 9.5)} L${P(45.6, a - 9.5)} A45.6 45.6 0 0 1 ${P(45.6, a + 9.5)} L${P(35.8, a + 9.5)} A35.8 35.8 0 0 0 ${P(35.8, a - 9.5)}Z`;
// inner dashes: r 27.6 → 31.1, ±8°
const dash = (a: number) =>
  `M${P(27.6, a - 8)} L${P(31.1, a - 8)} A31.1 31.1 0 0 1 ${P(31.1, a + 8)} L${P(27.6, a + 8)} A27.6 27.6 0 0 0 ${P(27.6, a - 8)}Z`;

export const CHIP_COLORS: Record<number, string> = {
  10: "#2142DD", 50: "#C53E43", 100: "#4FAE4A", 500: "#1B1C1B", 1000: "#6F3FC4", 5000: "#C9971C",
};

const TIERS = Object.keys(CHIP_COLORS).map(Number).sort((a, b) => a - b);

/** highest chip value ≤ amount (base INR), so a ₹1,500 stack uses the 1K colour */
export const chipTierValue = (amount: number) =>
  TIERS.reduce((best, t) => (t <= amount + 1e-6 ? t : best), TIERS[0]);

/** edge band under the face: ~3px at the 48px button size */
const EDGE = 6;

/** darken a #rrggbb colour by mixing it toward black */
const shade = (hex: string, k = 0.45) => {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.round(v * (1 - k)).toString(16).padStart(2, "0");
  return `#${c(n >> 16)}${c((n >> 8) & 255)}${c(n & 255)}`;
};

export default function Chip({ value, size = 48, label }: { value: number; size?: number; label?: string }) {
  const color = CHIP_COLORS[value] ?? "#1B1C1B";
  const text = label ?? (value >= 1000 ? `${value / 1000}K` : String(value));
  return (
    <svg className="chip-svg" viewBox={`0 0 100 ${100 + EDGE}`} width={size} height={(size * (100 + EDGE)) / 100} aria-hidden>
      <circle cx="50" cy={50 + EDGE} r="48" fill={shade(color)} />
      <circle cx="50" cy="50" r="48" fill={color} />
      {[0, 60, 120, 180, 240, 300].map((a) => <path key={a} d={block(a)} fill="#fff" />)}
      {Array.from({ length: 12 }, (_, i) => <path key={i} d={dash(i * 30)} fill="#fff" />)}
      <circle cx="50" cy="50" r="23.85" fill="none" stroke="#fff" strokeWidth="2.3" />
      <text
        x="50"
        y="51"
        textAnchor="middle"
        dominantBaseline="central"
        fill="#fff"
        fontFamily="'Roboto Condensed', Arial, sans-serif"
        fontWeight="700"
        // "5K" / "500" span ~40% of the chip width; longer labels step down to stay inside the ring
        fontSize={text.length >= 5 ? 16 : text.length === 4 ? 21 : text.length === 3 ? 27 : 36}
      >
        {text}
      </text>
    </svg>
  );
}
