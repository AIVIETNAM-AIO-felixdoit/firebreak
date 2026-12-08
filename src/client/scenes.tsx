import type { ReactNode } from 'react';
import { SCENES_PER_DAY } from '../shared/game';

// ---------- seeded randomness ----------

const hash = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

export type Rng = () => number;

export const rngFor = (seed: string): Rng => {
  let a = hash(seed);
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const pick = <T,>(rng: Rng, arr: readonly T[]): T => {
  const v = arr[Math.floor(rng() * arr.length)];
  if (v === undefined) throw new Error('empty pick');
  return v;
};

const shuffle = <T,>(rng: Rng, arr: readonly T[]): T[] => {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const a = out[i];
    const b = out[j];
    if (a === undefined || b === undefined) continue;
    out[i] = b;
    out[j] = a;
  }
  return out;
};

const range = (a: number, b: number, rng: Rng) => a + (b - a) * rng();

// ---------- palette ----------

export const INK = '#1d1830';
export const PAPER = '#f6efe3';
const COLORS = ['#ff5a36', '#6b3fa0', '#1f8a8a', '#f2b134', '#3d6fd6', '#e8749a', '#5aa469'];

export type Scene = {
  id: string;
  prompt: string;
  dark: boolean;
  art: ReactNode;
};

type Maker = (rng: Rng) => Omit<Scene, 'id'>;

// ---------- the scenes ----------

const doors: Maker = (rng) => {
  const n = 5 + Math.floor(rng() * 3);
  const cols = shuffle(rng, COLORS);
  const w = 72 / n;
  const gap = (84 - w * n) / (n - 1);
  const odd = Math.floor(rng() * n);
  return {
    prompt: 'Pick a door.',
    dark: false,
    art: (
      <g>
        <rect width="100" height="100" fill="#efe2cf" />
        <rect y="78" width="100" height="22" fill="#d9c5a8" />
        {Array.from({ length: n }, (_, i) => {
          const x = 8 + i * (w + gap);
          const top = 30;
          const h = 48;
          const fill = cols[i % cols.length];
          return (
            <g key={i}>
              <path
                d={`M${x},${top + h} V${top + w / 2} A${w / 2},${w / 2} 0 0 1 ${x + w},${top + w / 2} V${top + h} Z`}
                fill={fill}
                stroke={INK}
                strokeWidth="0.8"
              />
              {i === odd ? (
                <circle cx={x + w / 2} cy={top + w / 2 + 2} r={w / 5} fill="#fff6d6" stroke={INK} strokeWidth="0.6" />
              ) : null}
              <circle cx={x + w * 0.78} cy={top + h * 0.62} r="0.9" fill={INK} />
            </g>
          );
        })}
      </g>
    ),
  };
};

const stars: Maker = (rng) => {
  const n = 28 + Math.floor(rng() * 14);
  const pts = Array.from({ length: n }, () => ({
    x: range(6, 94, rng),
    y: range(6, 94, rng),
    r: range(0.4, 1.3, rng),
  }));
  const big = Math.floor(rng() * n);
  const moon = { x: pick(rng, [16, 84]), y: pick(rng, [16, 80]) };
  return {
    prompt: 'Pick a star.',
    dark: true,
    art: (
      <g>
        <rect width="100" height="100" fill="#151231" />
        <circle cx={moon.x} cy={moon.y} r="7" fill="#f6e7b8" />
        <circle cx={moon.x + 3} cy={moon.y - 2} r="6.2" fill="#151231" />
        {pts.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={i === big ? 2.2 : p.r} fill={i === big ? '#ffd76a' : '#fdf8ea'} />
        ))}
      </g>
    ),
  };
};

