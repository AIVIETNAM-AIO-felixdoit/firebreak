// Tiny synthesized sounds (no audio files) and haptics.

const MUTE_KEY = 'cg:muted';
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

const buzz = (ms: number | number[]) => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* not supported */
  }
};

export const sfx = {
  tap: () => {
    tone(660, 0, 0.08, 0.08, 'triangle');
    buzz(8);
  },
  /** Patter of the crowd landing, then a chord sized to the score. */
  reveal: (pts: number) => {
    for (let i = 0; i < 9; i++) tone(900 + Math.random() * 500, i * 0.045, 0.05, 0.025, 'triangle');
    const base = pts >= 75 ? [523, 659, 784, 1047] : pts >= 45 ? [523, 659, 784] : pts >= 15 ? [440, 523] : [330];
    base.forEach((f, i) => tone(f, 0.5 + i * 0.07, 0.5, 0.07));
    buzz(pts >= 75 ? [12, 40, 12, 40, 20] : 12);
  },
  finish: () => {
    [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.09, 0.6, 0.06));
    buzz([10, 30, 10, 30, 30]);
  },
};
