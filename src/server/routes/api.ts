import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import {
  SCENES_PER_DAY,
  clamp,
  crowdShare,
  dailyTitle,
  dayNumber,
  isDayKey,
  modeFor,
  pointsFor,
  prevDay,
  shareText,
  todayKey,
  type FlairResponse,
  type ResultsResponse,
  type ShareResponse,
  type StateResponse,
  type Tap,
  type TapRequest,
  type TapResponse,
} from '../../shared/game';
import {
  bumpStreak,
  hasShared,
  markFinished,
  playersOn,
  readBoard,
  readHeat,
  readStreak,
  readTaps,
  recapOf,
  recordTap,
  scoreDay,
  setBoard,
  setShared,
} from '../core/store';
import { ensurePin } from '../core/post';

type ErrorResponse = { status: 'error'; message: string };

export const api = new Hono();

/** The puzzle day this post belongs to (falls back to today for old posts). */
const postDay = (): string => {
  const d = context.postData?.day;
  return isDayKey(d) ? d : todayKey();
};

const fullTaps = (taps: (Tap | null)[]): Tap[] | null =>
  taps.every((t): t is Tap => t !== null) ? taps : null;

api.get('/state', async (c) => {
  const day = postDay();
  const today = todayKey();
  const user = context.userId;
  const username = context.username ?? null;
  const yDay = prevDay(day);
  const [taps, playersToday, streak, shared, recap] = await Promise.all([
    user ? readTaps(day, user) : Promise.resolve(Array(SCENES_PER_DAY).fill(null)),
    playersOn(day),
    user
      ? readStreak(user, today)
      : Promise.resolve({ streak: 0, best: 0, played: 0 }),
    user ? hasShared(day, user) : Promise.resolve(false),
    recapOf(yDay).catch(() => null),
  ]);
  return c.json<StateResponse>({
    day,
    dayNumber: dayNumber(day),
    isToday: day === today,
    loggedIn: Boolean(user),
    username,
    taps,
    playersToday,
    streak: { streak: streak.streak, best: streak.best, played: streak.played },
    shared,
    yesterday: recap ? { day: yDay, ...recap } : null,
  });
});

api.post('/tap', async (c) => {
  const body = await c.req.json<Partial<TapRequest>>();
  const scene = Number(body.scene);
  const x = Number(body.x);
  const y = Number(body.y);
  if (
    !Number.isInteger(scene) ||
    scene < 0 ||
    scene >= SCENES_PER_DAY ||
    !Number.isFinite(x) ||
    !Number.isFinite(y)
  ) {
    return c.json<ErrorResponse>({ status: 'error', message: 'Bad tap' }, 400);
  }
  const tap = { x: clamp(x, 0, 100), y: clamp(y, 0, 100) };
  const day = postDay();
  const user = context.userId;

  let counted = false;
  if (user) {
    counted = await recordTap(day, user, scene, tap);
    if (counted && scene === SCENES_PER_DAY - 1) {
      const taps = fullTaps(await readTaps(day, user));
      if (taps) {
        await markFinished(day);
        await bumpStreak(user, day, todayKey());
      }
    }
  }
  const heat = await readHeat(day, scene);
  // If the tap was stored, it is inside `heat` and must not count as a match with itself.
  const { pct, others } = crowdShare(heat, tap.x, tap.y, counted || Boolean(user));
  const pts = pointsFor(modeFor(day, scene), pct);
  return c.json<TapResponse>({ heat, pct, pts, others });
});

api.post('/results', async (c) => {
  const body = await c.req.json<{ taps?: Tap[] }>().catch(() => ({ taps: undefined }));
  const day = postDay();
  const user = context.userId;
  const name = context.username ?? null;
  const today = todayKey();

  let taps: Tap[] | null = null;
  if (user) taps = fullTaps(await readTaps(day, user));
  // Logged-out players keep their taps on the device only.
  if (!taps && !user && Array.isArray(body.taps) && body.taps.length === SCENES_PER_DAY) {
    taps = body.taps.map((t) => ({ x: clamp(Number(t.x), 0, 100), y: clamp(Number(t.y), 0, 100) }));
  }
  if (!taps) {
    return c.json<ErrorResponse>({ status: 'error', message: 'Not finished yet' }, 400);
  }

  const { scenes, score, scored } = await scoreDay(day, taps);
  if (user && name && scored > 0) await setBoard(day, name, score);
  const [board, players, streak, shared] = await Promise.all([
    readBoard(day, user ? name : null),
    playersOn(day),
    user ? readStreak(user, today) : Promise.resolve({ streak: 0, best: 0, played: 0 }),
    user ? hasShared(day, user) : Promise.resolve(false),
  ]);
  return c.json<ResultsResponse>({
    scenes,
    score,
    scored,
    players,
    rank: board.rank,
    leaders: board.leaders,
    streak: { streak: streak.streak, best: streak.best, played: streak.played },
    shared,
  });
});

api.post('/share', async (c) => {
  const day = postDay();
  const user = context.userId;
  const postId = context.postId;
  if (!user || !postId) {
    return c.json<ShareResponse>({ ok: false, message: 'Log in to share your result.' });
  }
  const taps = fullTaps(await readTaps(day, user));
  if (!taps) return c.json<ShareResponse>({ ok: false, message: 'Finish all five scenes first.' });
  if (await hasShared(day, user)) {
    return c.json<ShareResponse>({ ok: false, message: 'You already shared today’s result.' });
  }
  const { scenes } = await scoreDay(day, taps);
  const streak = await readStreak(user, todayKey());
  const text = shareText(day, scenes, streak.streak);
  try {
    const pinId = await ensurePin(postId, dayNumber(day));
    await reddit.submitComment({ id: pinId, text, runAs: 'USER' });
    await setShared(day, user);
    return c.json<ShareResponse>({ ok: true, message: 'Posted to the results thread!' });
  } catch (err) {
    console.error('Share failed', err);
    return c.json<ShareResponse>({ ok: false, message: text });
  }
});

api.post('/flair', async (c) => {
  const user = context.userId;
  const name = context.username;
  const sub = context.subredditName;
  if (!user || !name || !sub) {
    return c.json<FlairResponse>({ ok: false, message: 'Log in to wear a flair.' });
  }
  const day = postDay();
  const taps = fullTaps(await readTaps(day, user));
  if (!taps) return c.json<FlairResponse>({ ok: false, message: 'Finish today first.' });
  const { score, scored } = await scoreDay(day, taps);
  const streak = await readStreak(user, todayKey());
  const title = dailyTitle(score, scored);
  const text =
    streak.streak > 1 ? `${title} · 🔥${streak.streak}` : `${title} · #${dayNumber(day)}`;
  try {
    await reddit.setUserFlair({
      subredditName: sub,
      username: name,
      text,
      backgroundColor: '#2b2140',
      textColor: 'light',
    });
    return c.json<FlairResponse>({ ok: true, message: `Flair set: ${text}` });
  } catch (err) {
    console.error('Flair failed', err);
    return c.json<FlairResponse>({ ok: false, message: 'Could not set flair in this community.' });
  }
});