const cinema: Maker = (rng) => {
  const cols = 8;
  const rows = 6;
  const taken = new Set(
    Array.from({ length: Math.floor(range(6, 14, rng)) }, () => Math.floor(rng() * cols * rows))
  );
  return {
    prompt: 'Pick a seat.',
    dark: true,
    art: (
      <g>
        <rect width="100" height="100" fill="#2a1f3d" />
        <path d="M10,14 Q50,6 90,14 L90,20 Q50,12 10,20 Z" fill="#fdf8ea" />
        {Array.from({ length: rows * cols }, (_, i) => {
          const c = i % cols;
          const r = Math.floor(i / cols);
          const x = 9 + c * 10.6 + (c >= cols / 2 ? 3 : 0);
          const y = 34 + r * 10;
          const busy = taken.has(i);
          return (
            <g key={i}>
              <rect x={x} y={y} width="7.6" height="6.4" rx="1.6" fill={busy ? '#5a4a78' : '#d64550'} />
              {busy ? <circle cx={x + 3.8} cy={y - 0.6} r="2.2" fill="#8a7aa8" /> : null}
            </g>
          );
        })}
      </g>
    ),
  };
};

const island: Maker = (rng) => {
  const k = 14;
  const cx = range(44, 56, rng);
  const cy = range(46, 56, rng);
  const radii = Array.from({ length: k }, () => range(22, 36, rng));
  const pts = radii.map((r, i) => {
    const a = (i / k) * Math.PI * 2;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8] as const;
  });
  const mid = (i: number) => {
    const p = pts[i % k] ?? [cx, cy];
    const n = pts[(i + 1) % k] ?? p;
    return `${((p[0] + n[0]) / 2).toFixed(1)},${((p[1] + n[1]) / 2).toFixed(1)}`;
  };
  const path =
    `M${mid(0)} ` +
    Array.from({ length: k }, (_, i) => {
      const c = pts[(i + 1) % k] ?? [cx, cy];
      return `Q${c[0].toFixed(1)},${c[1].toFixed(1)} ${mid(i + 1)}`;
    }).join(' ') +
    ' Z';
  const palm = { x: cx + range(-10, 10, rng), y: cy + range(-8, 4, rng) };
  return {
    prompt: 'Bury the treasure.',
    dark: false,
    art: (
      <g>
        <rect width="100" height="100" fill="#7fc4d8" />
        <path d={path} fill="#bfe7ef" transform={`translate(${cx} ${cy}) scale(1.12) translate(${-cx} ${-cy})`} />
        <path d={path} fill="#ecd29b" stroke="#c9a96b" strokeWidth="0.6" />
        <rect x={palm.x - 0.6} y={palm.y - 8} width="1.2" height="9" fill="#7a5532" />
        {[
          [-3, -25],
          [3, 25],
          [-2, -60],
          [2, 60],
        ].map(([dx, rot], i) => (
          <ellipse key={i} cx={palm.x + (dx ?? 0)} cy={palm.y - 8.5} rx="3.6" ry="1.2" fill="#3f8f4f" transform={`rotate(${rot ?? 0} ${palm.x} ${palm.y - 8})`} />
        ))}
        <circle cx={cx + range(-14, 14, rng)} cy={cy + range(6, 14, rng)} r="2" fill="#a5967f" />
      </g>
    ),
  };
};

const numbers: Maker = (rng) => {
  const nums = shuffle(rng, Array.from({ length: 12 }, (_, i) => i + 1));
  return {
    prompt: 'Pick a number.',
    dark: false,
    art: (
      <g>
        <rect width="100" height="100" fill={PAPER} />
        {nums.map((n, i) => {
          const c = i % 4;
          const r = Math.floor(i / 4);
          const x = 14 + c * 24 + range(-3, 3, rng);
          const y = 24 + r * 28 + range(-3, 3, rng);
          return (
            <text
              key={n}
              x={x}
              y={y}
              fontSize={range(9, 15, rng)}
              fontFamily="Georgia, serif"
              fontWeight="700"
              textAnchor="middle"
              dominantBaseline="middle"
              fill={COLORS[i % COLORS.length]}
              transform={`rotate(${range(-12, 12, rng).toFixed(1)} ${x} ${y})`}
            >
              {n}
            </text>
          );
        })}
      </g>
    ),
  };
};

