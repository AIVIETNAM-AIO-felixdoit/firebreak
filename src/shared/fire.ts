// Firebreak: map generation, fire simulation and scoring.
// Pure and deterministic, shared by the client (animation) and the server (scoring).

export const N = 12; // the valley is N x N tiles
export const TRENCHES = 6; // trees you can cut per attempt
export const ATTEMPTS = 3; // attempts per day, best one counts

export const GRASS = 0;
export const TREE = 1;
export const HOUSE = 2;
export const WATER = 3;
export const ROCK = 4;
export type Tile = 0 | 1 | 2 | 3 | 4;

export type Dir = 'N' | 'E' | 'S' | 'W';
export const DIRS: Record<Dir, [number, number]> = {
  N: [0, -1],
  E: [1, 0],
  S: [0, 1],
  W: [-1, 0],
};

export type Valley = {
  day: string;
  tiles: Tile[]; // row-major, length N*N
  wind: Dir;
  sparks: number[];
  houses: number;
  trees: number;
};

// ---------- randomness ----------

export const hashStr = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

export const rngFor = (seed: string) => {
  let a = hashStr(seed);
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// ---------- helpers ----------

export const xy = (i: number): [number, number] => [i % N, Math.floor(i / N)];
export const idx = (x: number, y: number): number => y * N + x;
export const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < N && y < N;
/** Only trees and houses burn; grass clearings, water and rock stop the fire. */
export const flammable = (t: Tile | undefined) => t === TREE || t === HOUSE;
/** A firebreak is a tree you cut down. */
export const diggable = (v: Valley, i: number) => v.tiles[i] === TREE && !v.sparks.includes(i);

// ---------- simulation ----------

export type Burn = {
  /** Cells that catch fire at each tick; ticks[0] is the spark. */
  ticks: number[][];
  burned: Uint8Array;
  /** How each cell caught: 0 = spread, 1 = ember jump (for the animation). */
  jumped: Uint8Array;
};

/**
 * Fire spreads every tick to the four touching tiles that can burn.
 * Wind also carries embers two tiles downwind, so a one-tile trench
 * across the wind gets jumped. Water, rock and trenches never burn.
 */
export const simulate = (v: Valley, trenches: ReadonlySet<number>): Burn => {
  const burned = new Uint8Array(N * N);
  const jumped = new Uint8Array(N * N);
  const [wx, wy] = DIRS[v.wind];
  const canBurn = (i: number) => !burned[i] && !trenches.has(i) && flammable(v.tiles[i]);
  let front = [...v.sparks];
  for (const sp of front) burned[sp] = 1;
  const ticks: number[][] = [front];
  while (front.length > 0) {
    const next: number[] = [];
    for (const c of front) {
      const [x, y] = xy(c);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (!inside(nx, ny)) continue;
        const n = idx(nx, ny);
        if (canBurn(n)) {
          burned[n] = 1;
          next.push(n);
        }
      }
      const ex = x + wx * 2;
      const ey = y + wy * 2;
      if (inside(ex, ey)) {
        const e = idx(ex, ey);
        if (canBurn(e)) {
          burned[e] = 1;
          jumped[e] = 1;
          next.push(e);
        }
      }
    }
    if (next.length) ticks.push(next);
    front = next;
  }
  return { ticks, burned, jumped };
};

export type Outcome = {
  housesSaved: number;
  treesSaved: number;
  /** Share of the valley's value saved, 0-100. Houses are worth 10 trees. */
  saved: number;
};

export const outcome = (v: Valley, trenches: ReadonlySet<number>, burn?: Burn): Outcome => {
  const b = burn ?? simulate(v, trenches);
  let housesSaved = 0;
  let treesSaved = 0;
  v.tiles.forEach((t, i) => {
    if (b.burned[i]) return;
    if (t === HOUSE) housesSaved++;
    if (t === TREE && !trenches.has(i)) treesSaved++;
  });
  const max = v.houses * 10 + v.trees;
  const saved = max > 0 ? Math.round(((housesSaved * 10 + treesSaved) / max) * 100) : 0;
  return { housesSaved, treesSaved, saved };
};

