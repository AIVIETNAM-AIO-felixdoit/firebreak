import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createPost } from '../core/post';
import { todayKey } from '../../shared/game';
import { claimPosted } from '../core/store';

export const menu = new Hono();

menu.post('/post-create', async (c) => {
  try {
    const day = todayKey();
    await claimPosted(day);
    const post = await createPost(day);
    return c.json<UiResponse>(
      {
        navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<UiResponse>({ showToast: 'Failed to create post' }, 400);
  }
});