const cake: Maker = (rng) => {
  const sprinkles = Array.from({ length: 40 }, () => {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * 30;
    return { x: 50 + Math.cos(a) * r, y: 50 + Math.sin(a) * r, rot: rng() * 180, c: pick(rng, COLORS) };
  });
  const cherry = { a: rng() * Math.PI * 2, r: range(8, 24, rng) };
  return {
    prompt: 'Take the first bite.',
    dark: false,
    art: (
      <g>
        <rect width="100" height="100" fill="#f3d9d2" />
        <circle cx="50" cy="50" r="42" fill="#fdf8ea" stroke="#e0cfc2" strokeWidth="1" />
        <circle cx="50" cy="50" r="36" fill="#f7b7c3" stroke="#e48fa2" strokeWidth="1.4" />
        {sprinkles.map((s, i) => (
          <rect key={i} x={s.x - 1.2} y={s.y - 0.35} width="2.4" height="0.7" rx="0.35" fill={s.c} transform={`rotate(${s.rot} ${s.x} ${s.y})`} />
        ))}
        <circle cx={50 + Math.cos(cherry.a) * cherry.r} cy={50 + Math.sin(cherry.a) * cherry.r} r="3" fill="#c8102e" />
      </g>
    ),
  };
};

const building: Maker = (rng) => {
  const cols = 4;
  const rows = 6;
  const lit = Array.from({ length: cols * rows }, () => rng() < 0.4);
  return {
    prompt: 'Which window is yours?',
    dark: true,
    art: (
      <g>
        <rect width="100" height="100" fill="#20304f" />
        <rect x="18" y="10" width="64" height="90" fill="#a8553c" />
        <rect x="16" y="8" width="68" height="4" fill="#7d3b28" />
        {lit.map((on, i) => {
          const c = i % cols;
          const r = Math.floor(i / cols);
          return (
            <rect key={i} x={24 + c * 14.5} y={16 + r * 12} width="8" height="8" fill={on ? '#ffd76a' : '#2b2140'} stroke="#7d3b28" strokeWidth="0.6" />
          );
        })}
        <rect x="45" y="88" width="10" height="12" fill="#2b2140" />
      </g>
    ),
  };
};

const blank: Maker = (rng) => {
  const dot = { x: range(20, 80, rng), y: range(20, 80, rng) };
  return {
    prompt: 'Anywhere at all.',
    dark: false,
    art: (
      <g>
        <rect width="100" height="100" fill={PAPER} />
        <line x1="50" y1="0" x2="50" y2="100" stroke="#e6dccb" strokeWidth="0.5" />
        <circle cx={dot.x} cy={dot.y} r="1.2" fill={INK} />
      </g>
    ),
  };
};

const clock: Maker = () => ({
  prompt: 'Pick a time.',
  dark: false,
  art: (
    <g>
      <rect width="100" height="100" fill="#e9eef2" />
      <circle cx="50" cy="50" r="42" fill="#fdfdfb" stroke={INK} strokeWidth="2" />
      {Array.from({ length: 60 }, (_, i) => {
        const a = (i / 60) * Math.PI * 2;
        const long = i % 5 === 0;
        const r1 = long ? 35 : 38;
        return (
          <line key={i} x1={50 + Math.sin(a) * r1} y1={50 - Math.cos(a) * r1} x2={50 + Math.sin(a) * 40} y2={50 - Math.cos(a) * 40} stroke={INK} strokeWidth={long ? 1.2 : 0.4} />
        );
      })}
      {Array.from({ length: 12 }, (_, i) => {
        const a = ((i + 1) / 12) * Math.PI * 2;
        return (
          <text key={i} x={50 + Math.sin(a) * 29} y={50 - Math.cos(a) * 29} fontSize="6" fontFamily="Georgia, serif" textAnchor="middle" dominantBaseline="central" fill={INK}>
            {i + 1}
          </text>
        );
      })}
      <circle cx="50" cy="50" r="1.5" fill={INK} />
    </g>
  ),
});

