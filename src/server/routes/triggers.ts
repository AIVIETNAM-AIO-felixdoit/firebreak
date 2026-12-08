import { Hono } from 'hono';
import type { OnAppInstallRequest, OnAppUpgradeRequest, TriggerResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createPost } from '../core/post';
import { claimPosted, claimUpgradePost } from '../core/store';
import { todayKey } from '../../shared/game';

export const triggers = new Hono();

triggers.post('/on-app-install', async (c) => {
  try {
    const input = await c.req.json<OnAppInstallRequest>();
    const day = todayKey();
    await claimPosted(day);
    const post = await createPost(day);
    return c.json<TriggerResponse>(
      {
        status: 'success',
        message: `Post created in subreddit ${context.subredditName} with id ${post.id} (trigger: ${input.type})`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<TriggerResponse>(
      { status: 'error', message: 'Failed to create post' },
      400
    );
  }
});

// A new version posts a fresh copy of today's fire once (useful after old posts were removed).
triggers.post('/on-app-upgrade', async (c) => {
  try {
    const input = await c.req.json<OnAppUpgradeRequest>();
    const day = todayKey();
    if (!(await claimUpgradePost(day))) {
      return c.json<TriggerResponse>({ status: 'success', message: 'Already posted on upgrade today' }, 200);
    }
    const post = await createPost(day);
    return c.json<TriggerResponse>(
      {
        status: 'success',
        message: `Post created in subreddit ${context.subredditName} with id ${post.id} (trigger: ${input.type})`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating post on upgrade: ${error}`);
    return c.json<TriggerResponse>({ status: 'error', message: 'Failed to create post' }, 400);
  }
});
