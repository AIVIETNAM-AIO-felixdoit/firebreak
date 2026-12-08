<p align="center"><img src="docs/banner.jpg" alt="Firebreak: a wildfire puzzle for Reddit" width="100%"></p>

# Firebreak

**A daily wildfire puzzle that lives inside a subreddit: read the wind, cut six trees, and save the village before the fire gets there.**

[![Devvit app](https://img.shields.io/badge/Devvit-app-FF4500?logo=reddit&logoColor=white)](https://developers.reddit.com/apps/crowdtap-daily)
[![Play on Reddit](https://img.shields.io/badge/play-r%2FCrowdTapDaily-FF4500?logo=reddit&logoColor=white)](https://www.reddit.com/r/CrowdTapDaily)
[![Video](https://img.shields.io/badge/video-YouTube-red?logo=youtube&logoColor=white)](https://youtu.be/PTvIyGUpudk)
[![Devpost](https://img.shields.io/badge/Devpost-Firebreak-003E54?logo=devpost&logoColor=white)](https://devpost.com/software/firebreak-x13bvh)
![Devvit Web](https://img.shields.io/badge/Devvit%20Web-React%2019%20%2B%20Hono-1b1512)
[![License](https://img.shields.io/badge/license-BSD--3--Clause-blue)](LICENSE)

- 🔥 **[Demo post: Firebreak #8](https://www.reddit.com/r/CrowdTapDaily/comments/1yg70uz/firebreak_8_tue_dec_8_a_fire_is_coming_save_the/)**: plays inside the post on Reddit
- 🌲 **[r/CrowdTapDaily](https://www.reddit.com/r/CrowdTapDaily)**: a new fire is posted every day at 00:00 UTC
- 🧩 **[App listing](https://developers.reddit.com/apps/crowdtap-daily)**: the Devvit app (its slug is still `crowdtap-daily` from my first idea)
- 🎬 **[Demo video](https://youtu.be/PTvIyGUpudk)**: under one minute
- 📝 **[Devpost page](https://devpost.com/software/firebreak-x13bvh)**: the hackathon submission
- 🏆 Built during **[Reddit's Game of the Day Hackathon](https://redditgameofday2026.devpost.com)** (Devpost, December 2026). All code was written during the hackathon.

## The idea

Daily puzzles on Reddit are mostly word games. I wanted a daily game where you can see your plan play out. A word game shows you green letters at the end. Here you watch a fire roll through a valley and either stop at your line or jump over it.

Firebreak is small enough to finish on a coffee break (three tries of about 20 seconds each). The daily valley is also different enough that the comment thread has something to argue about: "why did you cut there?"

## How to play

1. Every day the subreddit gets a new **Firebreak #N** post with a 12×12 valley: trees, grass, a river, rocks, and a small village.
2. A line of five burning trees sits on the upwind edge. The wind badge tells you which way it blows.
3. Tap up to **6 trees** to cut them. A stump is a firebreak.
4. Tap **Light the fire**. Fire spreads to every touching tree or house, one step at a time. The wind also throws embers **two tiles** downwind, so a single row of stumps across the wind gets jumped.
5. Your score is how much of the valley survived. A house is worth 10 trees.
6. You get **3 tries** a day and your best one counts. Each try starts from your last plan, so you can move one stump and try again.

Grass, water and rock never burn. Stars and your title for the day (Smoke Eater, Ranger, Fire Warden, Fire Chief) are measured against **par**, the score of a solver's plan for that day's valley.

## What's in it

| | |
|---|---|
| 🗺️ Daily valley | Generated from the date, so everyone gets the same fire. Checked by a solver before it ships (see Daily content). |
| 🔥 Live burn | The fire is simulated step by step and animated: flames, ash, embers flying downwind, house counter, crackle sounds. |
| 🪓 Three tries | Your stumps stay put between tries, so trying again means adjusting the plan you just watched fail. |
| ⭐ Par, stars, title | Your score next to the solver's, with a title for the day. |
| 🟣 Where everyone cut | The results screen flips to a heatmap of every player's cuts for today's valley. |
| 💬 Share to comments | Posts your result line under the pinned results thread, from your own account. |
| 🏷️ Flair | "Wear my flair" sets your subreddit flair, for example `Fire Chief · 🔥5`. |
| 🔥 Streaks and leaderboard | Daily streak, best streak, today's rank and top players. |
| 🔁 Runs itself | A scheduler posts the new fire, pins the results thread, and closes yesterday's thread with the final top three. |

<p align="center">
  <img src="docs/gallery/02-plan.jpg" width="49%" alt="Planning cuts">
  <img src="docs/gallery/03-burn.jpg" width="49%" alt="The burn">
</p>
<p align="center">
  <img src="docs/gallery/04-results.jpg" width="49%" alt="Results and community heatmap">
  <img src="docs/gallery/05-daily.jpg" width="49%" alt="Six different days">
</p>

## How it matches the judging criteria

### Delightful UX
- The first time you open it, a four-line card explains fire, wind, safe tiles and the six cuts. After that it stays out of the way (the `?` button brings it back).
- Every tap gives feedback: chop sound and haptic on a cut, a shake and buzz on a tile you can't cut, a toast when you run out of axes.
- The burn is the payoff. You watch the fire find the gap you missed.
- A sentence under the header tells you which edge the fire starts from, so you never have to work out the wind arrow yourself.

### Polish
- Everything on screen is drawn in code: tiles are SVG, sounds are synthesized with the Web Audio API. There are no image or audio files to load.
- Works with mouse and touch, respects `prefers-reduced-motion`, has a mute button, and the feed card (`splash.html`) is a separate small entry point so the feed stays fast.
- Logged-out players can still play. Their runs are scored locally and on the server, but they are not saved.

### Reddit-y
- One post per day, one pinned results thread per post, and the thread is where people compare plans.
- Share posts your line as you: `Firebreak #9 — 🏠🏠🏠🏠🏠🔥 — saved 81% of the valley ⭐⭐ (Fire Warden) · 🔥4-day streak`.
- Flair turns your daily title into something people see next to your name in the sub.
- "Where everyone cut" shows the community's answer, so you learn from the crowd, not from a spoiler.

### Daily content
- `dailyValley(day)` in [src/shared/fire.ts](src/shared/fire.ts) seeds a random generator with the date and builds the valley: wind direction, clearings, a river across the wind with fords, rocks, a village near the downwind edge, a fire line on the upwind edge.
- Before a valley is used, the generator rejects it unless:
  - with no cuts, the fire takes at least two thirds of the houses (the village is really in danger),
  - the solver's six cuts save at least 60% of the houses (it can be saved),
  - the cuts are worth at least 25 points (the puzzle matters).
- Par over 60 days ranges from 27% to 96%, so some days are easy and some are brutal.

## How it works

```mermaid
flowchart LR
  Cron["Scheduler 00:00 UTC<br/>devvit.json"] --> Post["createPost()<br/>server/core/post.ts"]
  Post --> Pin["Pinned results comment<br/>+ close yesterday's thread"]
  Feed["Feed card<br/>client/splash.tsx"] -->|requestExpandedMode| Game["Game<br/>client/game.tsx"]
  Game -->|POST /api/run| API["Hono routes<br/>server/routes/api.ts"]
  API --> Sim["simulate() + outcome()<br/>shared/fire.ts"]
  API --> Redis[(Redis: runs, streaks,<br/>leaderboard, cut heatmap)]
  Game -->|POST /api/share| Pin
```

- **Shared simulation.** [src/shared/fire.ts](src/shared/fire.ts) runs in both the client (for the animation) and the server (for the score). The server never trusts the client's score. It reruns the plan itself after `cleanPlan()` checks it: at most 6 cuts, trees only, no burning trees.
- **Storage** ([src/server/core/store.ts](src/server/core/store.ts)): one hash per player per day for the 3 tries, a sorted set for the leaderboard, a hash counting how many players cut each tile, streak records, and the post/pin ids for each day.
- **Reddit APIs:** `submitCustomPost` with post data `{ day }`, an app comment made sticky with `distinguish(true)`, user comments with `runAs: 'USER'`, and `setUserFlair`.
- **Entry points:** `splash.html` (inline in the feed) and `game.html` (expanded view), both set up in [devvit.json](devvit.json) with the scheduler, the "Post today's Firebreak" mod menu item and the install trigger.

## Run it yourself

Needs Node 22+ and a Reddit account with [Devvit](https://developers.reddit.com) access.

```bash
npm install
npm run login          # devvit login
npm run dev            # devvit playtest on your test subreddit
npm run test:types     # TypeScript project build
npm run lint
npm run test:unit      # simulation tests
npx devvit upload      # upload a new version
```

There is no `.env`. Devvit provides Redis and the Reddit API at runtime. After installing on a subreddit, a moderator can use the subreddit menu item **Post today's Firebreak** to post right away instead of waiting for 00:00 UTC.

## Tests

`tests/fire.test.ts` runs with Node's built-in test runner:

| Test | What it checks |
|---|---|
| Same date, same valley | The generator is deterministic and tomorrow is different |
| 90 days are fair | For every day from Dec 1, 2026 to Feb 28, 2027: the village is threatened, par saves at least 60% of houses, cuts matter by at least 25 points, par uses at most 6 cuts |
| Stumps never burn | Fire only ever reaches trees and houses |
| Bad plans rejected | Non-arrays, more than 6 cuts, burning trees and houses are refused by `cleanPlan` |
| Stars | Star thresholds relative to par |

All 5 pass (`npm run test:unit`).

## Limits

- The app slug is `crowdtap-daily` and the subreddit is r/CrowdTapDaily, both left over from my first idea. Renaming would mean a new app and a new subreddit, so I kept them for the hackathon.
- Par comes from a greedy solver with one improvement pass, not an exhaustive search. A sharp player can sometimes beat par, which is fine, but it means "par" is "very good", not "perfect".
- The leaderboard only ranks logged-in players. Logged-out runs are scored but not stored.
- I tested in desktop Chrome and in a 390 px phone-sized window. I haven't tested in the official Reddit iOS or Android apps yet.

## Credits and license

Built on Reddit's Devvit Web template (React, Vite, Tailwind, Hono). No third-party art, fonts or sounds. Everything visual and audible is generated in code. Licensed under BSD-3-Clause, see [LICENSE](LICENSE).
