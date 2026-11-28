/*
 * Mines: pure game maths and RNG. No React here, so it can move to a server unchanged.
 *
 * 25 tiles, M mines (1–24). Payout after k safe picks:
 *   multiplier(k) = RTP × Π(i = 0..k−1) (25 − i) / (25 − M − i)
 * which is RTP divided by the chance of surviving k picks, i.e. a fair game with a 5% edge.
 */

export const TILES = 25;
export const MIN_MINES = 1;
export const MAX_MINES = TILES - 1;
export const DEFAULT_MINES = 7;
export const QUICK_MINES = [3, 5, 10, 20] as const;
export const RTP = 0.95;

/** Multiplier after `picks` safe tiles with `mines` mines, rounded to 2 decimals. */
export function multiplier(mines: number, picks: number): number {
  if (picks <= 0) return 1;
  let m = RTP;
  for (let i = 0; i < picks; i++) m *= (TILES - i) / (TILES - mines - i);
  // Nearest cent. The spec's check values (M=7 → 1.32, 1.86, 2.68) need rounding,
  // flooring would give 1.31 / 2.67. The epsilon absorbs float noise like 1.3249999.
  return Math.round(m * 100 + 1e-9) / 100;
}

/** Every reachable multiplier for this mine count: k = 1 … (25 − mines). */
export function ladder(mines: number): number[] {
  return Array.from({ length: TILES - mines }, (_, i) => multiplier(mines, i + 1));
}

export const gemsLeft = (mines: number, opened: number) => TILES - mines - opened;

/** Chance (in %) that the next tile is a mine. */
export const mineRisk = (mines: number, opened: number) => (mines / (TILES - opened)) * 100;

/** Unbiased integer in [0, n) from the browser's CSPRNG (rejection sampling, no modulo bias). */
function secureInt(n: number): number {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x1_0000_0000 / n) * n;
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % n;
  }
}

/**
 * Places the mines for one round: Fisher–Yates shuffle of 0..24, the first `mines`
 * positions are mines. Returns board[i] === true when tile i is a mine.
 */
export function placeMines(mines: number): boolean[] {
  const idx = Array.from({ length: TILES }, (_, i) => i);
  for (let i = TILES - 1; i > 0; i--) {
    const j = secureInt(i + 1);
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  const board = new Array<boolean>(TILES).fill(false);
  for (let i = 0; i < mines; i++) board[idx[i]] = true;
  return board;
}

/** One round. Money is in the wallet's base unit; `board` is fixed when the round starts. */
export type MinesRound = {
  id: number;
  stake: number;
  mines: number;
  board: boolean[];
  /** safe tiles opened, in click order */
  opened: number[];
  status: "playing" | "lost" | "won";
  /** the mine that ended a lost round */
  hit: number | null;
  auto: boolean;
};

export type MinesBet = { id: number; time: number; stake: number; mines: number; mult: number; payout: number; win: boolean };

export const clampMines = (m: number) => Math.min(MAX_MINES, Math.max(MIN_MINES, Math.round(m) || DEFAULT_MINES));

/** "x1.32", "x14.35", "x1,250.50" */
export const fmtMult = (m: number) =>
  `x${m.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** "28%", "29.17%" */
export const fmtPct = (p: number) => `${+p.toFixed(2)}%`;
