/*
 * Sweet Burst: pure game engine (no React). The UI replays the steps this produces,
 * and the RTP simulation runs exactly the same code.
 *
 * Grid: 6 columns x 5 rows, stored column-major: grid[col][row], row 0 = top.
 * Pays anywhere: 8+ of one candy anywhere on the grid wins. Winners pop, the rest
 * tumble down, new candies drop in, repeat. Rainbow multiplier candies never pop;
 * when a spin has a win, every multiplier on the final grid is summed and applied.
 */

export const COLS = 6;
export const ROWS = 5;
export const MIN_MATCH = 8;
export const MAX_WIN_X = 5000;

export type SymbolKey = "heart" | "star" | "gumdrop" | "jelly" | "wrapped" | "swirl" | "bean" | "mint";

export type SymbolDef = {
  key: SymbolKey;
  name: string;
  /** payout as multiple of the bet for 8-9 / 10-11 / 12+ */
  pays: [number, number, number];
  /** relative draw weight. Tuned with simulate(): ~95.0% RTP over 800k spins, ~29% hit rate. */
  weight: number;
};

/** index in this array = symbol id. Highest pay first. */
export const SYMBOLS: SymbolDef[] = [
  { key: "heart", name: "Heart", pays: [10, 25, 50], weight: 6.3 },
  { key: "star", name: "Star", pays: [2.5, 10, 25], weight: 8.3 },
  { key: "gumdrop", name: "Gumdrop", pays: [2, 5, 15], weight: 9.3 },
  { key: "jelly", name: "Jelly Square", pays: [1.5, 2, 12], weight: 10 },
  { key: "wrapped", name: "Wrapped Candy", pays: [1, 1.5, 10], weight: 11 },
  { key: "swirl", name: "Swirl Lollipop", pays: [0.8, 1.2, 8], weight: 11.7 },
  { key: "bean", name: "Jelly Bean", pays: [0.5, 1, 5], weight: 12.7 },
  { key: "mint", name: "Mint", pays: [0.4, 0.9, 4], weight: 13.7 },
];

/** symbol id used for the rainbow multiplier candy */
export const MULT = -1;
export const MULT_CHANCE = 0.01;
/** [value, weight] */
export const MULT_VALUES: [number, number][] = [
  [2, 50], [3, 24], [4, 12], [5, 6], [6, 3], [8, 2], [10, 1.2], [12, 0.7], [15, 0.4], [20, 0.2], [25, 0.1], [50, 0.04],
];

export type Cell = { id: number; s: number; m: number };
export type Grid = Cell[][];
export type TumbleWin = { s: number; count: number; pay: number };
export type Step = {
  /** wins in this tumble, paid as multiple of the bet */
  wins: TumbleWin[];
  /** ids of the candies that pop */
  popped: number[];
  /** grid after the tumble + refill */
  grid: Grid;
};
export type SpinResult = {
  initial: Grid;
  steps: Step[];
  /** sum of tumble pays, x bet, before multipliers */
  baseX: number;
  /** summed multiplier (0 when none on the final grid) */
  multSum: number;
  /** final win, x bet */
  totalX: number;
};

type Rng = () => number;

const SYM_TOTAL = SYMBOLS.reduce((a, s) => a + s.weight, 0);
const MULT_TOTAL = MULT_VALUES.reduce((a, [, w]) => a + w, 0);

export function payFor(s: number, count: number) {
  if (count < MIN_MATCH) return 0;
  const p = SYMBOLS[s].pays;
  return count >= 12 ? p[2] : count >= 10 ? p[1] : p[0];
}

export function createIds(start = 1) {
  let n = start;
  return () => n++;
}

function drawCell(rng: Rng, id: () => number): Cell {
  if (rng() < MULT_CHANCE) {
    let r = rng() * MULT_TOTAL;
    for (const [v, w] of MULT_VALUES) {
      if ((r -= w) < 0) return { id: id(), s: MULT, m: v };
    }
    return { id: id(), s: MULT, m: 2 };
  }
  let r = rng() * SYM_TOTAL;
  for (let i = 0; i < SYMBOLS.length; i++) {
    if ((r -= SYMBOLS[i].weight) < 0) return { id: id(), s: i, m: 0 };
  }
  return { id: id(), s: SYMBOLS.length - 1, m: 0 };
}

export function randomGrid(rng: Rng, id: () => number): Grid {
  return Array.from({ length: COLS }, () => Array.from({ length: ROWS }, () => drawCell(rng, id)));
}

/** Plays one full spin, including every tumble. */
export function playSpin(rng: Rng = Math.random, id: () => number = createIds()): SpinResult {
  const initial = randomGrid(rng, id);
  let grid = initial;
  const steps: Step[] = [];
  let baseX = 0;

  for (;;) {
    const counts = new Array(SYMBOLS.length).fill(0);
    for (const col of grid) for (const c of col) if (c.s >= 0) counts[c.s]++;
    const wins: TumbleWin[] = [];
    counts.forEach((count, s) => {
      if (count >= MIN_MATCH) wins.push({ s, count, pay: payFor(s, count) });
    });
    if (!wins.length) break;

    const hit = new Set(wins.map((w) => w.s));
    const popped: number[] = [];
    const next: Grid = grid.map((col) => {
      const keep = col.filter((c) => {
        if (c.s >= 0 && hit.has(c.s)) {
          popped.push(c.id);
          return false;
        }
        return true;
      });
      const fresh = Array.from({ length: ROWS - keep.length }, () => drawCell(rng, id));
      return [...fresh, ...keep];
    });
    baseX += wins.reduce((a, w) => a + w.pay, 0);
    steps.push({ wins, popped, grid: next });
    grid = next;
  }

  let multSum = 0;
  for (const col of grid) for (const c of col) if (c.s === MULT) multSum += c.m;
  const raw = baseX > 0 && multSum > 0 ? baseX * multSum : baseX;
  const totalX = Math.min(MAX_WIN_X, Math.round(raw * 100) / 100);
  return { initial, steps, baseX, multSum, totalX };
}

/** Monte-Carlo RTP check. Returns stats in units of "x bet". */
export function simulate(spins = 100_000, rng: Rng = Math.random) {
  let paid = 0;
  let hits = 0;
  let big = 0;
  let mega = 0;
  let max = 0;
  const noIds = () => 0;
  for (let i = 0; i < spins; i++) {
    const r = playSpin(rng, noIds);
    paid += r.totalX;
    if (r.totalX > 0) hits++;
    if (r.totalX >= 20) big++;
    if (r.totalX >= 50) mega++;
    if (r.totalX > max) max = r.totalX;
  }
  return { spins, rtp: paid / spins, hitRate: hits / spins, bigRate: big / spins, megaRate: mega / spins, max };
}
