import { Hono } from 'hono';
import { createPost } from '../core/post';
import { claimPosted } from '../core/store';
import { todayKey } from '../../shared/game';

export const scheduler = new Hono();

/** Cron: every day at 00:00 UTC, post the new puzzle (once per day). */
scheduler.post('/daily-post', async (c) => {
  const day = todayKey();
  try {
    if (!(await claimPosted(day))) {
      return c.json({ status: 'skipped', day }, 200);
    }
    const post = await createPost(day);
    return c.json({ status: 'success', day, postId: post.id }, 200);
  } catch (error) {
    console.error(`Daily post failed for ${day}:`, error);
    return c.json({ status: 'error', day }, 500);
  }
});
