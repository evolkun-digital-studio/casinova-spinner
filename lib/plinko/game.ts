/*
 * Plinko outcome. The result is decided here, before any animation:
 * one fair left/right choice per row from crypto.getRandomValues, and the bucket is the
 * number of "right" moves (0 … rows), so buckets follow Binomial(rows, ½).
 * The board only animates this path; it never decides anything.
 */

export type PlinkoDrop = {
  /** true = the ball goes right after the peg in that row */
  path: boolean[];
  /** bucket index = number of rights */
  bucket: number;
};

export function rollPath(rows: number): PlinkoDrop {
  const bytes = new Uint8Array(rows);
  crypto.getRandomValues(bytes);
  // the lowest bit of a uniform byte is an unbiased coin
  const path = Array.from(bytes, (b) => (b & 1) === 1);
  return { path, bucket: path.filter(Boolean).length };
}

/**
 * Test mode ("Always win"): re-roll the fair path until it lands in a bucket that pays more
 * than the bet. Among winning buckets the odds stay proportional to the fair ones.
 */
export function rollWinningPath(rows: number, mults: number[]): PlinkoDrop {
  for (;;) {
    const d = rollPath(rows);
    if (mults[d.bucket] > 1) return d;
  }
}

/** Sample a bucket without a path (used for the simulated "All Bets" feed). */
export const rollBucket = (rows: number) => rollPath(rows).bucket;

export const BIG_WIN = 10;
