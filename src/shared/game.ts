// Day helpers and API shapes shared by the client and the server.

const EPOCH = Date.UTC(2026, 11, 1); // Firebreak #1 = Dec 1, 2026

export const todayKey = (d: Date = new Date()): string => d.toISOString().slice(0, 10);

export const isDayKey = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

export const dayNumber = (day: string): number =>
  Math.floor((Date.parse(`${day}T00:00:00Z`) - EPOCH) / 86_400_000) + 1;

export const prettyDate = (day: string): string =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

export const prevDay = (day: string): string =>
  todayKey(new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000));

// ---- API shapes ----

export type Run = {
  plan: number[];
  saved: number;
  housesSaved: number;
  treesSaved: number;
};

export type StreakInfo = { streak: number; best: number; played: number };

export type Yesterday = {
  day: string;
  players: number;
  avg: number;
  top: { name: string; saved: number; plan: number[] } | null;
};

export type StateResponse = {
  day: string;
  dayNumber: number;
  isToday: boolean;
  loggedIn: boolean;
  username: string | null;
  runs: Run[];
  attemptsLeft: number;
  players: number;
  avg: number;
  streak: StreakInfo;
  shared: boolean;
  yesterday: Yesterday | null;
};

export type RunRequest = { plan: number[] };

export type RunResponse = {
  run: Run;
  attemptsLeft: number;
  best: number;
  counted: boolean;
};

export type LeaderRow = { name: string; score: number };

export type ResultsResponse = {
  best: Run | null;
  parSaved: number;
  cuts: [number, number][]; // [cell, how many players cut it]
  players: number;
  avg: number;
  rank: number | null;
  leaders: LeaderRow[];
  streak: StreakInfo;
  shared: boolean;
};

export type ShareResponse = { ok: boolean; message: string };
export type FlairResponse = { ok: boolean; message: string };
