import './index.css';

import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { requestExpandedMode } from '@devvit/web/client';
import { SCENES_PER_DAY, prettyDate, type StateResponse } from '../shared/game';
import { scenesFor } from './scenes';
import { Board } from './Board';
import { getState } from './api';

const Recap = ({ state }: { state: StateResponse }) => {
  const y = state.yesterday;
  const scene = useMemo(() => (y ? scenesFor(y.day)[y.scene] : undefined), [y]);
  if (!y || !scene) return null;
  return (
    <div className="recap">
      <div className="recap-board">
        <Board uid="recap" scene={scene} tap={null} heat={y.heat} small />
      </div>
      <p>
        <b>Yesterday</b>: {y.players} players. On “{scene.prompt.replace(/\.$/, '')}”, <b>{y.peakShare}%</b> landed on one spot.
      </p>
    </div>
  );
};

export const Splash = () => {
  const [state, setState] = useState<StateResponse | null>(null);
  useEffect(() => {
    getState().then(setState).catch(console.error);
  }, []);
  const scenes = useMemo(() => (state ? scenesFor(state.day) : []), [state]);
  const done = state ? state.taps.filter(Boolean).length : 0;
  const finished = done === SCENES_PER_DAY;

  return (
    <div className="splash">
      <div className="splash-art" aria-hidden="true">
        {scenes.slice(0, 3).map((s, i) => (
          <div key={s.id} className={`splash-tile splash-tile--${i}`}>
            <Board uid={`s-${i}`} scene={s} tap={null} heat={null} small />
          </div>
        ))}
      </div>
      <div className="splash-copy">
        <p className="eyebrow">
          {state ? `#${state.dayNumber} · ${prettyDate(state.day)}` : 'Daily'}
        </p>
        <h1 className="title">Common Ground</h1>
        <p className="lede">Five pictures. Tap where you think <em>everyone else</em> will.</p>
        <button
          className="btn btn--primary btn--big"
          onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
        >
          {finished ? 'See today’s crowd map' : done > 0 ? `Continue (${done}/${SCENES_PER_DAY})` : 'Play today'}
        </button>
        {state?.yesterday ? (
          <Recap state={state} />
        ) : null}
        <p className="muted small">
          {state
            ? [
                `${state.playersToday} played`,
                state.streak.streak > 0 ? `🔥 ${state.streak.streak}-day streak` : null,
                state.isToday ? '~2 min' : 'Archive puzzle',
              ]
                .filter(Boolean)
                .join(' · ')
            : '~2 min'}
        </p>
      </div>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
