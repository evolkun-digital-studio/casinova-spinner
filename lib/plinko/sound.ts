/*
 * Plinko sound effects, synthesised with WebAudio (no audio files).
 * The AudioContext is created on the first sound, which always follows a click or key press.
 */

let ctx: AudioContext | null = null;
let lastTick = 0;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    try { ctx = new C(); } catch { return null; }
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function note(ac: AudioContext, freq: number, at: number, dur: number, gain: number, type: OscillatorType = "sine", to?: number) {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(ac.destination);
  o.start(at);
  o.stop(at + dur + 0.02);
}

/**
 * Soft peg tick. `row` / `rows` nudges the pitch down as the ball falls, with a little
 * random detune. Throttled so 20+ balls don't become noise.
 */
export function playTick(volume: number, row: number, rows: number) {
  if (volume <= 0) return;
  const now = performance.now();
  if (now - lastTick < 28) return;
  lastTick = now;
  const ac = audio();
  if (!ac) return;
  const f = 1500 - (row / rows) * 500 + (Math.random() - 0.5) * 120;
  note(ac, f, ac.currentTime, 0.05, 0.05 * volume, "triangle");
}

/** Ball lands in a bucket: low thud, brighter for better multipliers. */
export function playLand(volume: number, mult: number) {
  if (volume <= 0) return;
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime;
  note(ac, 220, t, 0.18, 0.22 * volume, "sine", 90);
  if (mult >= 1) note(ac, 660 + Math.min(mult, 9) * 60, t + 0.02, 0.22, 0.1 * volume, "triangle");
}

/** Big win (10x or more): rising arpeggio with a shimmer. */
export function playBigWin(volume: number) {
  if (volume <= 0) return;
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime;
  [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => note(ac, f, t + i * 0.08, 0.4, 0.18 * volume, "triangle"));
  [2093, 2637].forEach((f, i) => note(ac, f, t + 0.42 + i * 0.06, 0.6, 0.06 * volume));
}