const value = (v: Valley, t: ReadonlySet<number>) => {
  const o = outcome(v, t);
  return o.housesSaved * 10 + o.treesSaved;
};

/** A strong (not always perfect) plan: greedy picks, then one round of moves. */
export const parPlan = (v: Valley): number[] => {
  const plan = new Set<number>();
  for (let k = 0; k < TRENCHES; k++) {
    const burn = simulate(v, plan);
    let best = -1;
    let bestVal = value(v, plan);
    for (let i = 0; i < N * N; i++) {
      if (!burn.burned[i] || plan.has(i) || !diggable(v, i)) continue;
      plan.add(i);
      const val = value(v, plan);
      plan.delete(i);
      if (val > bestVal) {
        bestVal = val;
        best = i;
      }
    }
    if (best < 0) {
      // No single trench helps (e.g. ember jumps): try pairs along the wind.
      const [wx, wy] = DIRS[v.wind];
      for (let i = 0; i < N * N && k < TRENCHES - 1; i++) {
        if (!burn.burned[i] || plan.has(i) || !diggable(v, i)) continue;
        const [x, y] = xy(i);
        if (!inside(x + wx, y + wy)) continue;
        const j = idx(x + wx, y + wy);
        if (plan.has(j) || !diggable(v, j)) continue;
        plan.add(i);
        plan.add(j);
        const val = value(v, plan);
        plan.delete(i);
        plan.delete(j);
        if (val > bestVal) {
          bestVal = val;
          best = i * 1000 + j;
        }
      }
      if (best < 0) break;
      plan.add(Math.floor(best / 1000));
      plan.add(best % 1000);
      k++;
      continue;
    }
    plan.add(best);
  }
  // One improvement pass: move each trench to the best other burned tile.
  for (const t of [...plan]) {
    plan.delete(t);
    const burn = simulate(v, plan);
    let best = t;
    plan.add(t);
    let bestVal = value(v, plan);
    plan.delete(t);
    for (let i = 0; i < N * N; i++) {
      if (!burn.burned[i] || plan.has(i) || !diggable(v, i)) continue;
      plan.add(i);
      const val = value(v, plan);
      plan.delete(i);
      if (val > bestVal) {
        bestVal = val;
        best = i;
      }
    }
    plan.add(best);
  }
  return [...plan];
};

// ---------- valley generation ----------

const pickDir = (r: () => number): Dir => (['N', 'E', 'S', 'W'] as const)[Math.floor(r() * 4)] ?? 'E';

