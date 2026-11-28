/*
 * Mines sound effects, synthesised with WebAudio so no audio files ship with the game.
 * The AudioContext is created lazily on the first sound, which always follows a user gesture.
 */

export type MinesSound = "click" | "gem" | "boom" | "cashout";

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    try {
      ctx = new C();
    } catch {
      return null;
    }
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** One enveloped oscillator note. */
function tone(
  ac: AudioContext, out: AudioNode, freq: number, at: number, dur: number,
  { type = "sine", gain = 0.3, to }: { type?: OscillatorType; gain?: number; to?: number } = {},
) {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(out);
  o.start(at);
  o.stop(at + dur + 0.02);
}

/**
 * Plays a sound. `volume` is 0–1. `step` (opened tiles so far) raises the gem pitch
 * a little with every pick so a streak sounds like it is climbing.
 */
export function playMinesSound(kind: MinesSound, volume: number, step = 0) {
  if (volume <= 0) return;
  const ac = audio();
  if (!ac) return;
  const out = ac.createGain();
  out.gain.value = Math.min(1, volume);
  out.connect(ac.destination);
  const t = ac.currentTime;

  switch (kind) {
    case "click":
      tone(ac, out, 520, t, 0.06, { type: "square", gain: 0.08 });
      break;
    case "gem": {
      const base = 880 * 2 ** (Math.min(step, 12) / 24);
      tone(ac, out, base, t, 0.35, { gain: 0.25 });
      tone(ac, out, base * 1.5, t + 0.05, 0.4, { gain: 0.16 });
      tone(ac, out, base * 3, t, 0.12, { type: "triangle", gain: 0.05 });
      break;
    }
    case "boom": {
      // filtered white-noise burst + falling sub thump
      const len = Math.floor(ac.sampleRate * 0.9);
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.5;
      const src = ac.createBufferSource();
      src.buffer = buf;
      const lp = ac.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(2400, t);
      lp.frequency.exponentialRampToValueAtTime(140, t + 0.8);
      const g = ac.createGain();
      g.gain.value = 0.9;
      src.connect(lp).connect(g).connect(out);
      src.start(t);
      tone(ac, out, 140, t, 0.6, { gain: 0.6, to: 38 });
      break;
    }
    case "cashout":
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(ac, out, f, t + i * 0.075, 0.32, { type: "triangle", gain: 0.2 }));
      tone(ac, out, 2093, t + 0.3, 0.5, { gain: 0.06 });
      break;
  }
  // free the per-sound gain node once everything has finished
  setTimeout(() => out.disconnect(), 1500);
}
