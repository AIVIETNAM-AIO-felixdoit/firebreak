import { redis } from '@devvit/web/server';
import {
  GRID,
  SCENES_PER_DAY,
  binOf,
  crowdShare,
  dayScore,
  modeFor,
  pointsFor,
  prevDay,
  type HeatBin,
  type StreakInfo,
  type Tap,
} from '../../shared/game';

const k = {
  heat: (day: string, s: number) => `cg:${day}:s${s}:heat`,
  taps: (day: string, user: string) => `cg:${day}:taps:${user}`,
  players: (day: string) => `cg:${day}:players`,
  board: (day: string) => `cg:${day}:board`,
  shared: (day: string, user: string) => `cg:${day}:shared:${user}`,
  streak: (user: string) => `cg:streak:${user}`,
  pin: (postId: string) => `cg:pin:${postId}`,
  posted: (day: string) => `cg:posted:${day}`,
  postOf: (day: string) => `cg:post:${day}`,
};
export const keys = k;

export const readHeat = async (day: string, s: number): Promise<HeatBin[]> => {
  const raw = await redis.hGetAll(k.heat(day, s));
  const out: HeatBin[] = [];
  for (const [field, val] of Object.entries(raw)) {
    const [bx, by] = field.split(',').map(Number);
    const c = Number(val);
    if (bx === undefined || by === undefined || !(c > 0)) continue;
    if (bx < 0 || by < 0 || bx >= GRID || by >= GRID) continue;
    out.push([bx, by, c]);
  }
  return out;
};

export const readTaps = async (
  day: string,
  user: string
): Promise<(Tap | null)[]> => {
  const raw = await redis.hGetAll(k.taps(day, user));
  const out: (Tap | null)[] = [];
  for (let s = 0; s < SCENES_PER_DAY; s++) {
    const v = raw[`s${s}`];
    if (!v) {
      out.push(null);
      continue;
    }
    const [x, y] = v.split(',').map(Number);
    out.push(x !== undefined && y !== undefined ? { x, y } : null);
  }
  return out;
};

/** Records a tap once per user and scene. Returns false if already tapped. */
export const recordTap = async (
  day: string,
  user: string,
  s: number,
  tap: Tap
): Promise<boolean> => {
  const fresh = await redis.hSetNX(
    k.taps(day, user),
    `s${s}`,
    `${tap.x.toFixed(1)},${tap.y.toFixed(1)}`
  );
  if (!fresh) return false;
  const [bx, by] = binOf(tap.x, tap.y);
  await redis.hIncrBy(k.heat(day, s), `${bx},${by}`, 1);
  return true;
};

export const playersOn = async (day: string): Promise<number> =>
  Number((await redis.get(k.players(day))) ?? 0);

export const markFinished = async (day: string): Promise<void> => {
  await redis.incrBy(k.players(day), 1);
};

export const readStreak = async (
  user: string,
  today: string
): Promise<StreakInfo & { last: string | null }> => {
  const raw = await redis.hGetAll(k.streak(user));
  const last = raw.last ?? null;
  let streak = Number(raw.streak ?? 0);
  // A streak is only alive if the last finished day is today or yesterday.
  if (last && last !== today && last !== prevDay(today)) streak = 0;
  return {
    streak,
    best: Number(raw.best ?? 0),
    played: Number(raw.played ?? 0),
    last,
  };
};

export const bumpStreak = async (
  user: string,
  day: string,
  today: string
): Promise<void> => {
  const cur = await readStreak(user, today);
  const played = cur.played + 1;
  // Only today's (or yesterday's) puzzle moves the streak; archive plays just count.
  if (day !== today && day !== prevDay(today)) {
    await redis.hSet(k.streak(user), { played: String(played) });
    return;
  }
  if (cur.last && cur.last >= day) {
    await redis.hSet(k.streak(user), { played: String(played) });
    return;
  }
  const streak = cur.last === prevDay(day) ? cur.streak + 1 : 1;
  await redis.hSet(k.streak(user), {
    last: day,
    streak: String(streak),
    best: String(Math.max(cur.best, streak)),
    played: String(played),
  });
};

export type Scored = {
  tap: Tap;
  heat: HeatBin[];
  pct: number;
  pts: number;
  others: number;
};

export const scoreDay = async (
  day: string,
  taps: Tap[]
): Promise<{ scenes: Scored[]; score: number; scored: number }> => {
  const scenes = await Promise.all(
    taps.map(async (tap, s) => {
      const heat = await readHeat(day, s);
      const { pct, others } = crowdShare(heat, tap.x, tap.y, true);
      return { tap, heat, pct, pts: pointsFor(modeFor(day, s), pct), others };
    })
  );
  return { scenes, ...dayScore(scenes) };
};

export const setBoard = async (
  day: string,
  name: string,
  score: number
): Promise<void> => {
  await redis.zAdd(k.board(day), { member: name, score });
};

export const readBoard = async (
  day: string,
  name: string | null
): Promise<{ leaders: { name: string; score: number }[]; rank: number | null }> => {
  const top = await redis.zRange(k.board(day), 0, 9, {
    by: 'rank',
    reverse: true,
  });
  let rank: number | null = null;
  if (name) {
    const r = await redis.zRank(k.board(day), name);
    const n = await redis.zCard(k.board(day));
    if (r !== undefined) rank = n - r;
  }
  return {
    leaders: top.map((m) => ({ name: m.member, score: m.score })),
    rank,
  };
};

export const hasShared = async (day: string, user: string): Promise<boolean> =>
  Boolean(await redis.get(k.shared(day, user)));

export const setShared = async (day: string, user: string): Promise<void> => {
  await redis.set(k.shared(day, user), '1');
};

export const getPin = async (postId: string): Promise<string | undefined> =>
  redis.get(k.pin(postId));

export const setPin = async (postId: string, commentId: string) =>
  redis.set(k.pin(postId), commentId);

export const claimPosted = async (day: string): Promise<boolean> => {
  const ok = await redis.set(k.posted(day), '1', { nx: true });
  return Boolean(ok);
};

export const setPostOf = async (day: string, postId: string) =>
  redis.set(k.postOf(day), postId);

export const getPostOf = async (day: string): Promise<string | undefined> =>
  redis.get(k.postOf(day));

/** The scene the crowd agreed on most, by the share of taps in its busiest spot. */
export const recapOf = async (
  day: string
): Promise<{ scene: number; heat: HeatBin[]; peakShare: number; players: number } | null> => {
  const players = await playersOn(day);
  if (players < 2) return null;
  let best: { scene: number; heat: HeatBin[]; peakShare: number } | null = null;
  for (let s = 0; s < SCENES_PER_DAY; s++) {
    if (modeFor(day, s).kind !== 'crowd') continue;
    const heat = await readHeat(day, s);
    let total = 0;
    let peak = 0;
    for (const [bx, by] of heat) {
      // Taps that landed near this bin's centre.
      const { pct } = crowdShare(heat, ((bx + 0.5) * 100) / GRID, ((by + 0.5) * 100) / GRID, false);
      peak = Math.max(peak, pct);
    }
    for (const [, , c] of heat) total += c;
    if (total < 2) continue;
    if (!best || peak > best.peakShare) best = { scene: s, heat, peakShare: peak };
  }
  return best ? { ...best, players } : null;
};
