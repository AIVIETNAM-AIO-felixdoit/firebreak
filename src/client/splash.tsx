import './index.css';

import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { requestExpandedMode } from '@devvit/web/client';
import { ATTEMPTS, dailyValley } from '../shared/fire';
import { prettyDate, type StateResponse } from '../shared/game';
import { ValleyMap, WindBadge } from './Valley';
import { getState } from './api';

export const Splash = () => {
  const [state, setState] = useState<StateResponse | null>(null);
  useEffect(() => {
    getState().then(setState).catch(console.error);
  }, []);
  const day = state?.day;
  const valley = useMemo(() => (day ? dailyValley(day).valley : null), [day]);
  const best = state ? state.runs.reduce((m, r) => Math.max(m, r.saved), 0) : 0;
  const played = (state?.runs.length ?? 0) > 0;
  const out = state ? state.attemptsLeft === 0 && played : false;

  return (
    <div className="splash">
      <div className="splash-map">
        {valley ? <ValleyMap uid="splash" valley={valley} cuts={new Set()} small /> : <div className="map-skel" />}
      </div>
      <div className="splash-copy">
        <p className="eyebrow">{state ? `#${state.dayNumber} · ${prettyDate(state.day)}` : 'Daily'}</p>
        <h1 className="title title--fire">Firebreak</h1>
        <p className="lede">
          A wildfire is coming. Cut <b>six trees</b> to save the village.
        </p>
        {valley ? (
          <p className="splash-hud">
            <WindBadge valley={valley} /> <span>🏠 ×{valley.houses}</span>
          </p>
        ) : null}
        <button className="btn btn--fire btn--big" onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}>
          {out ? 'See results' : played ? `Keep fighting (best ${best}%)` : 'Fight today’s fire'}
        </button>
        <p className="muted small">
          {state
            ? [
                state.players > 0 ? `${state.players} firefighters · ${state.avg}% saved on average` : 'Be the first firefighter today',
                state.streak.streak > 0 ? `🔥 ${state.streak.streak}-day streak` : null,
                state.isToday ? `${ATTEMPTS} tries` : 'Archive fire',
              ]
                .filter(Boolean)
                .join(' · ')
            : ' '}
        </p>
        {state?.yesterday?.top ? (
          <p className="yesterday small">
            Yesterday: {state.yesterday.players} firefighters. Top: u/{state.yesterday.top.name} saved {state.yesterday.top.saved}%.
          </p>
        ) : null}
      </div>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
