/*
 * Plinko multiplier tables: one per row count (8–16) and risk level.
 *
 * Only the left half (edge → centre) is written; `table()` mirrors it, so every table is
 * symmetric with ROWS + 1 buckets and the highest multipliers on the edges.
 *
 * RTP = Σ multiplier[k] × C(ROWS, k) / 2^ROWS  (the ball's bucket is Binomial(ROWS, ½)).
 * Every table is kept between 97% and 99%; `rtpReport()` prints them in development.
 */

export type Risk = "low" | "medium" | "high";
export const RISKS: Risk[] = ["low", "medium", "high"];
export const MIN_ROWS = 8;
export const MAX_ROWS = 16;
export const ROW_OPTIONS = Array.from({ length: MAX_ROWS - MIN_ROWS + 1 }, (_, i) => MIN_ROWS + i);

/** Left halves including the centre bucket(s). */
const HALVES: Record<number, Record<Risk, number[]>> = {
  8: { low: [5.6, 2.1, 1.1, 1, 0.5], medium: [13, 3, 1.3, 0.7, 0.4], high: [29, 3.9, 1.5, 0.3, 0.2] },
  9: { low: [5.6, 2, 1.6, 1, 0.7], medium: [17, 4, 1.7, 0.9, 0.5], high: [42, 7, 2, 0.6, 0.2] },
  10: { low: [8.7, 3, 1.4, 1.1, 1, 0.5], medium: [22, 5, 2, 1.4, 0.6, 0.4], high: [75, 10, 3, 0.9, 0.3, 0.2] },
  11: { low: [8.3, 3, 1.9, 1.3, 1, 0.7], medium: [23, 6, 3, 1.8, 0.7, 0.5], high: [115, 14, 5.2, 1.4, 0.4, 0.2] },
  12: { low: [10, 3, 1.6, 1.4, 1.1, 1, 0.5], medium: [33, 11, 4, 2, 1.1, 0.6, 0.3], high: [160, 24, 8.1, 2, 0.7, 0.2, 0.2] },
  13: { low: [8.1, 4, 3, 1.9, 1.2, 0.9, 0.7], medium: [43, 13, 6, 3, 1.3, 0.7, 0.4], high: [250, 37, 11, 4, 1, 0.2, 0.2] },
  14: { low: [7, 4, 1.9, 1.4, 1.3, 1.1, 1, 0.5], medium: [58, 15, 7, 4, 1.9, 1, 0.5, 0.2], high: [420, 56, 18, 5, 1.9, 0.3, 0.2, 0.2] },
  15: { low: [14, 8, 3, 2, 1.5, 1.1, 1, 0.7], medium: [88, 18, 11, 5, 3, 1.3, 0.5, 0.3], high: [600, 83, 27, 8, 3, 0.5, 0.2, 0.2] },
  16: {
    low: [16, 9, 2, 1.4, 1.4, 1.2, 1.1, 1, 0.5],
    medium: [110, 41, 10, 5, 3, 1.5, 1, 0.5, 0.3],
    high: [1000, 130, 26, 9, 4, 2, 0.2, 0.2, 0.2],
  },
};

const cache = new Map<string, number[]>();

/** Full symmetric table, ROWS + 1 multipliers, index = bucket = number of "right" bounces. */
export function table(rows: number, risk: Risk): number[] {
  const key = `${rows}-${risk}`;
  let t = cache.get(key);
  if (!t) {
    const half = HALVES[rows][risk];
    // even rows: a single centre bucket (don't mirror it twice)
    const mirror = rows % 2 === 0 ? half.slice(0, -1) : half;
    t = [...half, ...mirror.reverse()];
    cache.set(key, t);
  }
  return t;
}

/** n choose k, exact for n ≤ 16. */
export function choose(n: number, k: number): number {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
}

/** Return to player of one table (0.99 = 99%). */
export function rtp(rows: number, risk: Risk): number {
  return table(rows, risk).reduce((s, m, k) => s + (m * choose(rows, k)) / 2 ** rows, 0);
}

/** Every table's RTP in %, e.g. { "8 rows": { low: "98.98%", … } }. */
export function rtpReport() {
  return Object.fromEntries(
    ROW_OPTIONS.map((r) => [`${r} rows`, Object.fromEntries(RISKS.map((k) => [k, `${(rtp(r, k) * 100).toFixed(2)}%`]))]),
  );
}

/** Bucket label: "1000x", "29x", "1.5x", "0.2x". */
export const fmtX = (m: number) => `${m >= 100 ? Math.round(m) : +m.toFixed(2)}x`;