const shapes: Maker = (rng) => {
  const kinds = ['circle', 'square', 'triangle', 'diamond'] as const;
  const cells: { k: string; c: string }[] = Array.from({ length: 16 }, () => ({
    k: pick(rng, kinds),
    c: pick(rng, COLORS.slice(0, 4)),
  }));
  const odd = Math.floor(rng() * 16);
  cells[odd] = { k: 'star', c: INK };
  return {
    prompt: 'Pick a shape.',
    dark: false,
    art: (
      <g>
        <rect width="100" height="100" fill={PAPER} />
        {cells.map((cell, i) => {
          const x = 17 + (i % 4) * 22;
          const y = 17 + Math.floor(i / 4) * 22;
          const s = 7;
          if (i === odd) {
            const pts = Array.from({ length: 10 }, (_, j) => {
              const a = (j / 10) * Math.PI * 2 - Math.PI / 2;
              const r = j % 2 ? s * 0.45 : s;
              return `${(x + Math.cos(a) * r).toFixed(1)},${(y + Math.sin(a) * r).toFixed(1)}`;
            }).join(' ');
            return <polygon key={i} points={pts} fill={cell.c} />;
          }
          if (cell.k === 'circle') return <circle key={i} cx={x} cy={y} r={s} fill={cell.c} />;
          if (cell.k === 'square') return <rect key={i} x={x - s} y={y - s} width={s * 2} height={s * 2} rx="1" fill={cell.c} />;
          if (cell.k === 'triangle') return <polygon key={i} points={`${x},${y - s} ${x + s},${y + s} ${x - s},${y + s}`} fill={cell.c} />;
          return <polygon key={i} points={`${x},${y - s} ${x + s},${y} ${x},${y + s} ${x - s},${y}`} fill={cell.c} />;
        })}
      </g>
    ),
  };
};

const bench: Maker = (rng) => {
  const pigeons = Array.from({ length: 2 + Math.floor(rng() * 3) }, () => range(10, 90, rng));
  return {
    prompt: 'Sit on the bench.',
    dark: false,
    art: (
      <g>
        <rect width="100" height="100" fill="#cfe6d2" />
        <rect y="66" width="100" height="34" fill="#b7d3a0" />
        <circle cx="82" cy="20" r="8" fill="#ffe08a" />
        <rect x="8" y="44" width="84" height="5" rx="1" fill="#9c6b43" />
        <rect x="8" y="52" width="84" height="5" rx="1" fill="#9c6b43" />
        <rect x="6" y="58" width="88" height="5" rx="1" fill="#b98457" />
        <rect x="12" y="63" width="3" height="14" fill="#3b3b3b" />
        <rect x="85" y="63" width="3" height="14" fill="#3b3b3b" />
        <rect x="48.5" y="63" width="3" height="14" fill="#3b3b3b" />
        {pigeons.map((x, i) => (
          <g key={i}>
            <ellipse cx={x} cy="84" rx="3" ry="2" fill="#8c8c9c" />
            <circle cx={x + 2.6} cy="82" r="1.3" fill="#6f6f80" />
          </g>
        ))}
      </g>
    ),
  };
};

const MAKERS: Record<string, Maker> = {
  doors,
  stars,
  cinema,
  island,
  numbers,
  cake,
  building,
  blank,
  clock,
  shapes,
  bench,
};

/** The five scenes for a day. The same day always gives the same scenes. */
export const scenesFor = (day: string): Scene[] => {
  const order = shuffle(rngFor(`order:${day}`), Object.keys(MAKERS)).slice(0, SCENES_PER_DAY);
  return order.map((id) => {
    const make = MAKERS[id];
    if (!make) throw new Error(`unknown scene ${id}`);
    return { id, ...make(rngFor(`${id}:${day}`)) };
  });
};
