import type {
  FlairResponse,
  ResultsResponse,
  Run,
  RunResponse,
  ShareResponse,
  StateResponse,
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
export const sendRun = (plan: number[]) => call<RunResponse>('run', { plan });
export const getResults = (runs: Run[]) => call<ResultsResponse>('results', { runs });
export const share = () => call<ShareResponse>('share', {});
export const wearFlair = () => call<FlairResponse>('flair', {});
