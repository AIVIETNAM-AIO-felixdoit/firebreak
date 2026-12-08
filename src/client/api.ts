import type {
  FlairResponse,
  ResultsResponse,
  ShareResponse,
  StateResponse,
  Tap,
  TapResponse,
} from '../shared/game';

const call = async <T,>(path: string, body?: unknown): Promise<T> => {
  const res = await fetch(`/api/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? null : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  const data: T = await res.json();
  return data;
};

export const getState = () => call<StateResponse>('state');
export const sendTap = (scene: number, t: Tap) => call<TapResponse>('tap', { scene, ...t });
export const getResults = (taps: Tap[]) => call<ResultsResponse>('results', { taps });
export const share = () => call<ShareResponse>('share', {});
export const wearFlair = () => call<FlairResponse>('flair', {});
