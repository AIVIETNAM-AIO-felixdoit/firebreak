# Common Ground

**Five pictures a day. One rule: tap where you think everyone else will.**

Common Ground is a daily game for Reddit, built on Devvit Web. You don't win by being right. You win by thinking like the crowd. After every tap, the community's heatmap blooms over the picture and you see how many people stood on the same spot as you.

## How to play

1. Open today's post and tap **Play today**.
2. Each scene asks one small thing: *Pick a door. Pick a star. Bury the treasure. Which window is yours?*
3. Don't pick your favorite. Tap where you think **most people** will tap, then **Lock it in**.
4. The crowd's heatmap appears. Your score for the scene is the share of other players who tapped within reach of your spot.
5. After five scenes you get a result card: your title for the day (*Hivemind, Crowd Reader, Free Spirit, Lone Wolf*), an emoji row, your rank and your streak.

A full run takes about two minutes.

### Scores keep moving

Every new player changes the map, so your score is live. Come back in the evening and you may have climbed or slipped. If you're the first player of the day, you get the ⭐ Trailblazer badge and your tap becomes the target for everyone after you.

### Scene tiers

| Emoji | Tier | Share of the crowd near your tap |
|---|---|---|
| 🟪 | Hivemind | 40% or more |
| 🟧 | In the crowd | 20–39% |
| 🟨 | On the edge | 8–19% |
| ⬜ | Lone wolf | under 8% |
| ⭐ | Trailblazer | nobody else has played yet |

## Made for Reddit

- **Async by design.** Nobody has to be online at the same time. The crowd builds up over the day.
- **Results thread.** Every daily post gets a pinned results comment. **Share to comments** posts your emoji row as a reply from your account, so the discussion starts with everyone's results: *why did everyone pick the purple door?*
- **Streak flair.** **Wear my flair** sets your subreddit flair to your title and current streak, e.g. `Hivemind · 🔥5`.
- **Daily leaderboard and streaks**, stored per community.
- **A new post every day.** A scheduled job posts the new puzzle at 00:00 UTC, with its pinned results comment. Older posts stay playable as an archive.

## Daily content

Every day draws five scenes from a pool of eleven hand-made scene generators: doors, night sky, cinema seats, treasure island, numbers, cake, apartment windows, a blank page, a clock, shapes and a park bench. Each generator is seeded by the date, so the layout changes every day (how many doors, where the stars and the moon sit, which seats are taken, the shape of the island) while staying the same for everyone on that day. All art is drawn in code as SVG; there are no outside images.

## For moderators

- Installing the app posts today's puzzle automatically.
- New posts appear every day at 00:00 UTC.
- Subreddit menu → **Post today's Common Ground** creates today's post by hand if you need one.

## Tech

- Devvit Web (Interactive Posts), React 19, Vite, Tailwind CSS 4.
- Server: Hono on Devvit's serverless runtime. Redis stores taps as heat bins (25 × 25 grid), streaks, leaderboards and the results comment id.
- Reddit API: custom posts, pinned app comment, user comments (`runAs: 'USER'`), user flair.
- Scheduler: `daily-post` cron task in `devvit.json`.

```
src/client   splash (inline feed view), game (expanded view), SVG scenes, heatmap board
src/server   API routes, daily post job, Redis storage
src/shared   scoring rules and API types shared by both sides
```

### Run it yourself

```bash
npm install
npx devvit login
npm run dev      # devvit playtest on your test subreddit
npm run deploy   # type-check, lint and upload
```

## License

BSD-3-Clause
