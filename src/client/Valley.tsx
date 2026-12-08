import { memo, type ReactNode } from 'react';
import { DIRS, HOUSE, N, ROCK, TREE, WATER, xy, type Valley } from '../shared/fire';

const S = 10; // tile size in SVG units

/** Tile state during a burn: undefined = untouched, 'fire' = burning, 'ash' = burnt. */
export type CellFx = 'fire' | 'ash' | undefined;

type Props = {
  valley: Valley;
  cuts: ReadonlySet<number>;
  fx?: (i: number) => CellFx;
  embers?: number[]; // cells that just caught from an ember jump (animate a flying spark)
  heat?: Map<number, number>; // community cut counts
  onTile?: (i: number) => void;
  small?: boolean;
  uid: string;
  showWind?: boolean;
};

// Small per-tile variation that never changes for a given tile.
const jit = (i: number, k: number) => {
  const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

const Grass = ({ i }: { i: number }) => {
  const [x, y] = xy(i);
  return (
    <g>
      <rect x={x * S} y={y * S} width={S} height={S} fill={jit(i, 1) > 0.5 ? '#c9dc95' : '#c3d78d'} />
      <path
        d={`M${x * S + 2 + jit(i, 2) * 5},${y * S + 7} l1,-2 l1,2 M${x * S + 5 + jit(i, 3) * 3},${y * S + 4} l0.8,-1.6 l0.8,1.6`}
        stroke="#9fbd68"
        strokeWidth="0.5"
        fill="none"
      />
    </g>
  );
};

const Tree = ({ i }: { i: number }) => {
  const [x, y] = xy(i);
  const cx = x * S + 5 + (jit(i, 4) - 0.5) * 1.5;
  const cy = y * S + 5 + (jit(i, 5) - 0.5) * 1.5;
  const r = 3.6 + jit(i, 6) * 0.8;
  return (
    <g>
      <ellipse cx={cx + 0.8} cy={cy + 1.4} rx={r} ry={r * 0.8} fill="#5b7a3a" opacity="0.35" />
      <circle cx={cx} cy={cy} r={r} fill={jit(i, 7) > 0.5 ? '#3f7d3b' : '#4a8a42'} />
      <circle cx={cx - 1.1} cy={cy - 1.2} r={r * 0.45} fill="#6aa857" />
    </g>
  );
};

const Stump = ({ i }: { i: number }) => {
  const [x, y] = xy(i);
  return (
    <g>
      <rect x={x * S + 0.4} y={y * S + 0.4} width={S - 0.8} height={S - 0.8} rx="1.6" fill="#b98a55" />
      <path d={`M${x * S + 1.5},${y * S + 3} h7 M${x * S + 1.5},${y * S + 6.8} h7`} stroke="#9c6f40" strokeWidth="0.5" />
      <circle cx={x * S + 5} cy={y * S + 5} r="2.1" fill="#e2bd83" stroke="#8a5d33" strokeWidth="0.5" />
      <circle cx={x * S + 5} cy={y * S + 5} r="1" fill="none" stroke="#b58c58" strokeWidth="0.3" />
    </g>
  );
};

const House = ({ i, burnt }: { i: number; burnt: boolean }) => {
  const [x, y] = xy(i);
  const X = x * S;
  const Y = y * S;
  if (burnt) {
    return (
      <g>
        <rect x={X + 2} y={Y + 4} width="6" height="4.5" fill="#2b2522" />
        <path d={`M${X + 2},${Y + 4} l1.5,-1.5 l1.2,1 l1.6,-1.8 l1.7,2.3`} stroke="#1b1716" strokeWidth="0.8" fill="none" />
      </g>
    );
  }
  return (
    <g>
      <ellipse cx={X + 5.6} cy={Y + 8.8} rx="4" ry="0.9" fill="#000" opacity="0.15" />
      <rect x={X + 2} y={Y + 4.4} width="6" height="4.4" fill="#f3e6cf" stroke="#6b4a33" strokeWidth="0.4" />
      <path d={`M${X + 1.2},${Y + 4.8} L${X + 5},${Y + 1.4} L${X + 8.8},${Y + 4.8} Z`} fill="#c8492f" stroke="#7a2a1b" strokeWidth="0.4" />
      <rect x={X + 4.3} y={Y + 6.2} width="1.6" height="2.6" fill="#7a4a2b" />
      <rect x={X + 2.7} y={Y + 5.3} width="1.2" height="1.1" fill="#ffd979" />
    </g>
  );
};

const Water = ({ i }: { i: number }) => {
  const [x, y] = xy(i);
  return (
    <g>
      <rect x={x * S} y={y * S} width={S} height={S} fill="#5aa6cf" />
      <path
        className="wave"
        d={`M${x * S + 1},${y * S + 4} q1.5,-1 3,0 t3,0 M${x * S + 3},${y * S + 7.5} q1.5,-1 3,0`}
        stroke="#a9d8ef"
        strokeWidth="0.6"
        fill="none"
      />
    </g>
  );
};

const Rock = ({ i }: { i: number }) => {
  const [x, y] = xy(i);
  return (
    <g>
      <path
        d={`M${x * S + 1.6},${y * S + 8} L${x * S + 2.6},${y * S + 3.8} L${x * S + 5.4},${y * S + 2} L${x * S + 8.2},${y * S + 4.2} L${x * S + 8.6},${y * S + 8} Z`}
        fill="#9a958c"
        stroke="#6d6962"
        strokeWidth="0.5"
      />
      <path d={`M${x * S + 3},${y * S + 4.4} L${x * S + 5.4},${y * S + 3}`} stroke="#c2beb5" strokeWidth="0.6" />
    </g>
  );
};

const Ash = ({ i }: { i: number }) => {
  const [x, y] = xy(i);
  return (
    <g>
      <rect x={x * S} y={y * S} width={S} height={S} fill="#4a4440" />
      <circle cx={x * S + 3 + jit(i, 8) * 4} cy={y * S + 3 + jit(i, 9) * 4} r="1.4" fill="#2e2a27" />
      <circle cx={x * S + 6} cy={y * S + 6.5} r="0.5" fill="#ff8a3d" className="ember-glow" />
    </g>
  );
};

const Flame = ({ i }: { i: number }) => {
  const [x, y] = xy(i);
  const X = x * S + 5;
  const Y = y * S + 6;
  return (
    <g className="flame" style={{ transformOrigin: `${X}px ${Y + 3}px`, animationDelay: `${jit(i, 10) * -0.6}s` }}>
      <circle cx={X} cy={Y - 1} r="6" fill="#ff7a1a" opacity="0.25" />
      <path d={`M${X - 3.4},${Y + 2.6} Q${X - 4},${Y - 2} ${X},${Y - 6} Q${X + 4},${Y - 2} ${X + 3.4},${Y + 2.6} Z`} fill="#ff5a1f" />
      <path d={`M${X - 2},${Y + 2.6} Q${X - 2.2},${Y - 0.6} ${X},${Y - 3.4} Q${X + 2.2},${Y - 0.6} ${X + 2},${Y + 2.6} Z`} fill="#ffb02e" />
      <path d={`M${X - 0.9},${Y + 2.6} Q${X - 1},${Y + 0.6} ${X},${Y - 1} Q${X + 1},${Y + 0.6} ${X + 0.9},${Y + 2.6} Z`} fill="#fff1a8" />
    </g>
  );
};

export const WindBadge = ({ valley }: { valley: Valley }) => {
  const rot = { E: 0, S: 90, W: 180, N: 270 }[valley.wind];
  const name = { E: 'east', S: 'south', W: 'west', N: 'north' }[valley.wind];
  return (
    <span className="wind" title={`Wind blows ${name}`}>
      <svg viewBox="0 0 20 20" width="18" height="18" style={{ transform: `rotate(${rot}deg)` }}>
        <path d="M2 10 H15 M11 5 L16 10 L11 15" stroke="currentColor" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      Wind {name}
    </span>
  );
};

export const ValleyMap = memo(function ValleyMap({ valley, cuts, fx, embers, heat, onTile, small, uid, showWind = true }: Props) {
  const [wx, wy] = DIRS[valley.wind];
  const maxHeat = heat ? Math.max(1, ...heat.values()) : 1;
  const layers: ReactNode[] = [];
  const top: ReactNode[] = [];
  for (let i = 0; i < N * N; i++) {
    const t = valley.tiles[i];
    const state = fx?.(i);
    layers.push(<Grass key={`g${i}`} i={i} />);
    if (t === WATER) layers.push(<Water key={`w${i}`} i={i} />);
    else if (t === ROCK) layers.push(<Rock key={`r${i}`} i={i} />);
    else if (cuts.has(i)) layers.push(<Stump key={`s${i}`} i={i} />);
    else if (state === 'ash') {
      layers.push(<Ash key={`a${i}`} i={i} />);
      if (t === HOUSE) layers.push(<House key={`h${i}`} i={i} burnt />);
    } else if (t === TREE) layers.push(<Tree key={`t${i}`} i={i} />);
    else if (t === HOUSE) layers.push(<House key={`h${i}`} i={i} burnt={false} />);
    if (state === 'fire') top.push(<Flame key={`f${i}`} i={i} />);
  }
  const sparks = fx ? [] : valley.sparks;
  return (
    <svg
      viewBox={`0 0 ${N * S} ${N * S}`}
      className={`valley ${small ? 'valley--small' : ''} ${onTile ? 'valley--live' : ''}`}
      role={onTile ? 'grid' : 'img'}
      aria-label="The valley map"
    >
      <defs>
        <clipPath id={`clip-${uid}`}>
          <rect width={N * S} height={N * S} rx={small ? 4 : 3} />
        </clipPath>
        <radialGradient id={`heat-${uid}`}>
          <stop offset="0%" stopColor="#7a2cff" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#7a2cff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g clipPath={`url(#clip-${uid})`}>
        {layers}
        {sparks.map((s) => (
          <Flame key={`sp${s}`} i={s} />
        ))}
        {top}
        {embers?.map((e) => {
          const [x, y] = xy(e);
          return (
            <circle key={`em${e}`} cx={x * S + 5} cy={y * S + 5} r="1.2" fill="#ffd36e">
              <animate attributeName="cx" from={x * S + 5 - wx * 2 * S} to={x * S + 5} dur="0.35s" fill="freeze" />
              <animate attributeName="cy" from={y * S + 5 - wy * 2 * S - 4} to={y * S + 5} dur="0.35s" fill="freeze" />
              <animate attributeName="opacity" from="1" to="0" begin="0.35s" dur="0.4s" fill="freeze" />
            </circle>
          );
        })}
        {heat
          ? [...heat.entries()].map(([c, n]) => {
              const [x, y] = xy(c);
              return <circle key={`hm${c}`} cx={x * S + 5} cy={y * S + 5} r={4 + (n / maxHeat) * 6} fill={`url(#heat-${uid})`} />;
            })
          : null}
        {showWind && !small ? (
          <g className="gusts" opacity="0.55">
            {[0, 1, 2].map((k) => (
              <path
                key={k}
                className={`gust gust--${valley.wind}`}
                style={{ animationDelay: `${k * 1.1}s` }}
                d={
                  wx !== 0
                    ? `M${wx > 0 ? -20 : N * S + 20},${25 + k * 35} q8,-3 16,0 t16,0`
                    : `M${25 + k * 35},${wy > 0 ? -20 : N * S + 20} q-3,8 0,16 t0,16`
                }
                stroke="#ffffff"
                strokeWidth="0.9"
                fill="none"
                strokeLinecap="round"
              />
            ))}
          </g>
        ) : null}
      </g>
      {onTile
        ? Array.from({ length: N * N }, (_, i) => {
            const [x, y] = xy(i);
            return (
              <rect
                key={`hit${i}`}
                x={x * S}
                y={y * S}
                width={S}
                height={S}
                fill="transparent"
                className="hit"
                onPointerDown={() => onTile(i)}
              />
            );
          })
        : null}
    </svg>
  );
});
