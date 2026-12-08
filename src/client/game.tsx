import './index.css';

import {
  StrictMode,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from 'react';
import { createRoot } from 'react-dom/client';
import { canRunAsUser, exitExpandedMode, showToast } from '@devvit/web/client';
import {
  ATTEMPTS,
  HOUSE,
  TRENCHES,
  dailyValley,
  diggable,
  outcome,
  rankTitle,
  simulate,
  stars,
  type Burn,
} from '../shared/fire';
import {
  prettyDate,
  type ResultsResponse,
  type Run,
  type StateResponse,
} from '../shared/game';
import { ValleyMap, WindBadge, type CellFx } from './Valley';
import { getResults, getState, sendRun, share, wearFlair } from './api';
import { isMuted, setMuted, sfx } from './sfx';

const COACH_KEY = 'fb:coach-seen';
const UPWIND = { E: 'west', W: 'east', S: 'north', N: 'south' } as const;
const TICK_MS = 230;

const MuteButton = () => {
  const [muted, setM] = useState(isMuted);
  return (
    <button
      className="icon-btn"
      aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
      onClick={() => {
        setMuted(!muted);
        setM(!muted);
      }}
    >
      {muted ? '🔇' : '🔊'}
    </button>
  );
};

const Stars = ({ n }: { n: number }) => (
  <span className="stars" aria-label={`${n} of 3 stars`}>
    {[0, 1, 2].map((i) => (
      <span
        key={i}
        className={i < n ? 'star on' : 'star'}
        style={{ animationDelay: `${0.25 + i * 0.18}s` }}
      >
        ★
      </span>
    ))}
  </span>
);

const Axes = ({ used }: { used: number }) => (
  <span className="axes" aria-label={`${TRENCHES - used} cuts left`}>
    {Array.from({ length: TRENCHES }, (_, i) => (
      <span key={i} className={i < TRENCHES - used ? 'axe' : 'axe used'}>
        🪓
      </span>
    ))}
  </span>
);

const Coach = ({ onClose }: { onClose: () => void }) => (
  <div className="coach" onClick={onClose}>
    <div className="coach-card" onClick={(e) => e.stopPropagation()}>
      <p className="eyebrow">How fire works</p>
      <ul>
        <li>
          <span>🔥</span>
          <span>
            Fire spreads to <b>touching trees</b>, one step at a time.
          </span>
        </li>
        <li>
          <span>💨</span>
          <span>
            Wind throws embers <b>2 tiles</b> downwind, so a single cut won’t
            hold it there.
          </span>
        </li>
        <li>
          <span>🌾</span>
          <span>Grass, water and rock don’t burn.</span>
        </li>
        <li>
          <span>🪓</span>
          <span>
            Tap up to <b>{TRENCHES} trees</b> to cut firebreaks, then light it.
            You get {ATTEMPTS} tries.
          </span>
        </li>
      </ul>
      <button className="btn btn--primary" onClick={onClose}>
        Got it
      </button>
    </div>
  </div>
);

type Phase = 'plan' | 'burn' | 'after';

const Play = ({
  state,
  onDone,
}: {
  state: StateResponse;
  onDone: (runs: Run[]) => void;
}) => {
  const { valley, parSaved } = useMemo(
    () => dailyValley(state.day),
    [state.day]
  );
  const lastPlan = state.runs.at(-1)?.plan ?? [];
  const [cuts, setCuts] = useState<Set<number>>(() => new Set(lastPlan));
  const [runs, setRuns] = useState<Run[]>(state.runs);
  const [left, setLeft] = useState(
    state.loggedIn ? state.attemptsLeft : ATTEMPTS - state.runs.length
  );
  const [phase, setPhase] = useState<Phase>('plan');
  const [burn, setBurn] = useState<Burn | null>(null);
  const [tick, setTick] = useState(0);
  const [result, setResult] = useState<Run | null>(null);
  const [shake, setShake] = useState(false);
  const [coach, setCoach] = useState(() => {
    try {
      return !localStorage.getItem(COACH_KEY);
    } catch {
      return true;
    }
  });
  const timer = useRef<number | null>(null);

  const ignitedAt = useMemo(() => {
    const at = new Int16Array(valley.tiles.length).fill(-1);
    burn?.ticks.forEach((cells, t) => cells.forEach((c) => (at[c] = t)));
    return at;
  }, [burn, valley.tiles.length]);

  const housesLeft = useMemo(() => {
    let n = 0;
    valley.tiles.forEach((t, i) => {
      if (t !== HOUSE) return;
      const a = ignitedAt[i] ?? -1;
      if (a < 0 || a > tick) n++;
    });
    return n;
  }, [valley.tiles, ignitedAt, tick]);

  useEffect(
    () => () => {
      if (timer.current) window.clearInterval(timer.current);
    },
    []
  );

  const closeCoach = () => {
    setCoach(false);
    try {
      localStorage.setItem(COACH_KEY, '1');
    } catch {
      /* storage may be blocked */
    }
  };

  const toggle = (i: number) => {
    if (phase !== 'plan') return;
    if (!diggable(valley, i)) {
      sfx.deny();
      setShake(true);
      window.setTimeout(() => setShake(false), 350);
      return;
    }
    const next = new Set(cuts);
    if (next.has(i)) {
      next.delete(i);
      sfx.undo();
    } else {
      if (next.size >= TRENCHES) {
        sfx.deny();
        showToast(`Only ${TRENCHES} cuts. Tap a stump to move it.`);
        return;
      }
      next.add(i);
      sfx.chop();
    }
    setCuts(next);
  };

  const ignite = () => {
    if (phase !== 'plan' || left <= 0) return;
    const b = simulate(valley, cuts);
    const local = outcome(valley, cuts, b);
    setBurn(b);
    setTick(0);
    setPhase('burn');
    sfx.ignite();
    const plan = [...cuts];
    const request = sendRun(plan).catch((err) => {
      console.error(err);
      return null;
    });
    let t = 0;
    let houses = valley.houses;
    timer.current = window.setInterval(() => {
      t++;
      setTick(t);
      const caught = b.ticks[t] ?? [];
      if (caught.length) sfx.crackle(caught.length);
      const lost = caught.filter((c) => valley.tiles[c] === HOUSE).length;
      if (lost) {
        houses -= lost;
        sfx.houseLost();
      }
      if (t >= b.ticks.length + 1) {
        if (timer.current) window.clearInterval(timer.current);
        timer.current = null;
        void request.then((r) => {
          const run = r?.run ?? { plan, ...local };
          const nextRuns = [...runs, run];
          setRuns(nextRuns);
          setLeft(r && r.counted ? r.attemptsLeft : Math.max(0, left - 1));
          setResult(run);
          setPhase('after');
          sfx.done(stars(run.saved, parSaved));
        });
      }
    }, TICK_MS);
  };

  const retry = () => {
    setPhase('plan');
    setBurn(null);
    setTick(0);
    setResult(null);
  };

  const fx = (i: number): CellFx => {
    if (!burn) return undefined;
    const a = ignitedAt[i] ?? -1;
    if (a < 0 || a > tick) return undefined;
    return tick - a <= 1 ? 'fire' : 'ash';
  };
  const embers = burn
    ? (burn.ticks[tick] ?? []).filter((c) => burn.jumped[c])
    : [];
  const best = runs.reduce((m, r) => Math.max(m, r.saved), 0);

  return (
    <div className="screen">
      <header className="topbar">
        <span className="brand">
          Firebreak <b>#{state.dayNumber}</b>
        </span>
        <div className="flex items-center gap-1">
          <button
            className="icon-btn"
            aria-label="How to play"
            onClick={() => setCoach(true)}
          >
            ?
          </button>
          <MuteButton />
        </div>
      </header>

      <div className="hud">
        <WindBadge valley={valley} />
        <span
          className="homes"
          aria-label={`${housesLeft} of ${valley.houses} houses standing`}
        >
          {Array.from({ length: valley.houses }, (_, i) => (
            <span key={i} className={i < housesLeft ? 'home' : 'home lost'}>
              🏠
            </span>
          ))}
        </span>
      </div>

      {phase === 'plan' ? (
        <p className="prompt">
          The fire starts on the <b>{UPWIND[valley.wind]}</b> edge. Cut trees to
          keep it from the village.
        </p>
      ) : null}

      <div
        className={`stage ${shake ? 'shake' : ''} ${phase === 'burn' ? 'burning' : ''}`}
      >
        <ValleyMap
          uid="play"
          valley={valley}
          cuts={cuts}
          {...(burn ? { fx, embers } : {})}
          {...(phase === 'plan' ? { onTile: toggle } : {})}
        />
        {phase === 'burn' ? <div className="smoke" aria-hidden="true" /> : null}
      </div>

      <footer className="actions">
        {phase === 'plan' ? (
          <>
            <div className="plan-row">
              <Axes used={cuts.size} />
              <span className="muted small">
                {left > 0
                  ? `${left} of ${ATTEMPTS} tries left`
                  : 'No tries left'}
                {best > 0 ? ` · best ${best}%` : ''}
              </span>
            </div>
            <button
              className="btn btn--fire"
              disabled={left <= 0}
              onClick={ignite}
            >
              {cuts.size === 0
                ? 'Tap trees to cut, then light it'
                : 'Light the fire 🔥'}
            </button>
          </>
        ) : phase === 'burn' ? (
          <button className="btn btn--fire" disabled>
            Burning…
          </button>
        ) : (
          <>
            {result ? (
              <div className="verdict">
                <Stars n={stars(result.saved, parSaved)} />
                <div>
                  <p className="big">
                    Saved <b>{result.saved}%</b> of the valley
                  </p>
                  <p className="muted small">
                    {result.housesSaved}/{valley.houses} homes ·{' '}
                    {result.treesSaved} trees · par {parSaved}%
                  </p>
                </div>
              </div>
            ) : null}
            <div className="row">
              {left > 0 ? (
                <button className="btn" onClick={retry}>
                  Try again ({left} left)
                </button>
              ) : null}
              <button className="btn btn--primary" onClick={() => onDone(runs)}>
                {left > 0 ? 'Finish' : 'See results'}
              </button>
            </div>
          </>
        )}
      </footer>
      {coach ? <Coach onClose={closeCoach} /> : null}
    </div>
  );
};

const Results = ({ state, runs }: { state: StateResponse; runs: Run[] }) => {
  const { valley, parSaved } = useMemo(
    () => dailyValley(state.day),
    [state.day]
  );
  const [res, setRes] = useState<ResultsResponse | null>(null);
  const [shared, setShared] = useState(state.shared);
  const [busy, setBusy] = useState<'share' | 'flair' | null>(null);
  const [view, setView] = useState<'mine' | 'crowd'>('mine');
  const [board, setBoard] = useState(false);

  useEffect(() => {
    getResults(runs)
      .then((r) => {
        setRes(r);
        setShared(r.shared);
      })
      .catch((err) => {
        console.error(err);
        showToast('Could not load results.');
      });
  }, [runs]);

  const best =
    res?.best ??
    runs.reduce<Run | null>((b, r) => (!b || r.saved > b.saved ? r : b), null);
  const bestCuts = useMemo(() => new Set(best?.plan ?? []), [best]);
  const bestBurn = useMemo(
    () => simulate(valley, bestCuts),
    [valley, bestCuts]
  );
  const heat = useMemo(() => new Map(res?.cuts ?? []), [res]);

  if (!best) {
    return (
      <div className="screen center">
        <p className="muted">Counting the ashes…</p>
      </div>
    );
  }
  const st = stars(best.saved, parSaved);

  const onShare = async (e: MouseEvent) => {
    if (!state.loggedIn) {
      showToast('Log in to Reddit to share your result.');
      return;
    }
    setBusy('share');
    try {
      const allowed = await canRunAsUser(e.nativeEvent).catch(() => true);
      const r = allowed ? await share() : { ok: false, message: '' };
      if (r.ok) {
        setShared(true);
        showToast(r.message);
      } else if (r.message.startsWith('Firebreak')) {
        await navigator.clipboard?.writeText(r.message).catch(() => undefined);
        showToast('Copied! Paste it in the comments.');
      } else {
        showToast(r.message || 'Could not share right now.');
      }
    } catch {
      showToast('Could not share right now.');
    } finally {
      setBusy(null);
    }
  };

  const onFlair = async () => {
    setBusy('flair');
    try {
      showToast((await wearFlair()).message);
    } catch {
      showToast('Could not set flair.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="screen scroll">
      <header className="topbar">
        <span className="brand">
          Firebreak <b>#{state.dayNumber}</b>
        </span>
        <span className="muted small">{prettyDate(state.day)}</span>
      </header>

      <section className="card result">
        <p className="eyebrow">Today you were a</p>
        <h1 className="title">{rankTitle(best.saved, parSaved)}</h1>
        <Stars n={st} />
        <p className="score">
          You saved <b>{best.saved}%</b> of the valley · par {parSaved}%
        </p>
        <div className="tabs" role="tablist">
          <button
            role="tab"
            aria-selected={view === 'mine'}
            className={view === 'mine' ? 'on' : ''}
            onClick={() => setView('mine')}
          >
            Your best plan
          </button>
          <button
            role="tab"
            aria-selected={view === 'crowd'}
            className={view === 'crowd' ? 'on' : ''}
            onClick={() => setView('crowd')}
          >
            Where everyone cut
          </button>
        </div>
        <div className="result-map">
          {view === 'mine' ? (
            <ValleyMap
              uid="res"
              valley={valley}
              cuts={bestCuts}
              fx={(i) => (bestBurn.burned[i] ? 'ash' : undefined)}
              showWind={false}
            />
          ) : (
            <ValleyMap
              uid="crowd"
              valley={valley}
              cuts={new Set()}
              heat={heat}
              showWind={false}
            />
          )}
        </div>
        <div className="stats">
          <div>
            <b>{res?.players ?? '—'}</b>
            <span>firefighters</span>
          </div>
          <div>
            <b>{res ? `${res.avg}%` : '—'}</b>
            <span>avg saved</span>
          </div>
          <div>
            <b>{res?.rank ? `#${res.rank}` : '—'}</b>
            <span>your rank</span>
          </div>
          <div>
            <b>
              {res && res.streak.streak > 0 ? `🔥${res.streak.streak}` : '—'}
            </b>
            <span>streak</span>
          </div>
        </div>
      </section>

      <div className="stack">
        <button
          className="btn btn--primary"
          disabled={shared || busy !== null}
          onClick={onShare}
        >
          {shared
            ? 'Shared in the comments ✓'
            : busy === 'share'
              ? 'Posting…'
              : 'Share to comments'}
        </button>
        <div className="row">
          <button
            className="btn"
            disabled={busy !== null || !state.loggedIn}
            onClick={onFlair}
          >
            {busy === 'flair' ? 'Setting…' : 'Wear my flair'}
          </button>
          <button className="btn" onClick={() => setBoard(!board)}>
            {board ? 'Hide leaders' : 'Today’s leaders'}
          </button>
        </div>
        {board && res ? (
          <ol className="leaders">
            {res.leaders.length === 0 ? (
              <li className="muted">No one yet.</li>
            ) : null}
            {res.leaders.map((l, i) => (
              <li
                key={l.name}
                className={l.name === state.username ? 'me' : ''}
              >
                <span>
                  {i + 1}. u/{l.name}
                </span>
                <b>{l.score}%</b>
              </li>
            ))}
          </ol>
        ) : null}
        <p className="muted small center-text">
          A new valley burns tomorrow at 00:00 UTC.
        </p>
        <button
          className="btn btn--ghost"
          onClick={(e) => {
            try {
              exitExpandedMode(e.nativeEvent);
            } catch {
              /* already inline */
            }
          }}
        >
          Back to the discussion
        </button>
      </div>
    </div>
  );
};

export const App = () => {
  const [state, setState] = useState<StateResponse | null>(null);
  const [done, setDone] = useState<Run[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    getState()
      .then((s) => {
        setState(s);
        if (s.loggedIn && s.attemptsLeft === 0 && s.runs.length > 0)
          setDone(s.runs);
      })
      .catch((err) => {
        console.error(err);
        setError(true);
      });
  }, []);

  if (error) {
    return (
      <div className="screen center">
        <p className="muted">
          Can’t reach the valley right now. Try reopening the post.
        </p>
      </div>
    );
  }
  if (!state) {
    return (
      <div className="screen center">
        <p className="muted">Scouting the valley…</p>
      </div>
    );
  }
  return done ? (
    <Results state={state} runs={done} />
  ) : (
    <Play state={state} onDone={setDone} />
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
