import { context, reddit } from '@devvit/web/server';
import { dayNumber, prettyDate, prevDay, todayKey } from '../../shared/game';
import { avgOn, getPin, getPostOf, playersOn, readBoard, setPin, setPostOf } from './store';

const isT1 = (v: string): v is `t1_${string}` => v.startsWith('t1_');
const isT3 = (v: string): v is `t3_${string}` => v.startsWith('t3_');

const medal = ['🥇', '🥈', '🥉'];

type Recap = { y: string; players: number; avg: number; podium: string };

const yesterdayRecap = async (day: string): Promise<Recap | null> => {
  const y = prevDay(day);
  const [players, avg, board] = await Promise.all([playersOn(y), avgOn(y), readBoard(y, null)]);
  if (players === 0) return null;
  const podium = board.leaders
    .slice(0, 3)
    .map((l, i) => `${medal[i] ?? ''} u/${l.name} saved ${l.score}%`)
    .join('  \n');
  return { y, players, avg, podium };
};

const pinText = (n: number, recap: Recap | null) =>
  `**Firebreak #${n} — results thread** 👇\n\n` +
  `Cut your firebreaks, light the fire, then tap **Share to comments** to post your result here.\n\n` +
  `Stuck? Compare plans with others: where did you cut?` +
  (recap
    ? `\n\n---\n\n**Yesterday (#${dayNumber(recap.y)})**: ${recap.players} firefighters saved ${recap.avg}% of the valley on average.` +
      (recap.podium ? `  \n${recap.podium}` : '')
    : '');

/** Creates the custom post for a given day and pins the results thread. */
export const createPost = async (day: string = todayKey()) => {
  const n = dayNumber(day);
  const post = await reddit.submitCustomPost({
    subredditName: context.subredditName,
    title: `Firebreak #${n} · ${prettyDate(day)} — a fire is coming. Save the village.`,
    postData: { day },
    textFallback: {
      text: `Firebreak #${n}: a wildfire is heading for the village. Cut six trees to stop it. Open this post on new Reddit or the app to play.`,
    },
  });
  await setPostOf(day, post.id);

  let recap: Recap | null = null;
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
            `**Final: ${recap.players} firefighters, ${recap.avg}% of the valley saved on average.**` +
            (recap.podium ? `  \n${recap.podium}` : '') +
            `\n\nA new fire is coming: ${post.url}`,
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
export const ensurePin = async (postId: string, n: number, text?: string): Promise<`t1_${string}`> => {
  const existing = await getPin(postId);
  if (existing && isT1(existing)) return existing;
  if (!isT3(postId)) throw new Error(`bad post id ${postId}`);
  const comment = await reddit.submitComment({ id: postId, text: text ?? pinText(n, null), runAs: 'APP' });
  try {
    await comment.distinguish(true);
  } catch (err) {
    console.error('Could not sticky results comment', err);
  }
  await setPin(postId, comment.id);
  return comment.id;
};
