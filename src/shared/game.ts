// Rules and helpers shared by the client and the server.

export const SCENES_PER_DAY = 5;
/** The scene is a 100 x 100 board, split into GRID x GRID heat bins. */
export const GRID = 25;
/** A tap within this distance (board units) of yours counts as "standing with you". */
export const MATCH_RADIUS = 9;

const EPOCH = Date.UTC(2026, 11, 1); // Common Ground #1 = Dec 1, 2026

export const todayKey = (d: Date = new Date()): string =>
  d.toISOString().slice(0, 10);

export const isDayKey = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

export const dayNumber = (day: string): number =>
  Math.floor((Date.parse(`${day}T00:00:00Z`) - EPOCH) / 86_400_000) + 1;

export const prettyDate = (day: string): string =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

export const prevDay = (day: string): string =>
  todayKey(new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000));

export const clamp = (v: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, v));

export const binOf = (x: number, y: number): [number, number] => [
  clamp(Math.floor((x / 100) * GRID), 0, GRID - 1),
  clamp(Math.floor((y / 100) * GRID), 0, GRID - 1),
];

export const binCenter = (b: number): number => ((b + 0.5) * 100) / GRID;

/** A heat bin: [column, row, taps]. */
export type HeatBin = [number, number, number];

/**
 * Share of the crowd (0-100) whose taps landed near (x, y).
 * `excludeOne` removes the player's own tap from the count.
 */
export const crowdShare = (
  heat: HeatBin[],
  x: number,
  y: number,
  excludeOne: boolean
): { pct: number; others: number } => {
  let total = 0;
  let near = 0;
  for (const [bx, by, c] of heat) {
    total += c;
    const dx = binCenter(bx) - x;
    const dy = binCenter(by) - y;
    if (dx * dx + dy * dy <= MATCH_RADIUS * MATCH_RADIUS) near += c;
  }
  if (excludeOne) {
    total -= 1;
    near -= 1;
  }
  if (total <= 0) return { pct: 0, others: 0 };
  return { pct: Math.round((Math.max(0, near) / total) * 100), others: total };
};

// ---- round modes ----

export const strHash = (str: string): number => {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

/** Scene 4 of every day is a twist: aim for an exact slice of the crowd. */
export const TWIST_SCENE = 3;
const TWIST_TARGETS = [10, 20, 25, 33] as const;
const TWIST_WORDS: Record<number, string> = {
  10: '1 in 10',
  20: '1 in 5',
  25: '1 in 4',
  33: '1 in 3',
};

export type RoundMode =
  | { kind: 'crowd' }
  | { kind: 'split'; target: number; words: string };

export const modeFor = (day: string, scene: number): RoundMode => {
  if (scene !== TWIST_SCENE) return { kind: 'crowd' };
  const target = TWIST_TARGETS[strHash(`twist:${day}`) % TWIST_TARGETS.length] ?? 25;
  return { kind: 'split', target, words: TWIST_WORDS[target] ?? `${target}%` };
};

/** Points 0-100 for one scene. 40% of the crowd on your spot = full marks. */
export const pointsFor = (mode: RoundMode, pct: number): number => {
  if (mode.kind === 'crowd') return clamp(Math.round(pct * 2.5), 0, 100);
  const miss = Math.abs(pct - mode.target);
  return clamp(Math.round(100 - (miss * 100) / mode.target), 0, 100);
};

export type Tier = { emoji: string; label: string };

export const tierOf = (pts: number, others: number): Tier => {
  if (others === 0) return { emoji: '⭐', label: 'Trailblazer' };
  if (pts >= 75) return { emoji: '🟪', label: 'Bullseye' };
  if (pts >= 45) return { emoji: '🟧', label: 'Close' };
  if (pts >= 15) return { emoji: '🟨', label: 'On the edge' };
  return { emoji: '⬜', label: 'Way off' };
};

/** Day score = average points over scenes where someone else had already played. */
export const dayScore = (
  results: { pts: number; others: number }[]
): { score: number; scored: number } => {
  const scored = results.filter((r) => r.others > 0);
  if (scored.length === 0) return { score: 0, scored: 0 };
  return {
    score: Math.round(scored.reduce((a, r) => a + r.pts, 0) / scored.length),
    scored: scored.length,
  };
};

export const dailyTitle = (score: number, scored = 1): string => {
  if (scored === 0) return 'Trailblazer';
  if (score >= 70) return 'Hivemind';
  if (score >= 45) return 'Crowd Reader';
  if (score >= 20) return 'Free Spirit';
  return 'Lone Wolf';
};

// ---- API shapes ----

export type Tap = { x: number; y: number };

export type StreakInfo = { streak: number; best: number; played: number };

export type StateResponse = {
  day: string;
  dayNumber: number;
  isToday: boolean;
  loggedIn: boolean;
  username: string | null;
  taps: (Tap | null)[];
  playersToday: number;
  streak: StreakInfo;
  shared: boolean;
  yesterday: Recap | null;
};

export type TapRequest = { scene: number; x: number; y: number };

export type TapResponse = {
  heat: HeatBin[];
  pct: number;
  pts: number;
  others: number;
};

export type SceneResult = {
  tap: Tap;
  heat: HeatBin[];
  pct: number;
  pts: number;
  others: number;
};

/** The day's most agreed-on scene, for the "yesterday" recap. */
export type Recap = {
  day: string;
  players: number;
  scene: number;
  heat: HeatBin[];
  peakShare: number;
};

export type LeaderRow = { name: string; score: number };

export type ResultsResponse = {
  scenes: SceneResult[];
  score: number;
  scored: number;
  players: number;
  rank: number | null;
  leaders: LeaderRow[];
  streak: StreakInfo;
  shared: boolean;
};

export type ShareResponse = { ok: boolean; message: string };

export type FlairResponse = { ok: boolean; message: string };

export const shareText = (
  day: string,
  results: { pts: number; others: number }[],
  streak: number
): string => {
  const row = results.map((r) => tierOf(r.pts, r.others).emoji).join('');
  const { score, scored } = dayScore(results);
  const streakPart = streak > 1 ? ` · 🔥 ${streak}-day streak` : '';
  const body =
    scored === 0
      ? `first to play — my taps are today's target (Trailblazer)`
      : `${score}/100 (${dailyTitle(score)})`;
  return `Common Ground #${dayNumber(day)} — ${row} — ${body}${streakPart}`;
};
