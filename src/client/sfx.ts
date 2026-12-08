// Tiny synthesized sounds (no audio files) and haptics.

const MUTE_KEY = 'fb:muted';
let ctx: AudioContext | null = null;

export const isMuted = (): boolean => {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
};

export const setMuted = (m: boolean) => {
  try {
    localStorage.setItem(MUTE_KEY, m ? '1' : '0');
  } catch {
    /* storage may be blocked */
  }
};

const audio = (): AudioContext | null => {
  if (isMuted()) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
};

const tone = (freq: number, at: number, dur: number, gain: number, type: OscillatorType = 'sine') => {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + at;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
};

/** Short filtered noise burst: chops, crackles, thuds. */
const noise = (at: number, dur: number, gain: number, freq: number, q = 1) => {
  const a = audio();
  if (!a) return;
  const len = Math.max(1, Math.floor(a.sampleRate * dur));
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = a.createGain();
  const t = a.currentTime + at;
  g.gain.setValueAtTime(gain, t);
  src.connect(f).connect(g).connect(a.destination);
  src.start(t);
};

const buzz = (ms: number | number[]) => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* not supported */
  }
};

export const sfx = {
  chop: () => {
    noise(0, 0.07, 0.5, 1800, 2);
    tone(180, 0, 0.09, 0.08, 'triangle');
    buzz(10);
  },
  undo: () => tone(520, 0, 0.08, 0.05, 'triangle'),
  deny: () => {
    tone(160, 0, 0.12, 0.06, 'square');
    buzz([8, 30, 8]);
  },
  ignite: () => {
    noise(0, 0.5, 0.35, 600, 0.6);
    tone(90, 0, 0.6, 0.08, 'sawtooth');
    buzz(20);
  },
  crackle: (n: number) => {
    for (let i = 0; i < Math.min(5, n); i++) noise(Math.random() * 0.15, 0.03, 0.18, 2500 + Math.random() * 2000, 3);
  },
  houseLost: () => {
    noise(0, 0.35, 0.45, 220, 0.8);
    buzz(30);
  },
  done: (stars: number) => {
    const notes = stars >= 3 ? [523, 659, 784, 1047] : stars === 2 ? [523, 659, 784] : stars === 1 ? [440, 523] : [330, 294];
    notes.forEach((f, i) => tone(f, i * 0.09, 0.55, 0.07));
    buzz(stars >= 3 ? [12, 40, 12, 40, 24] : 14);
  },
};
