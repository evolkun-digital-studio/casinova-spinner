// European single-zero wheel, clockwise from 0
export const WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24,
  16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

export type PocketColor = "red" | "black" | "green";

export const colorOf = (n: number): PocketColor =>
  n === 0 ? "green" : RED.has(n) ? "red" : "black";

/**
 * Bet keys:
 *  n:17          straight up
 *  dozen:1..3    1st/2nd/3rd 12
 *  col:1..3      column (col:1 = 1,4,7…  col:3 = 3,6,9…)
 *  red | black | odd | even | low | high
 */
export type BetKey = string;

/**
 * Total return multiplier (stake included). 0 = lost.
 * `lucky` maps lucky numbers to their boosted straight-up multiplier (e.g. 17 → 300 pays 300:1).
 */
export function betReturn(key: BetKey, n: number, lucky: Record<number, number> = {}): number {
  if (key.startsWith("n:")) {
    if (Number(key.slice(2)) !== n) return 0;
    return lucky[n] ? lucky[n] + 1 : 36;
  }
  if (n === 0) return 0;
  if (key.startsWith("dozen:")) return Math.ceil(n / 12) === Number(key.slice(6)) ? 3 : 0;
  if (key.startsWith("col:")) {
    const c = Number(key.slice(4));
    return ((n - 1) % 3) + 1 === c ? 3 : 0;
  }
  switch (key) {
    case "red": return colorOf(n) === "red" ? 2 : 0;
    case "black": return colorOf(n) === "black" ? 2 : 0;
    case "odd": return n % 2 === 1 ? 2 : 0;
    case "even": return n % 2 === 0 ? 2 : 0;
    case "low": return n <= 18 ? 2 : 0;
    case "high": return n >= 19 ? 2 : 0;
  }
  return 0;
}

/** Small deterministic PRNG so server and client render the same seed data. */
export function mulberry32(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const formatCredits = (v: number) =>
  v.toLocaleString("en-IN", { maximumFractionDigits: 0 });

export const shortChip = (v: number) => (v >= 1000 ? `${v / 1000}K` : String(v));

/**
 * Picks the pocket the ball will land in.
 * - No bets, or winRate null → uniform 0–36 (fair).
 * - Otherwise, with probability winRate pick a number that returns more than the total stake
 *   (net profit for the player), else one that doesn't. Lucky multipliers are drawn later and
 *   are not considered here.
 */
export function pickTarget(
  bets: Record<BetKey, number>,
  winRate: number | null,
  rng: () => number = Math.random
): number {
  const entries = Object.entries(bets).filter(([, v]) => v > 0);
  if (winRate === null || entries.length === 0) return Math.floor(rng() * 37);

  const staked = entries.reduce((a, [, v]) => a + v, 0);
  const returns = Array.from({ length: 37 }, (_, n) =>
    entries.reduce((a, [k, v]) => a + v * betReturn(k, n, {}), 0)
  );
  const winners: number[] = [];
  const losers: number[] = [];
  returns.forEach((r, n) => (r > staked + 1e-9 ? winners : losers).push(n));
  const from = (a: number[]) => a[Math.floor(rng() * a.length)];

  if (winners.length === 0) {
    const best = Math.max(...returns);
    return from(returns.flatMap((r, n) => (r === best ? [n] : [])));
  }
  if (losers.length === 0) return from(winners);
  return rng() < winRate ? from(winners) : from(losers);
}
