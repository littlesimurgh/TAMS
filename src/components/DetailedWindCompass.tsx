import React, { useEffect, useMemo, useRef, useState } from 'react';

interface DetailedWindCompassProps {
  windDir: number | null;
  windKt: number | null;
}

const COMPASS_16 = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW',
] as const;

export const COMPASS_16_ID: Record<(typeof COMPASS_16)[number], string> = {
  N: 'Utara',
  NNE: 'Utara Timur Laut',
  NE: 'Timur Laut',
  ENE: 'Timur Timur Laut',
  E: 'Timur',
  ESE: 'Timur Tenggara',
  SE: 'Tenggara',
  SSE: 'Selatan Tenggara',
  S: 'Selatan',
  SSW: 'Selatan Barat Daya',
  SW: 'Barat Daya',
  WSW: 'Barat Barat Daya',
  W: 'Barat',
  WNW: 'Barat Barat Laut',
  NW: 'Barat Laut',
  NNW: 'Utara Barat Laut',
};

export function normalizeHeading(deg: number): number {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

export function getCompass16Code(deg: number | null): (typeof COMPASS_16)[number] | null {
  if (deg === null || Number.isNaN(deg)) return null;
  const idx = Math.floor((normalizeHeading(deg) + 11.25) / 22.5) % 16;
  return COMPASS_16[idx];
}

function polarToXY(cx: number, cy: number, r: number, degFromNorth: number) {
  const rad = ((degFromNorth - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeSectorArc(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  startDeg: number,
  endDeg: number,
): string {
  const p1 = polarToXY(cx, cy, outerR, startDeg);
  const p2 = polarToXY(cx, cy, outerR, endDeg);
  const p3 = polarToXY(cx, cy, innerR, endDeg);
  const p4 = polarToXY(cx, cy, innerR, startDeg);
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 0 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 0 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export const DetailedWindCompass: React.FC<DetailedWindCompassProps> = ({
  windDir,
  windKt,
}) => {
  const targetDeg = windDir !== null && !Number.isNaN(windDir) ? normalizeHeading(windDir) : null;
  const speedKt = windKt !== null && !Number.isNaN(windKt) ? Math.max(0, windKt) : 0;
  const hasDirection = targetDeg !== null;
  const isCalm = speedKt < 1;

  // Shortest-path cumulative rotation so 350° -> 10° turns +20° instead of -340°
  const prevAngleRef = useRef<number>(targetDeg ?? 0);
  const [displayAngle, setDisplayAngle] = useState<number>(targetDeg ?? 0);

  useEffect(() => {
    if (targetDeg === null) return;
    const prev = prevAngleRef.current;
    const currentMod = normalizeHeading(prev);
    let delta = targetDeg - currentMod;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    const next = prev + delta;
    prevAngleRef.current = next;
    setDisplayAngle(next);
  }, [targetDeg]);

  const compassCode = useMemo(() => getCompass16Code(targetDeg), [targetDeg]);

  const cx = 130;
  const cy = 130;

  // Precompute 72 tick marks (every 5°)
  const ticks = useMemo(() => {
    return Array.from({ length: 72 }, (_, i) => {
      const deg = i * 5;
      const isMajor = deg % 30 === 0;
      const isMedium = !isMajor && deg % 10 === 0;
      const outer = 104;
      const inner = isMajor ? 94 : isMedium ? 98 : 101;
      return {
        deg,
        isMajor,
        isMedium,
        p1: polarToXY(cx, cy, inner, deg),
        p2: polarToXY(cx, cy, outer, deg),
      };
    });
  }, []);

  // Precompute numeric degree labels every 30°
  const degreeLabels = useMemo(() => {
    return Array.from({ length: 12 }, (_, i) => {
      const deg = i * 30;
      const p = polarToXY(cx, cy, 117, deg);
      return {
        deg,
        text: String(deg).padStart(3, '0'),
        x: p.x,
        y: p.y,
      };
    });
  }, []);

  // Precompute all 16 compass directions
  const directionLabels = useMemo(() => {
    return COMPASS_16.map((code, idx) => {
      const deg = idx * 22.5;
      const isCardinal = idx % 4 === 0;
      const isIntercardinal = !isCardinal && idx % 2 === 0;
      const radius = isCardinal ? 79 : isIntercardinal ? 79 : 81;
      const p = polarToXY(cx, cy, radius, deg);
      return {
        code,
        deg,
        isCardinal,
        isIntercardinal,
        x: p.x,
        y: p.y,
      };
    });
  }, []);

  const streamDuration = useMemo(() => {
    if (isCalm) return '4s';
    const sec = Math.max(0.95, 3.6 - speedKt * 0.14);
    return `${sec.toFixed(2)}s`;
  }, [isCalm, speedKt]);

  const flutterClass =
    isCalm || !hasDirection
      ? ''
      : speedKt >= 11
        ? 'wind-vane-flutter-strong'
        : 'wind-vane-flutter-light';

  const sectorPath = useMemo(() => describeSectorArc(cx, cy, 34, 94, -14, 14), []);

  return (
    <div className="relative w-56 h-56 sm:w-64 sm:h-64 shrink-0 select-none flex items-center justify-center">
      <svg
        viewBox="0 0 260 260"
        className="w-full h-full overflow-visible"
        role="img"
        aria-label={
          hasDirection
            ? `Kompas angin 16 arah menunjuk ${Math.round(targetDeg)} derajat (${compassCode})`
            : 'Kompas angin 16 arah menunggu data'
        }
      >
        <defs>
          <radialGradient id="compassDialLight" cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="75%" stopColor="#f8fafc" />
            <stop offset="100%" stopColor="#e2e8f0" />
          </radialGradient>
          <radialGradient id="compassDialDark" cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor="#0f172a" />
            <stop offset="75%" stopColor="#091020" />
            <stop offset="100%" stopColor="#020617" />
          </radialGradient>
          <linearGradient id="windSectorGlow" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.02" />
          </linearGradient>
          <linearGradient id="windNeedleGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0284c7" />
            <stop offset="55%" stopColor="#0ea5e9" />
            <stop offset="100%" stopColor="#38bdf8" />
          </linearGradient>
        </defs>

        {/* Outer Bezel Ring */}
        <circle
          cx={cx}
          cy={cy}
          r="127"
          className="fill-slate-100 dark:fill-slate-900 stroke-slate-300 dark:stroke-slate-700"
          strokeWidth="1.5"
        />

        {/* Dial Surface (Light / Dark) */}
        <circle
          cx={cx}
          cy={cy}
          r="105"
          className="dark:hidden stroke-slate-200"
          fill="url(#compassDialLight)"
          strokeWidth="1"
        />
        <circle
          cx={cx}
          cy={cy}
          r="105"
          className="hidden dark:block stroke-slate-800"
          fill="url(#compassDialDark)"
          strokeWidth="1"
        />

        {/* Inner Decorative Reference Rings */}
        <circle
          cx={cx}
          cy={cy}
          r="66"
          fill="none"
          className="stroke-slate-200/90 dark:stroke-slate-800/90"
          strokeWidth="0.9"
          strokeDasharray="3 3"
        />
        <circle
          cx={cx}
          cy={cy}
          r="42"
          fill="none"
          className="stroke-slate-200/80 dark:stroke-slate-800/80"
          strokeWidth="0.8"
        />

        {/* 16-Point Subtle Radial Crosshairs */}
        {directionLabels.map((d) => {
          const pInner = polarToXY(cx, cy, 34, d.deg);
          const pOuter = polarToXY(cx, cy, 66, d.deg);
          return (
            <line
              key={`ray-${d.code}`}
              x1={pInner.x}
              y1={pInner.y}
              x2={pOuter.x}
              y2={pOuter.y}
              className={
                d.isCardinal
                  ? 'stroke-slate-300 dark:stroke-slate-700'
                  : 'stroke-slate-200/60 dark:stroke-slate-800/70'
              }
              strokeWidth={d.isCardinal ? '1' : '0.6'}
            />
          );
        })}

        {/* 72 Degree Ticks (every 5°) */}
        {ticks.map((t) => (
          <line
            key={`tick-${t.deg}`}
            x1={t.p1.x}
            y1={t.p1.y}
            x2={t.p2.x}
            y2={t.p2.y}
            className={
              t.deg === 0
                ? 'stroke-rose-500 dark:stroke-rose-400'
                : t.isMajor
                  ? 'stroke-slate-600 dark:stroke-slate-300'
                  : t.isMedium
                    ? 'stroke-slate-400 dark:stroke-slate-500'
                    : 'stroke-slate-300 dark:stroke-slate-700'
            }
            strokeWidth={t.isMajor ? '1.8' : t.isMedium ? '1.1' : '0.7'}
            strokeLinecap="round"
          />
        ))}

        {/* Numeric Degree Markings (000 - 330 every 30°) */}
        {degreeLabels.map((dl) => (
          <text
            key={`deg-${dl.deg}`}
            x={dl.x}
            y={dl.y + 3}
            textAnchor="middle"
            className={
              dl.deg === 0
                ? 'fill-rose-600 dark:fill-rose-400 font-bold'
                : 'fill-slate-500 dark:fill-slate-400 font-medium'
            }
            fontSize="8.5"
            fontFamily="JetBrains Mono, monospace"
          >
            {dl.text}
          </text>
        ))}

        {/* All 16 Compass Point Labels */}
        {directionLabels.map((d) => {
          const isNorth = d.code === 'N';
          const isActiveDir = compassCode === d.code && !isCalm && hasDirection;
          return (
            <text
              key={`dir-${d.code}`}
              x={d.x}
              y={d.y + (d.isCardinal ? 3.5 : 2.8)}
              textAnchor="middle"
              className={
                isActiveDir
                  ? 'fill-sky-600 dark:fill-sky-400'
                  : isNorth
                    ? 'fill-rose-600 dark:fill-rose-400'
                    : d.isCardinal
                      ? 'fill-slate-800 dark:fill-slate-100'
                      : d.isIntercardinal
                        ? 'fill-slate-600 dark:fill-slate-300'
                        : 'fill-slate-400 dark:fill-slate-500'
              }
              fontSize={d.isCardinal ? '10.5' : d.isIntercardinal ? '7.8' : '6.4'}
              fontWeight={d.isCardinal || isActiveDir ? '800' : d.isIntercardinal ? '700' : '600'}
              fontFamily="JetBrains Mono, monospace"
            >
              {d.code}
            </text>
          );
        })}

        {/* Rotating Wind Origin Sector, Airflow Streaks & Detailed Vane Needle */}
        {hasDirection && (
          <g
            style={{
              transform: `rotate(${displayAngle.toFixed(2)}deg)`,
              transformOrigin: `${cx}px ${cy}px`,
              transition: 'transform 1.1s cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <g className={flutterClass}>
              {/* Highlighted origin cone (±14°) */}
              <path
                d={sectorPath}
                fill="url(#windSectorGlow)"
                opacity={isCalm ? 0.35 : 0.9}
              />

              {/* Animated Wind Flow Streaks (moving from origin toward downwind) */}
              {!isCalm && (
                <g
                  style={{ '--wind-stream-duration': streamDuration } as React.CSSProperties}
                >
                  <line
                    x1={cx - 12}
                    y1={42}
                    x2={cx - 12}
                    y2={98}
                    className="wind-stream-line stroke-sky-500/70 dark:stroke-sky-400/70"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />
                  <line
                    x1={cx + 12}
                    y1={46}
                    x2={cx + 12}
                    y2={102}
                    className="wind-stream-line stroke-cyan-500/60 dark:stroke-cyan-400/60"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                    style={{ animationDelay: '-1.1s' }}
                  />
                </g>
              )}

              {/* Outer Bezel Origin Marker Dot */}
              <circle
                cx={cx}
                cy={25}
                r="4.2"
                className="fill-sky-500 dark:fill-sky-400 stroke-white dark:stroke-slate-900"
                strokeWidth="1.6"
              />

              {/* Main Pointer Shaft & Origin Arrowhead (Points toward WHERE wind comes FROM) */}
              <line
                x1={cx}
                y1={36}
                x2={cx}
                y2={198}
                className="stroke-sky-600/85 dark:stroke-sky-400/90"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              {/* Tapered Arrowhead at origin side */}
              <polygon
                points={`${cx},28 ${cx - 8},54 ${cx},48 ${cx + 8},54`}
                fill="url(#windNeedleGrad)"
              />
              {/* Tail Stabilizer Fins on downwind side */}
              <polygon
                points={`${cx},186 ${cx - 7},206 ${cx},199 ${cx + 7},206`}
                className="fill-slate-400/90 dark:fill-slate-500/90"
              />
              {/* Downwind secondary chevron ring marker */}
              <circle
                cx={cx}
                cy={212}
                r="2.4"
                className="fill-slate-400 dark:fill-slate-500"
              />
            </g>
          </g>
        )}

        {/* Fixed Center Hub Readout (stays upright regardless of wind angle) */}
        <circle
          cx={cx}
          cy={cy}
          r="29"
          className="fill-white dark:fill-slate-900 stroke-slate-300 dark:stroke-slate-700"
          strokeWidth="1.8"
        />
        <circle
          cx={cx}
          cy={cy}
          r="25"
          fill="none"
          className={
            isCalm
              ? 'stroke-slate-200 dark:stroke-slate-800'
              : 'stroke-sky-500/35 dark:stroke-sky-400/35'
          }
          strokeWidth="1.2"
        />
        <text
          x={cx}
          y={cy - 1}
          textAnchor="middle"
          className="fill-slate-900 dark:fill-white font-bold"
          fontSize="14"
          fontFamily="JetBrains Mono, monospace"
        >
          {hasDirection ? `${String(Math.round(targetDeg)).padStart(3, '0')}°` : '---°'}
        </text>
        <text
          x={cx}
          y={cy + 12}
          textAnchor="middle"
          className={
            isCalm
              ? 'fill-slate-400 dark:fill-slate-500'
              : 'fill-sky-600 dark:fill-sky-400'
          }
          fontSize="9"
          fontWeight="700"
          fontFamily="JetBrains Mono, monospace"
        >
          {isCalm ? 'CALM' : compassCode || '--'}
        </text>
      </svg>
    </div>
  );
};
