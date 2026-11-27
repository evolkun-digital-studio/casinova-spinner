// Quick fairness check for Jet Rush. Uses the same crash code as the game.
//   node --experimental-strip-types scripts/sim-crash.mjs [rounds]
import { newRound } from "../lib/crash.ts";

const N = Number(process.argv[2]) || 100_000;
const TARGET = 2;

let paid = 0;
let instant = 0;
let below1_01raw = 0;
let sum = 0;
let max = 0;

for (let i = 0; i < N; i++) {
  const { crash, u } = newRound();
  // auto cash-out at 2.00x wins when the round reaches 2.00x
  if (crash >= TARGET) paid += TARGET;
  if (crash === 1) instant++;
  if (0.97 / (1 - u) < 1) below1_01raw++;
  sum += Math.min(crash, 1000);
  if (crash > max) max = crash;
}

const pct = (x) => `${((x / N) * 100).toFixed(2)}%`;
console.log(`rounds simulated            ${N.toLocaleString("en-US")}`);
console.log(`avg return, cash out at 2x  ${(paid / N).toFixed(4)}   (expected 0.97)`);
console.log(`1.00x instant crashes       ${pct(instant)}`);
console.log(`  of which house edge (<1x) ${pct(below1_01raw)}   (expected 3%)`);
console.log(`  floored from 1.00–1.01x   ${pct(instant - below1_01raw)}`);
console.log(`highest crash seen          ${max.toFixed(2)}x`);
