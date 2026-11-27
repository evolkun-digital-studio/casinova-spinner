/**
 * Jet Rush crash math. Pure functions only, so the game and the dev simulation
 * (scripts/sim-crash.mjs) use exactly the same code.
 *
 * The crash point comes ONLY from `crashFromUnit`, drawn once per round from a fresh
 * random seed. Nothing here (or in the game) looks at the player's bets.
 */

/** growth rate: m(t) = e^(RATE · t), t in seconds (≈2x at 10s, ≈10x at 33s) */
export const RATE = 0.07;
export const HOUSE_EDGE = 0.03;

export const WAIT_MS = 6000;
export const CRASHED_MS = 3000;

/** live multiplier at `t` seconds into the flight, floored to 2 decimals like the display */
export const multiplierAt = (t: number) => Math.floor(Math.exp(RATE * Math.max(0, t)) * 100) / 100;
/** raw (unfloored) multiplier for smooth drawing */
export const rawMultiplierAt = (t: number) => Math.exp(RATE * Math.max(0, t));
/** seconds needed to reach multiplier `m` */
export const timeFor = (m: number) => Math.log(Math.max(1, m)) / RATE;

/**
 * The fair crash formula with a 3% house edge.
 * `u` is a uniform number in [0, 1).
 */
export function crashFromUnit(u: number) {
  return Math.max(1, Math.floor(((1 - HOUSE_EDGE) / (1 - u)) * 100) / 100);
}

export type RoundSeed = {
  /** 64 hex chars; the first 8 are the 32-bit word that sets the crash point */
  seed: string;
  /** u = first word / 2^32 */
  u: number;
  crash: number;
};

const hex8 = (n: number) => n.toString(16).padStart(8, "0");

/**
 * Draws a round: 8 random 32-bit words from crypto.getRandomValues form the server seed.
 * The first word is exactly `crypto.getRandomValues(new Uint32Array(1))[0]` from the spec,
 * so u = word0 / 2^32 and anyone holding the revealed seed can recompute the crash point.
 */
export function newRound(): RoundSeed {
  const words = crypto.getRandomValues(new Uint32Array(8));
  const u = words[0] / 2 ** 32;
  return { seed: Array.from(words, hex8).join(""), u, crash: crashFromUnit(u) };
}

/** Recomputes the crash point from a revealed seed (what the "Round details" modal shows). */
export function crashFromSeed(seed: string) {
  const u = parseInt(seed.slice(0, 8), 16) / 2 ** 32;
  return { u, crash: crashFromUnit(u) };
}

/** SHA-256 of the seed string (UTF-8), hex. Shown before the round as the commitment. */
export async function sha256Hex(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

export type Tier = "low" | "mid" | "high";
/** blue < 2x, purple 2–10x, magenta ≥ 10x */
export const tierOf = (m: number): Tier => (m < 2 ? "low" : m < 10 ? "mid" : "high");
export const TIER_COLOR: Record<Tier, string> = { low: "#34b4ff", mid: "#913ef8", high: "#c017b4" };

export const fmtX = (m: number) => `${m.toFixed(2)}x`;
