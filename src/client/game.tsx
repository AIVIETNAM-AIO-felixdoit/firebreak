import './index.css';

import { StrictMode, useEffect, useMemo, useState, type MouseEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { canRunAsUser, exitExpandedMode, showToast } from '@devvit/web/client';
import {
  SCENES_PER_DAY,
  dailyTitle,
  modeFor,
  prettyDate,
  shareText,
  tierOf,
  type HeatBin,
  type ResultsResponse,
  type StateResponse,
  type Tap,
} from '../shared/game';
import { scenesFor } from './scenes';
import { Board } from './Board';
import { getResults, getState, sendTap, share, wearFlair } from './api';
import { isMuted, setMuted, sfx } from './sfx';

const HINT_KEY = 'cg:hint-seen';

type Reveal = { heat: HeatBin[]; pct: number; pts: number; others: number };

/** Counts from 0 up to `to` after a short delay. */
const CountUp = ({ to, delay = 450 }: { to: number; delay?: number }) => {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now() + delay;
    const step = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - t0) / 700));
      setV(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, delay]);
  return <>{v}</>;
};

const MuteButton = () => {
  const [muted, setM] = useState(isMuted);
  return (
    <button
      className="mute"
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

const Dots = ({ at, done }: { at: number; done: number }) => (
  <div className="flex gap-1.5" aria-label={`Scene ${at + 1} of ${SCENES_PER_DAY}`}>
    {Array.from({ length: SCENES_PER_DAY }, (_, i) => (
      <span key={i} className={`dot ${i < done ? 'dot--done' : ''} ${i === at ? 'dot--at' : ''}`} />
    ))}
  </div>
);

const Play = ({
  state,
  onFinish,
}: {
  state: StateResponse;
  onFinish: (taps: Tap[]) => void;
}) => {
  const scenes = useMemo(() => scenesFor(state.day), [state.day]);
  const firstOpen = state.taps.findIndex((t) => t === null);
  const [index, setIndex] = useState(firstOpen < 0 ? 0 : firstOpen);
  const [taps, setTaps] = useState<(Tap | null)[]>(state.taps);
  const [draft, setDraft] = useState<Tap | null>(null);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState(() => {
    try {
      return !localStorage.getItem(HINT_KEY);
    } catch {
      return true;
    }
  });

  const scene = scenes[index];
  if (!scene) return null;
  const last = index === SCENES_PER_DAY - 1;
  const mode = modeFor(state.day, index);
  const twist = mode.kind === 'split';

  const lockIn = async () => {
    if (!draft || busy) return;
    setBusy(true);
    try {
      const r = await sendTap(index, draft);
      const next = [...taps];
      next[index] = draft;
      setTaps(next);
      setReveal(r);
      sfx.reveal(r.others > 0 ? r.pts : 60);
      if (hint) {
        setHint(false);
        try {
          localStorage.setItem(HINT_KEY, '1');
        } catch {
          /* storage may be blocked */
        }
      }
    } catch (err) {
      console.error(err);
      showToast('Could not reach the crowd. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const next = () => {
    if (last) {
      const all = taps.filter((t): t is Tap => t !== null);
      if (all.length === SCENES_PER_DAY) {
        sfx.finish();
        onFinish(all);
      }
      return;
    }
    setIndex(index + 1);
    setDraft(null);
    setReveal(null);
  };

  const tier = reveal ? tierOf(reveal.pts, reveal.others) : null;
  const pickDraft = (t: Tap) => {
    sfx.tap();
    setDraft(t);
  };

  return (
    <div className="screen">
      <header className="topbar">
        <span className="brand">Common Ground <b>#{state.dayNumber}</b></span>
        <div className="flex items-center gap-2">
          <Dots at={index} done={taps.filter(Boolean).length} />
          <MuteButton />
        </div>
      </header>

      <div className={`prompt ${twist ? 'prompt--twist' : ''}`} key={scene.id}>
        {twist ? <span className="twist-badge">Twist round</span> : null}
        <h2>{scene.prompt}</h2>
        <p>
          {reveal
            ? 'Here’s where everyone tapped.'
            : mode.kind === 'split'
              ? <>Don’t follow the crowd. Find a spot only <b>{mode.words}</b> players pick.</>
              : 'Tap where you think everyone else will.'}
        </p>
      </div>

      <div className="stage">
        <Board
          uid={`play-${index}`}
          scene={scene}
          tap={reveal ? taps[index] ?? null : draft}
          heat={reveal ? reveal.heat : null}
          {...(reveal ? {} : { onTap: pickDraft })}
        />
        {hint && !draft ? (
          <div className="hint">
            Not your favorite. The one you think <em>most people</em> will pick.
          </div>
        ) : null}
      </div>

      <footer className="actions">
        {reveal && tier ? (
          <>
            <div className="verdict">
              <span className="chip">{tier.emoji} {tier.label}</span>
              <span>
                {reveal.others === 0 ? (
                  'You’re first today. Your tap is the target now.'
                ) : mode.kind === 'split' ? (
                  <>
                    Aim {mode.target}% · got <b><CountUp to={reveal.pct} />%</b> of {reveal.others}
                  </>
                ) : (
                  <>
                    <b><CountUp to={reveal.pct} />%</b> of {reveal.others} {reveal.others === 1 ? 'player' : 'players'} stood with you
                  </>
                )}
              </span>
              {reveal.others > 0 ? (
                <span className="pts">
                  +<CountUp to={reveal.pts} delay={900} />
                </span>
              ) : null}
            </div>
            <button className="btn btn--primary" onClick={next}>
              {last ? 'See my result' : 'Next scene →'}
            </button>
          </>
        ) : (
          <button className="btn btn--primary" disabled={!draft || busy} onClick={lockIn}>
            {busy ? 'Asking the crowd…' : draft ? 'Lock it in' : 'Tap the picture'}
          </button>
        )}
      </footer>
    </div>
  );
};

const Results = ({ state, taps }: { state: StateResponse; taps: Tap[] }) => {
  const scenes = useMemo(() => scenesFor(state.day), [state.day]);
  const [res, setRes] = useState<ResultsResponse | null>(null);
  const [shared, setShared] = useState(state.shared);
  const [busy, setBusy] = useState<'share' | 'flair' | null>(null);
  const [board, setBoard] = useState(false);

  useEffect(() => {
    getResults(taps)
      .then((r) => {
        setRes(r);
        setShared(r.shared);
      })
      .catch((err) => {
        console.error(err);
        showToast('Could not load results.');
      });
  }, [taps]);

  if (!res) {
    return (
      <div className="screen center">
        <p className="muted">Counting the crowd…</p>
      </div>
    );
  }

  const onShare = async (e: MouseEvent) => {
    if (!state.loggedIn) {
      showToast('Log in to Reddit to share your result.');
      return;
    }
    setBusy('share');
    try {
      const allowed = await canRunAsUser(e.nativeEvent).catch(() => true);
      const r = allowed ? await share() : { ok: false, message: shareText(state.day, res.scenes, res.streak.streak) };
      if (r.ok) {
        setShared(true);
        showToast(r.message);
      } else {
        // Fall back to the clipboard so the player can paste it themselves.
        await navigator.clipboard?.writeText(r.message).catch(() => undefined);
        showToast(r.message.startsWith('Common Ground') ? 'Copied! Paste it in the comments.' : r.message);
      }
    } finally {
      setBusy(null);
    }
  };

  const onFlair = async () => {
    setBusy('flair');
    try {
      const r = await wearFlair();
      showToast(r.message);
    } catch {
      showToast('Could not set flair.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="screen scroll">
      <header className="topbar">
        <span className="brand">Common Ground <b>#{state.dayNumber}</b></span>
        <span className="muted small">{prettyDate(state.day)}</span>
      </header>

      <section className="card result">
        <p className="eyebrow">Today you were a</p>
        <h1 className="title">{dailyTitle(res.score, res.scored)}</h1>
        {res.scored === 0 ? (
          <p className="score">You played first. Your taps are today’s target for everyone else.</p>
        ) : (
          <p className="score">
            <b><CountUp to={res.score} delay={200} /></b>/100 crowd sense
          </p>
        )}
        <div className="thumbs">
          {res.scenes.map((s, i) => {
            const sc = scenes[i];
            if (!sc) return null;
            const t = tierOf(s.pts, s.others);
            return (
              <figure key={sc.id} className="thumb">
                <Board uid={`r-${i}`} scene={sc} tap={s.tap} heat={s.heat} small />
                <figcaption>
                  {t.emoji} {s.others === 0 ? 'first' : s.pts}
                  {modeFor(state.day, i).kind === 'split' ? <span className="twist-mini">twist</span> : null}
                </figcaption>
              </figure>
            );
          })}
        </div>
        <div className="stats">
          <div><b>{res.players}</b><span>played</span></div>
          <div><b>{res.rank ? `#${res.rank}` : '—'}</b><span>your rank</span></div>
          <div><b>{res.streak.streak > 0 ? `🔥 ${res.streak.streak}` : '—'}</b><span>day streak</span></div>
        </div>
      </section>

      <div className="stack">
        <button className="btn btn--primary" disabled={shared || busy !== null} onClick={onShare}>
          {shared ? 'Shared in the comments ✓' : busy === 'share' ? 'Posting…' : 'Share to comments'}
        </button>
        <div className="row">
          <button className="btn" disabled={busy !== null || !state.loggedIn} onClick={onFlair}>
            {busy === 'flair' ? 'Setting…' : 'Wear my flair'}
          </button>
          <button className="btn" onClick={() => setBoard(!board)}>
            {board ? 'Hide leaders' : 'Today’s leaders'}
          </button>
        </div>
        {board ? (
          <ol className="leaders">
            {res.leaders.length === 0 ? <li className="muted">No one yet. Be the first.</li> : null}
            {res.leaders.map((l, i) => (
              <li key={l.name} className={l.name === state.username ? 'me' : ''}>
                <span>{i + 1}. u/{l.name}</span>
                <b>{l.score}</b>
              </li>
            ))}
          </ol>
        ) : null}
        <p className="muted small center-text">
          Scores move as more people play. Come back tonight, and tomorrow for five new scenes.
        </p>
        <button className="btn btn--ghost" onClick={(e) => { try { exitExpandedMode(e.nativeEvent); } catch { /* already inline */ } }}>
          Back to the discussion
        </button>
      </div>
    </div>
  );
};

export const App = () => {
  const [state, setState] = useState<StateResponse | null>(null);
  const [done, setDone] = useState<Tap[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    getState()
      .then((s) => {
        setState(s);
        const all = s.taps.filter((t): t is Tap => t !== null);
        if (all.length === SCENES_PER_DAY) setDone(all);
      })
      .catch((err) => {
        console.error(err);
        setError(true);
      });
  }, []);

  if (error) {
    return (
      <div className="screen center">
        <p className="muted">The crowd is unreachable right now. Try reopening the post.</p>
      </div>
    );
  }
  if (!state) {
    return (
      <div className="screen center">
        <p className="muted">Gathering the crowd…</p>
      </div>
    );
  }
  return done ? <Results state={state} taps={done} /> : <Play state={state} onFinish={setDone} />;
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
