import { context, reddit } from '@devvit/web/server';
import { dayNumber, prettyDate, todayKey } from '../../shared/game';
import { getPin, setPin } from './store';

const PIN_TEXT = (n: number) =>
  `**Common Ground #${n} — results thread** 👇\n\n` +
  `Finish today's five scenes, then tap **Share to comments** to post your row here.\n\n` +
  `Then argue about it: why did *everyone* pick that one?`;

/** Creates the custom post for a given day and pins the results thread. */
export const createPost = async (day: string = todayKey()) => {
  const n = dayNumber(day);
  const post = await reddit.submitCustomPost({
    subredditName: context.subredditName,
    title: `Common Ground #${n} · ${prettyDate(day)} — tap where everyone else will`,
    postData: { day },
    textFallback: {
      text: `Common Ground #${n}: five scenes, one rule — tap where you think everyone else will tap. Open this post on new Reddit or the app to play.`,
    },
  });
  await ensurePin(post.id, n);
  return post;
};

const isT1 = (v: string): v is `t1_${string}` => v.startsWith('t1_');

/** Returns the id of the pinned results comment, creating it if needed. */
export const ensurePin = async (
  postId: `t3_${string}`,
  n: number
): Promise<`t1_${string}`> => {
  const existing = await getPin(postId);
  if (existing && isT1(existing)) return existing;
  const comment = await reddit.submitComment({
    id: postId,
    text: PIN_TEXT(n),
    runAs: 'APP',
  });
  try {
    await comment.distinguish(true);
  } catch (err) {
    console.error('Could not sticky results comment', err);
  }
  await setPin(postId, comment.id);
  return comment.id;
};
