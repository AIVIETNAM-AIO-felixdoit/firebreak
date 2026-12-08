import { context, reddit } from '@devvit/web/server';
import { dayNumber, prettyDate, prevDay, todayKey } from '../../shared/game';
import { getPin, getPostOf, playersOn, readBoard, setPin, setPostOf } from './store';

const isT1 = (v: string): v is `t1_${string}` => v.startsWith('t1_');
const isT3 = (v: string): v is `t3_${string}` => v.startsWith('t3_');

const medal = ['🥇', '🥈', '🥉'];

/** "Yesterday" lines for the new results thread, and the final word on yesterday's post. */
const yesterdayRecap = async (day: string) => {
  const y = prevDay(day);
  const [players, board] = await Promise.all([playersOn(y), readBoard(y, null)]);
  if (players === 0) return null;
  const podium = board.leaders
    .slice(0, 3)
    .map((l, i) => `${medal[i] ?? ''} u/${l.name} — ${l.score}/100`)
    .join('  \n');
  return { y, players, podium };
};

const pinText = (n: number, recap: Awaited<ReturnType<typeof yesterdayRecap>>) =>
  `**Common Ground #${n} — results thread** 👇\n\n` +
  `Finish today's five scenes, then tap **Share to comments** to post your row here.\n\n` +
  `Then argue about it: why did *everyone* pick that one?` +
  (recap
    ? `\n\n---\n\n**Yesterday (#${dayNumber(recap.y)})** — ${recap.players} players.` +
      (recap.podium ? `  \n${recap.podium}` : '')
    : '');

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
  await setPostOf(day, post.id);

  let recap: Awaited<ReturnType<typeof yesterdayRecap>> = null;
  try {
    recap = await yesterdayRecap(day);
  } catch (err) {
    console.error('Recap failed', err);
  }
  await ensurePin(post.id, n, pinText(n, recap));

  // Close yesterday's thread with the final standings and a pointer to today.
  if (recap) {
    try {
      const yPost = await getPostOf(recap.y);
      const yPin = yPost ? await getPin(yPost) : undefined;
      if (yPin && isT1(yPin)) {
        await reddit.submitComment({
          id: yPin,
          text:
            `**Final: ${recap.players} players.**` +
            (recap.podium ? `  \n${recap.podium}` : '') +
            `\n\nToday's five scenes are up: ${post.url}`,
          runAs: 'APP',
        });
      }
    } catch (err) {
      console.error('Closing comment failed', err);
    }
  }
  return post;
};

/** Returns the id of the pinned results comment, creating it if needed. */
export const ensurePin = async (
  postId: string,
  n: number,
  text?: string
): Promise<`t1_${string}`> => {
  const existing = await getPin(postId);
  if (existing && isT1(existing)) return existing;
  if (!isT3(postId)) throw new Error(`bad post id ${postId}`);
  const comment = await reddit.submitComment({
    id: postId,
    text: text ?? pinText(n, null),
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
