import { useRef, type PointerEvent } from 'react';
import { GRID, binCenter, type HeatBin, type Tap } from '../shared/game';
import { INK, type Scene } from './scenes';

const heatColor = (t: number): string => {
  // amber -> coral -> magenta as the crowd gets denser
  const stops = [
    [255, 196, 61],
    [255, 90, 54],
    [214, 36, 140],
  ];
  const seg = t < 0.5 ? 0 : 1;
  const lt = t < 0.5 ? t * 2 : (t - 0.5) * 2;
  const a = stops[seg] ?? [0, 0, 0];
  const b = stops[seg + 1] ?? [0, 0, 0];
  const mix = (i: number) => Math.round((a[i] ?? 0) + ((b[i] ?? 0) - (a[i] ?? 0)) * lt);
  return `rgb(${mix(0)},${mix(1)},${mix(2)})`;
};

type Props = {
  scene: Scene;
  tap: Tap | null;
  heat: HeatBin[] | null;
  onTap?: (t: Tap) => void;
  small?: boolean;
  uid: string;
};

export const Board = ({ scene, tap, heat, onTap, small, uid }: Props) => {
  const ref = useRef<SVGSVGElement>(null);
  const max = heat?.reduce((m, [, , c]) => Math.max(m, c), 0) ?? 0;
  const peak = heat?.find(([, , c]) => c === max);

  const handle = (e: PointerEvent<SVGSVGElement>) => {
    if (!onTap || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 100;
    const y = ((e.clientY - r.top) / r.height) * 100;
    onTap({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
  };

  const cell = 100 / GRID;
  return (
    <svg
      ref={ref}
      viewBox="0 0 100 100"
      className={`board ${onTap ? 'board--live' : ''} ${small ? 'board--small' : ''}`}
      onPointerDown={handle}
      role={onTap ? 'button' : 'img'}
      aria-label={onTap ? `${scene.prompt} Tap anywhere on the picture.` : scene.prompt}
    >
      <defs>
        <filter id={`blur-${uid}`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation={small ? 2.2 : 1.8} />
        </filter>
        <clipPath id={`clip-${uid}`}>
          <rect width="100" height="100" rx="4" />
        </clipPath>
      </defs>
      <g clipPath={`url(#clip-${uid})`}>
        {scene.art}
        {heat && heat.length > 0 ? (
          <g
            className="heat"
            filter={`url(#blur-${uid})`}
            style={{ mixBlendMode: scene.dark ? 'screen' : 'multiply' }}
          >
            {heat.map(([bx, by, c], i) => {
              const t = max > 0 ? c / max : 0;
              return (
                <circle
                  className="drop"
                  style={{ animationDelay: `${Math.min(i * 22, 650)}ms` }}
                  key={`${bx},${by}`}
                  cx={binCenter(bx)}
                  cy={binCenter(by)}
                  r={cell * (1.1 + t * 1.4)}
                  fill={heatColor(t)}
                  fillOpacity={0.45 + t * 0.5}
                />
              );
            })}
          </g>
        ) : null}
      </g>
      {heat && peak && max > 1 && !small ? (
        <g className="peak">
          <circle cx={binCenter(peak[0])} cy={binCenter(peak[1])} r="4.2" fill="none" stroke="#fff" strokeWidth="0.7" strokeDasharray="1.4 1" />
        </g>
      ) : null}
      {tap ? (
        <g className="pin" style={{ transformOrigin: `${tap.x}px ${tap.y}px` }}>
          <circle cx={tap.x} cy={tap.y} r={small ? 5 : 3.4} fill="none" stroke="#fff" strokeWidth={small ? 2.4 : 1.6} />
          <circle cx={tap.x} cy={tap.y} r={small ? 5 : 3.4} fill="none" stroke={INK} strokeWidth={small ? 1.2 : 0.8} />
          <circle cx={tap.x} cy={tap.y} r={small ? 1.6 : 0.9} fill={INK} />
        </g>
      ) : null}
    </svg>
  );
};
