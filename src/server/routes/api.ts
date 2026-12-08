import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import { ATTEMPTS, cleanPlan, dailyValley, outcome, rankTitle, stars } from '../../shared/fire';
import {
  dayNumber,
  isDayKey,
  prevDay,
  todayKey,
  type FlairResponse,
  type ResultsResponse,
  type Run,
  type RunResponse,
  type ShareResponse,
  type StateResponse,
  type Yesterday,
} from '../../shared/game';
import {
  addPlayer,
  addToSum,
  avgOn,
  bumpStreak,
  countCuts,
  hasShared,
  playersOn,
  readBestPlan,
  readBoard,
  readCuts,
  readRuns,
  readStreak,
  recordRun,
  setBest,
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

const bestOf = (runs: Run[]): Run | null =>
  runs.reduce<Run | null>((b, r) => (!b || r.saved > b.saved ? r : b), null);

const noStreak = { streak: 0, best: 0, played: 0 };

const yesterdayOf = async (day: string): Promise<Yesterday | null> => {
  const y = prevDay(day);
  const players = await playersOn(y);
  if (players === 0) return null;
  const [avg, board] = await Promise.all([avgOn(y), readBoard(y, null)]);
  const leader = board.leaders[0];
  const run = leader ? await readBestPlan(y, leader.name) : null;
  return {
    day: y,
    players,
    avg,
    top: leader && run ? { name: leader.name, saved: run.saved, plan: run.plan } : null,
  };
};

api.get('/state', async (c) => {
  const day = postDay();
  const user = context.userId;
  const [runs, players, avg, streak, shared, yesterday] = await Promise.all([
    user ? readRuns(day, user) : Promise.resolve([]),
    playersOn(day),
    avgOn(day),
    user ? readStreak(user, todayKey()) : Promise.resolve(noStreak),
    user ? hasShared(day, user) : Promise.resolve(false),
    yesterdayOf(day).catch(() => null),
  ]);
  return c.json<StateResponse>({
    day,
    dayNumber: dayNumber(day),
    isToday: day === todayKey(),
    loggedIn: Boolean(user),
    username: context.username ?? null,
    runs,
    attemptsLeft: Math.max(0, ATTEMPTS - runs.length),
    players,
    avg,
    streak: { streak: streak.streak, best: streak.best, played: streak.played },
    shared,
    yesterday,
  });
});

api.post('/run', async (c) => {
  const body = await c.req.json<{ plan?: unknown }>().catch(() => ({ plan: undefined }));
  const day = postDay();
  const { valley } = dailyValley(day);
  const plan = cleanPlan(valley, body.plan);
  if (!plan) return c.json<ErrorResponse>({ status: 'error', message: 'Bad plan' }, 400);

  const o = outcome(valley, plan);
  const run: Run = { plan: [...plan], ...o };
  const user = context.userId;
  const name = context.username;

  if (!user || !name) {
    // Logged-out players can play; nothing is stored.
    return c.json<RunResponse>({ run, attemptsLeft: 0, best: run.saved, counted: false });
  }

  const before = await readRuns(day, user);
  if (before.length >= ATTEMPTS) {
    const best = bestOf(before);
    return c.json<RunResponse>({ run, attemptsLeft: 0, best: best?.saved ?? run.saved, counted: false });
  }
  const stored = await recordRun(day, user, before.length, run);
  if (!stored) {
    return c.json<RunResponse>({ run, attemptsLeft: 0, best: bestOf(before)?.saved ?? run.saved, counted: false });
  }

  const prevBest = bestOf(before);
  if (before.length === 0) {
    await addPlayer(day);
    await bumpStreak(user, day, todayKey());
  }
  await countCuts(day, run.plan);
  if (!prevBest || run.saved > prevBest.saved) {
    await addToSum(day, run.saved - (prevBest?.saved ?? 0));
    await setBest(day, name, run);
  }
  return c.json<RunResponse>({
    run,
    attemptsLeft: ATTEMPTS - before.length - 1,
    best: Math.max(run.saved, prevBest?.saved ?? 0),
    counted: true,
  });
});

api.post('/results', async (c) => {
  const body = await c.req.json<{ runs?: Run[] }>().catch(() => ({ runs: undefined }));
  const day = postDay();
  const user = context.userId;
  const name = context.username ?? null;
  const { valley, parSaved } = dailyValley(day);

  let runs: Run[] = user ? await readRuns(day, user) : [];
  if (!user && Array.isArray(body.runs)) {
    // Re-score logged-out runs on the server instead of trusting them.
    runs = body.runs
      .map((r) => cleanPlan(valley, r?.plan))
      .filter((p): p is Set<number> => p !== null)
      .map((p) => ({ plan: [...p], ...outcome(valley, p) }));
  }
  const [cuts, players, avg, board, streak, shared] = await Promise.all([
    readCuts(day),
    playersOn(day),
    avgOn(day),
    readBoard(day, user ? name : null),
    user ? readStreak(user, todayKey()) : Promise.resolve(noStreak),
    user ? hasShared(day, user) : Promise.resolve(false),
  ]);
  return c.json<ResultsResponse>({
    best: bestOf(runs),
    parSaved,
    cuts,
    players,
    avg,
    rank: board.rank,
    leaders: board.leaders,
    streak: { streak: streak.streak, best: streak.best, played: streak.played },
    shared,
  });
});

/** The emoji line posted to the results thread. */
const shareLine = (day: string, run: Run, parSaved: number, houses: number, streak: number) => {
  const homes = '🏠'.repeat(run.housesSaved) + '🔥'.repeat(Math.max(0, houses - run.housesSaved));
  const st = '⭐'.repeat(stars(run.saved, parSaved)) || '—';
  const streakPart = streak > 1 ? ` · 🔥${streak}-day streak` : '';
  return `Firebreak #${dayNumber(day)} — ${homes} — saved ${run.saved}% of the valley ${st} (${rankTitle(run.saved, parSaved)})${streakPart}`;
};

api.post('/share', async (c) => {
  const day = postDay();
  const user = context.userId;
  const postId = context.postId;
  if (!user || !postId) return c.json<ShareResponse>({ ok: false, message: 'Log in to share your result.' });
  const best = bestOf(await readRuns(day, user));
  if (!best) return c.json<ShareResponse>({ ok: false, message: 'Play first, then share.' });
  if (await hasShared(day, user)) {
    return c.json<ShareResponse>({ ok: false, message: 'You already shared today’s result.' });
  }
  const { valley, parSaved } = dailyValley(day);
  const streak = await readStreak(user, todayKey());
  const text = shareLine(day, best, parSaved, valley.houses, streak.streak);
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
  if (!user || !name || !sub) return c.json<FlairResponse>({ ok: false, message: 'Log in to wear a flair.' });
  const day = postDay();
  const best = bestOf(await readRuns(day, user));
  if (!best) return c.json<FlairResponse>({ ok: false, message: 'Play first.' });
  const { parSaved } = dailyValley(day);
  const streak = await readStreak(user, todayKey());
  const title = rankTitle(best.saved, parSaved);
  const text = streak.streak > 1 ? `${title} · 🔥${streak.streak}` : `${title} · #${dayNumber(day)}`;
  try {
    await reddit.setUserFlair({
      subredditName: sub,
      username: name,
      text,
      backgroundColor: '#3a1d12',
      textColor: 'light',
    });
    return c.json<FlairResponse>({ ok: true, message: `Flair set: ${text}` });
  } catch (err) {
    console.error('Flair failed', err);
    return c.json<FlairResponse>({ ok: false, message: 'Could not set flair in this community.' });
  }
});
