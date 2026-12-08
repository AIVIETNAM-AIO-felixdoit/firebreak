import { redis } from '@devvit/web/server';
import { N } from '../../shared/fire';
import { prevDay, type Run, type StreakInfo } from '../../shared/game';

const k = {
  runs: (day: string, user: string) => `fb:${day}:runs:${user}`,
  players: (day: string) => `fb:${day}:players`,
  sum: (day: string) => `fb:${day}:sum`,
  board: (day: string) => `fb:${day}:board`,
  bestPlan: (day: string, name: string) => `fb:${day}:plan:${name}`,
  cuts: (day: string) => `fb:${day}:cuts`,
  shared: (day: string, user: string) => `fb:${day}:shared:${user}`,
  streak: (user: string) => `fb:streak:${user}`,
  pin: (postId: string) => `fb:pin:${postId}`,
  posted: (day: string) => `fb:posted:${day}`,
  postOf: (day: string) => `fb:post:${day}`,
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

const parseRun = (raw: string | undefined): Run | null => {
  if (!raw) return null;
  try {
    const o: unknown = JSON.parse(raw);
    if (!isRecord(o)) return null;
    if (!Array.isArray(o.plan) || typeof o.saved !== 'number') return null;
    return {
      plan: o.plan.filter((n): n is number => typeof n === 'number'),
      saved: o.saved,
      housesSaved: Number(o.housesSaved ?? 0),
      treesSaved: Number(o.treesSaved ?? 0),
    };
  } catch {
    return null;
  }
};

export const readRuns = async (day: string, user: string): Promise<Run[]> => {
  const raw = await redis.hGetAll(k.runs(day, user));
  const out: Run[] = [];
  for (let a = 0; a < 10; a++) {
    const r = parseRun(raw[`a${a}`]);
    if (r) out.push(r);
  }
  return out;
};

/** Stores attempt number `n` once. Returns false if that slot was already used. */
export const recordRun = async (day: string, user: string, n: number, run: Run) =>
  redis.hSetNX(k.runs(day, user), `a${n}`, JSON.stringify(run));

export const countCuts = async (day: string, plan: number[]) => {
  for (const c of plan) await redis.hIncrBy(k.cuts(day), String(c), 1);
};

export const readCuts = async (day: string): Promise<[number, number][]> => {
  const raw = await redis.hGetAll(k.cuts(day));
  return Object.entries(raw)
    .map(([c, n]): [number, number] => [Number(c), Number(n)])
    .filter(([c, n]) => Number.isInteger(c) && c >= 0 && c < N * N && n > 0);
};

export const playersOn = async (day: string): Promise<number> =>
  Number((await redis.get(k.players(day))) ?? 0);

export const avgOn = async (day: string): Promise<number> => {
  const [p, s] = await Promise.all([playersOn(day), redis.get(k.sum(day))]);
  return p > 0 ? Math.round(Number(s ?? 0) / p) : 0;
};

export const addPlayer = async (day: string) => redis.incrBy(k.players(day), 1);
export const addToSum = async (day: string, delta: number) => {
  if (delta !== 0) await redis.incrBy(k.sum(day), delta);
};

export const readStreak = async (
  user: string,
  today: string
): Promise<StreakInfo & { last: string | null }> => {
  const raw = await redis.hGetAll(k.streak(user));
  const last = raw.last ?? null;
  let streak = Number(raw.streak ?? 0);
  if (last && last !== today && last !== prevDay(today)) streak = 0;
  return { streak, best: Number(raw.best ?? 0), played: Number(raw.played ?? 0), last };
};

export const bumpStreak = async (user: string, day: string, today: string) => {
  const cur = await readStreak(user, today);
  const played = String(cur.played + 1);
  if ((day !== today && day !== prevDay(today)) || (cur.last && cur.last >= day)) {
    await redis.hSet(k.streak(user), { played });
    return;
  }
  const streak = cur.last === prevDay(day) ? cur.streak + 1 : 1;
  await redis.hSet(k.streak(user), {
    last: day,
    streak: String(streak),
    best: String(Math.max(cur.best, streak)),
    played,
  });
};

export const setBest = async (day: string, name: string, run: Run) => {
  await redis.zAdd(k.board(day), { member: name, score: run.saved });
  await redis.set(k.bestPlan(day, name), JSON.stringify(run));
};

export const readBoard = async (day: string, name: string | null) => {
  const top = await redis.zRange(k.board(day), 0, 9, { by: 'rank', reverse: true });
  let rank: number | null = null;
  if (name) {
    const r = await redis.zRank(k.board(day), name);
    const n = await redis.zCard(k.board(day));
    if (r !== undefined) rank = n - r;
  }
  return { leaders: top.map((m) => ({ name: m.member, score: m.score })), rank };
};

export const readBestPlan = async (day: string, name: string) =>
  parseRun(await redis.get(k.bestPlan(day, name)));

export const hasShared = async (day: string, user: string) =>
  Boolean(await redis.get(k.shared(day, user)));
export const setShared = async (day: string, user: string) => redis.set(k.shared(day, user), '1');

export const getPin = async (postId: string) => redis.get(k.pin(postId));
export const setPin = async (postId: string, commentId: string) => redis.set(k.pin(postId), commentId);

export const claimPosted = async (day: string): Promise<boolean> =>
  Boolean(await redis.set(k.posted(day), '1', { nx: true }));

/** True only the first time an app upgrade posts for this day. */
export const claimUpgradePost = async (day: string): Promise<boolean> =>
  Boolean(await redis.set(`fb:upgrade-post:${day}`, '1', { nx: true }));

export const setPostOf = async (day: string, postId: string) => redis.set(k.postOf(day), postId);
export const getPostOf = async (day: string) => redis.get(k.postOf(day));