const tryValley = (day: string, attempt: number): Valley => {
  const r = rngFor(`valley:${day}:${attempt}`);
  const wind = pickDir(r);
  const [wx, wy] = DIRS[wind];
  // Map (along the wind, across it) to (x, y). along 0 = upwind edge.
  const fromAA = (a: number, c: number): [number, number] => {
    if (wx > 0) return [a, c];
    if (wx < 0) return [N - 1 - a, c];
    if (wy > 0) return [c, a];
    return [c, N - 1 - a];
  };
  const tiles: Tile[] = Array(N * N).fill(TREE);

  // Clearings: grass blobs that break the forest into corridors.
  const clearings = 5 + Math.floor(r() * 4);
  for (let b = 0; b < clearings; b++) {
    let a = 2 + Math.floor(r() * (N - 4));
    let c = Math.floor(r() * N);
    const steps = 6 + Math.floor(r() * 10);
    for (let s = 0; s < steps; s++) {
      const [x, y] = fromAA(a, c);
      tiles[idx(x, y)] = GRASS;
      const d = Math.floor(r() * 4);
      if (d === 0) a = Math.min(N - 2, a + 1);
      if (d === 1) a = Math.max(2, a - 1);
      if (d === 2) c = Math.min(N - 1, c + 1);
      if (d === 3) c = Math.max(0, c - 1);
    }
  }

  // A river across the wind, with one or two fords.
  if (r() < 0.7) {
    let a = 4 + Math.floor(r() * 3);
    const fords = new Set([Math.floor(r() * N), Math.floor(r() * N)]);
    for (let c = 0; c < N; c++) {
      const [x, y] = fromAA(a, c);
      if (!fords.has(c)) tiles[idx(x, y)] = WATER;
      if (r() < 0.3) a = Math.max(3, Math.min(7, a + (r() < 0.5 ? -1 : 1)));
    }
  }

  // Rocks.
  const rocks = 3 + Math.floor(r() * 4);
  for (let k = 0; k < rocks; k++) {
    const [x, y] = fromAA(2 + Math.floor(r() * (N - 3)), Math.floor(r() * N));
    tiles[idx(x, y)] = ROCK;
  }

  // Village near the downwind edge.
  const vc = 2 + Math.floor(r() * (N - 4));
  const houseCount = 5 + Math.floor(r() * 2);
  let placed = 0;
  for (let k = 0; k < 60 && placed < houseCount; k++) {
    const a = N - 1 - Math.floor(r() * 3);
    const c = Math.max(0, Math.min(N - 1, vc + Math.floor(r() * 5) - 2));
    const [x, y] = fromAA(a, c);
    const i = idx(x, y);
    if (tiles[i] === HOUSE || tiles[i] === WATER) continue;
    tiles[i] = HOUSE;
    placed++;
  }

  // The fire line: five burning trees on the upwind edge.
  const sc = Math.floor(r() * (N - 4));
  const sparks: number[] = [];
  for (let k = 0; k < 5; k++) {
    const [x, y] = fromAA(0, sc + k);
    const i = idx(x, y);
    tiles[i] = TREE;
    sparks.push(i);
  }

  let houses = 0;
  let trees = 0;
  for (const t of tiles) {
    if (t === HOUSE) houses++;
    if (t === TREE) trees++;
  }
  return { day, tiles, wind, sparks, houses, trees: trees - sparks.length };
};

const cache = new Map<string, { valley: Valley; par: number[]; parSaved: number; baseline: number }>();

/**
 * The day's valley. Rejects maps where the fire can't reach the village,
 * or where even a good plan saves fewer than half the houses.
 */
export const dailyValley = (day: string) => {
  const hit = cache.get(day);
  if (hit) return hit;
  let chosen: { valley: Valley; par: number[]; parSaved: number; baseline: number } | null = null;
  for (let a = 0; a < 30; a++) {
    const v = tryValley(day, a);
    const base = outcome(v, new Set());
    if (base.housesSaved > v.houses * 0.34) continue; // fire must threaten the village
    const par = parPlan(v);
    const p = outcome(v, new Set(par));
    if (p.housesSaved < Math.ceil(v.houses * 0.6)) continue; // must be savable
    if (p.saved - base.saved < 25) continue; // trenches must matter
    chosen = { valley: v, par, parSaved: p.saved, baseline: base.saved };
    break;
  }
  if (!chosen) {
    const v = tryValley(day, 0);
    const par = parPlan(v);
    chosen = { valley: v, par, parSaved: outcome(v, new Set(par)).saved, baseline: outcome(v, new Set()).saved };
  }
  cache.set(day, chosen);
  return chosen;
};

export const stars = (saved: number, parSaved: number): number => {
  if (saved >= parSaved) return 3;
  if (saved >= parSaved - 8) return 2;
  if (saved >= parSaved - 20) return 1;
  return 0;
};

export const rankTitle = (saved: number, parSaved: number): string =>
  ['Smoke Eater', 'Ranger', 'Fire Warden', 'Fire Chief'][stars(saved, parSaved)] ?? 'Ranger';

/** Validates a submitted plan. Returns the cleaned set or null. */
export const cleanPlan = (v: Valley, raw: unknown): Set<number> | null => {
  if (!Array.isArray(raw) || raw.length > TRENCHES) return null;
  const s = new Set<number>();
  for (const n of raw) {
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n >= N * N) return null;
    if (!diggable(v, n)) return null;
    s.add(n);
  }
  return s;
};
