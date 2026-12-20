import React, { useMemo, useState } from 'react';
import { Compass } from 'lucide-react';
import type { AwsHistoryPoint } from '../types/qam';

interface AwsWindRoseProps {
  awsHistory: AwsHistoryPoint[];
  isDark: boolean;
}

interface SpeedBin {
  id: string;
  label: string;
  min: number; // inclusive
  max: number; // exclusive
  lightColor: string;
  darkColor: string;
}

const SPEED_BINS: SpeedBin[] = [
  {
    id: 'b1',
    label: '1–5 KT',
    min: 1,
    max: 6,
    lightColor: '#0ea5e9',
    darkColor: '#38bdf8',
  },
  {
    id: 'b2',
    label: '6–10 KT',
    min: 6,
    max: 11,
    lightColor: '#10b981',
    darkColor: '#34d399',
  },
  {
    id: 'b3',
    label: '11–15 KT',
    min: 11,
    max: 16,
    lightColor: '#f59e0b',
    darkColor: '#fbbf24',
  },
  {
    id: 'b4',
    label: '16–20 KT',
    min: 16,
    max: 21,
    lightColor: '#f97316',
    darkColor: '#fb923c',
  },
  {
    id: 'b5',
    label: '> 20 KT',
    min: 21,
    max: Number.POSITIVE_INFINITY,
    lightColor: '#e11d48',
    darkColor: '#fb7185',
  },
];

const LABELS_8 = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const LABELS_16 = [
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
];

const SECTOR_NAMES_ID: Record<string, string> = {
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

interface SectorStats {
  index: number;
  label: string;
  centerDeg: number;
  totalCount: number;
  totalPct: number;
  binCounts: number[];
  binPcts: number[];
  avgKt: number;
  maxKt: number;
}

function normalizeDeg(deg: number): number {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

function polarToCartesian(
  cx: number,
  cy: number,
  radius: number,
  angleDegFromNorth: number,
): { x: number; y: number } {
  const rad = ((angleDegFromNorth - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function describeAnnularWedge(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  startDeg: number,
  endDeg: number,
): string {
  const p1 = polarToCartesian(cx, cy, outerR, startDeg);
  const p2 = polarToCartesian(cx, cy, outerR, endDeg);
  const p3 = polarToCartesian(cx, cy, innerR, endDeg);
  const p4 = polarToCartesian(cx, cy, innerR, startDeg);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;

  if (innerR <= 0.01) {
    return [
      `M ${cx.toFixed(2)} ${cy.toFixed(2)}`,
      `L ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
      `A ${outerR.toFixed(2)} ${outerR.toFixed(2)} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
      'Z',
    ].join(' ');
  }

  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${outerR.toFixed(2)} ${outerR.toFixed(2)} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${innerR.toFixed(2)} ${innerR.toFixed(2)} 0 ${largeArc} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function getBinIndex(speedKt: number): number {
  for (let i = 0; i < SPEED_BINS.length; i++) {
    if (speedKt >= SPEED_BINS[i].min && speedKt < SPEED_BINS[i].max) {
      return i;
    }
  }
  return SPEED_BINS.length - 1;
}

export const AwsWindRose: React.FC<AwsWindRoseProps> = ({ awsHistory, isDark }) => {
  const [sectorMode, setSectorMode] = useState<8 | 16>(8);
  const [hoveredSector, setHoveredSector] = useState<number | null>(null);

  const roseData = useMemo(() => {
    const cutoff24h = Date.now() - 24 * 60 * 60 * 1000;
    const recent = (awsHistory || []).filter((pt) => pt.ts >= cutoff24h);

    const validObs = recent.filter(
      (pt) =>
        pt.windKt !== null &&
        pt.windKt !== undefined &&
        !Number.isNaN(pt.windKt),
    );

    const calmObs = validObs.filter((pt) => (pt.windKt as number) < 1);
    const directionalObs = validObs.filter(
      (pt) =>
        (pt.windKt as number) >= 1 &&
        pt.windDir !== null &&
        pt.windDir !== undefined &&
        !Number.isNaN(pt.windDir),
    );

    const totalSamples = calmObs.length + directionalObs.length;
    const labels = sectorMode === 16 ? LABELS_16 : LABELS_8;
    const stepDeg = 360 / sectorMode;

    const buckets: {
      count: number;
      binCounts: number[];
      speedSum: number;
      maxKt: number;
    }[] = labels.map(() => ({
      count: 0,
      binCounts: SPEED_BINS.map(() => 0),
      speedSum: 0,
      maxKt: 0,
    }));

    let maxObsKt = 0;
    let maxObsDir: number | null = null;
    let speedSumAll = 0;

    calmObs.forEach((pt) => {
      const spd = pt.windKt as number;
      speedSumAll += spd;
      if (spd > maxObsKt) {
        maxObsKt = spd;
        maxObsDir = pt.windDir ?? null;
      }
    });

    directionalObs.forEach((pt) => {
      const spd = pt.windKt as number;
      const deg = normalizeDeg(pt.windDir as number);
      const idx = Math.floor((deg + stepDeg / 2) / stepDeg) % sectorMode;
      const binIdx = getBinIndex(spd);

      buckets[idx].count += 1;
      buckets[idx].binCounts[binIdx] += 1;
      buckets[idx].speedSum += spd;
      if (spd > buckets[idx].maxKt) buckets[idx].maxKt = spd;

      speedSumAll += spd;
      if (spd > maxObsKt) {
        maxObsKt = spd;
        maxObsDir = deg;
      }
    });

    const sectors: SectorStats[] = labels.map((label, index) => {
      const b = buckets[index];
      const totalPct = totalSamples > 0 ? (b.count / totalSamples) * 100 : 0;
      const binPcts = b.binCounts.map((c) =>
        totalSamples > 0 ? (c / totalSamples) * 100 : 0,
      );
      return {
        index,
        label,
        centerDeg: Math.round(index * stepDeg),
        totalCount: b.count,
        totalPct,
        binCounts: b.binCounts,
        binPcts,
        avgKt: b.count > 0 ? b.speedSum / b.count : 0,
        maxKt: b.maxKt,
      };
    });

    const maxSectorPctRaw = sectors.reduce(
      (m, s) => (s.totalPct > m ? s.totalPct : m),
      0,
    );
    const scaleMaxPct =
      maxSectorPctRaw <= 0 ? 25 : Math.max(10, Math.ceil(maxSectorPctRaw / 5) * 5);

    const dominant = sectors.reduce<SectorStats | null>(
      (best, s) => {
        if (s.totalCount === 0) return best;
        if (!best || s.totalCount > best.totalCount) return s;
        return best;
      },
      null,
    );

    const calmPct = totalSamples > 0 ? (calmObs.length / totalSamples) * 100 : 0;
    const avgKtAll = totalSamples > 0 ? speedSumAll / totalSamples : null;

    return {
      totalSamples,
      calmCount: calmObs.length,
      calmPct,
      directionalCount: directionalObs.length,
      sectors,
      stepDeg,
      scaleMaxPct,
      dominant,
      avgKtAll,
      maxObsKt: totalSamples > 0 ? maxObsKt : null,
      maxObsDir,
    };
  }, [awsHistory, sectorMode]);

  const activeSector =
    hoveredSector !== null ? roseData.sectors[hoveredSector] ?? null : roseData.dominant;

  const size = 340;
  const cx = size / 2;
  const cy = size / 2;
  const innerCalmR = 26;
  const outerMaxR = 128;
  const labelR = 148;
  const ringStroke = isDark ? '#1e293b' : '#cbd5e1';
  const spokeStroke = isDark ? '#1e293b' : '#e2e8f0';
  const labelFill = isDark ? '#94a3b8' : '#475569';
  const ringLabelFill = isDark ? '#64748b' : '#64748b';
  const calmBgFill = isDark ? '#0f172a' : '#f8fafc';
  const wedgeStroke = isDark ? '#020617' : '#ffffff';

  const ringSteps = [0.25, 0.5, 0.75, 1];
  const wedgePadding = sectorMode === 16 ? 1.4 : 3.2;

  return (
    <div className="flex flex-col h-full min-w-0">
      {/* Header & Sector Toggle */}
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="flex flex-col gap-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <Compass className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
              Wind Rose 24 Jam
            </h4>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {roseData.totalSamples} sampel
            </span>
          </div>
          <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
            Distribusi arah datang &amp; kecepatan (KT).
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Jumlah sektor Wind Rose"
          className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0"
        >
          {([8, 16] as const).map((count) => {
            const active = sectorMode === count;
            return (
              <button
                key={count}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setSectorMode(count);
                  setHoveredSector(null);
                }}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {count}
              </button>
            );
          })}
        </div>
      </div>

      {/* Compact 4-Metric KPI Strip */}
      {roseData.totalSamples > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 2xl:grid-cols-4 gap-2 mb-3">
          <div className="px-2.5 py-2 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 min-w-0">
            <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
              Dominan
            </div>
            <div className="mt-0.5 font-mono tabular-nums text-xs sm:text-sm font-bold text-sky-600 dark:text-sky-400 truncate">
              {roseData.dominant
                ? `${roseData.dominant.label} (${roseData.dominant.totalPct.toFixed(0)}%)`
                : 'Calm'}
            </div>
          </div>

          <div className="px-2.5 py-2 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 min-w-0">
            <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
              Calm (&lt;1 KT)
            </div>
            <div className="mt-0.5 font-mono tabular-nums text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
              {roseData.calmPct.toFixed(1)}%
            </div>
          </div>

          <div className="px-2.5 py-2 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 min-w-0">
            <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
              Rata-Rata
            </div>
            <div className="mt-0.5 font-mono tabular-nums text-xs sm:text-sm font-bold text-emerald-600 dark:text-emerald-400 truncate">
              {roseData.avgKtAll !== null ? roseData.avgKtAll.toFixed(1) : '--.-'}{' '}
              <span className="text-[10px] font-medium text-slate-400">KT</span>
            </div>
          </div>

          <div className="px-2.5 py-2 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 min-w-0">
            <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
              Maksimum
            </div>
            <div className="mt-0.5 font-mono tabular-nums text-xs sm:text-sm font-bold text-amber-600 dark:text-amber-400 truncate">
              {roseData.maxObsKt !== null ? roseData.maxObsKt.toFixed(1) : '--.-'}{' '}
              <span className="text-[10px] font-medium text-slate-400">KT</span>
            </div>
          </div>
        </div>
      )}

      {roseData.totalSamples === 0 ? (
        <div className="flex-1 min-h-[250px] rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 flex flex-col items-center justify-center text-center px-5">
          <Compass className="w-7 h-7 text-slate-300 dark:text-slate-600 mb-2" />
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Belum ada data angin 24 jam terakhir
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
            Klik Refresh atau aktifkan Auto 15d untuk mengisi diagram Wind Rose.
          </p>
        </div>
      ) : (
        <div className="flex-1 flex flex-col justify-between gap-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40 p-3">
          {/* Polar Stacked Wind Rose SVG + Compact Active Sector Summary */}
          <div className="flex flex-col sm:flex-row lg:flex-col 2xl:flex-row items-center gap-3">
            <div className="shrink-0 flex items-center justify-center w-full sm:w-auto lg:w-full 2xl:w-auto">
              <svg
                viewBox={`0 0 ${size} ${size}`}
                className="w-full max-w-[205px] h-auto select-none"
                role="img"
                aria-label="Diagram Wind Rose 24 jam"
                onMouseLeave={() => setHoveredSector(null)}
              >
                {/* Radial spokes */}
                {roseData.sectors.map((s) => {
                  const pOuter = polarToCartesian(cx, cy, outerMaxR, s.centerDeg);
                  return (
                    <line
                      key={`spoke-${s.index}`}
                      x1={cx}
                      y1={cy}
                      x2={pOuter.x}
                      y2={pOuter.y}
                      stroke={spokeStroke}
                      strokeWidth="1"
                      strokeDasharray={s.index % (sectorMode === 16 ? 4 : 2) === 0 ? 'none' : '3 3'}
                    />
                  );
                })}

                {/* Concentric percentage rings */}
                {ringSteps.map((ratio) => {
                  const r = innerCalmR + ratio * (outerMaxR - innerCalmR);
                  const pctVal = Math.round(roseData.scaleMaxPct * ratio);
                  return (
                    <g key={`ring-${ratio}`}>
                      <circle
                        cx={cx}
                        cy={cy}
                        r={r}
                        fill="none"
                        stroke={ringStroke}
                        strokeWidth={ratio === 1 ? '1.2' : '0.85'}
                        strokeDasharray={ratio === 1 ? 'none' : '3 3'}
                      />
                      <text
                        x={cx + 3}
                        y={cy - r + 10}
                        fill={ringLabelFill}
                        fontSize="9"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {pctVal}%
                      </text>
                    </g>
                  );
                })}

                {/* Directional stacked petals */}
                {roseData.sectors.map((s) => {
                  if (s.totalCount === 0) return null;
                  const startDeg = s.centerDeg - roseData.stepDeg / 2 + wedgePadding;
                  const endDeg = s.centerDeg + roseData.stepDeg / 2 - wedgePadding;
                  const isHighlighted =
                    hoveredSector === null || hoveredSector === s.index;

                  let accPct = 0;
                  return (
                    <g
                      key={`sector-${s.index}`}
                      opacity={isHighlighted ? 1 : 0.3}
                      className="transition-opacity duration-150 cursor-pointer"
                      onMouseEnter={() => setHoveredSector(s.index)}
                      onClick={() =>
                        setHoveredSector((prev) =>
                          prev === s.index ? null : s.index,
                        )
                      }
                    >
                      {s.binPcts.map((pct, binIdx) => {
                        if (pct <= 0) return null;
                        const innerR =
                          innerCalmR +
                          (accPct / roseData.scaleMaxPct) *
                            (outerMaxR - innerCalmR);
                        accPct += pct;
                        const outerR =
                          innerCalmR +
                          (Math.min(accPct, roseData.scaleMaxPct) /
                            roseData.scaleMaxPct) *
                            (outerMaxR - innerCalmR);
                        const bin = SPEED_BINS[binIdx];
                        return (
                          <path
                            key={`${s.index}-${bin.id}`}
                            d={describeAnnularWedge(
                              cx,
                              cy,
                              innerR,
                              outerR,
                              startDeg,
                              endDeg,
                            )}
                            fill={isDark ? bin.darkColor : bin.lightColor}
                            stroke={wedgeStroke}
                            strokeWidth="1"
                          />
                        );
                      })}
                    </g>
                  );
                })}

                {/* Center Calm Circle */}
                <circle
                  cx={cx}
                  cy={cy}
                  r={innerCalmR}
                  fill={calmBgFill}
                  stroke={ringStroke}
                  strokeWidth="1.2"
                />
                <text
                  x={cx}
                  y={cy - 2}
                  textAnchor="middle"
                  fill={labelFill}
                  fontSize="8"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  CALM
                </text>
                <text
                  x={cx}
                  y={cy + 9}
                  textAnchor="middle"
                  fill={isDark ? '#e2e8f0' : '#0f172a'}
                  fontSize="9.5"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {roseData.calmPct.toFixed(0)}%
                </text>

                {/* Cardinal & Intercardinal Labels */}
                {roseData.sectors.map((s) => {
                  const isMajor =
                    s.label === 'N' ||
                    s.label === 'E' ||
                    s.label === 'S' ||
                    s.label === 'W';
                  const p = polarToCartesian(cx, cy, labelR, s.centerDeg);
                  const isActive = activeSector?.index === s.index && hoveredSector !== null;
                  return (
                    <text
                      key={`lbl-${s.index}`}
                      x={p.x}
                      y={p.y + 3.5}
                      textAnchor="middle"
                      fill={
                        isActive
                          ? isDark
                            ? '#38bdf8'
                            : '#0284c7'
                          : isMajor
                            ? isDark
                              ? '#f1f5f9'
                              : '#0f172a'
                            : labelFill
                      }
                      fontSize={isMajor ? '11.5' : sectorMode === 16 ? '8.5' : '9.5'}
                      fontWeight={isMajor || isActive ? '700' : '600'}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {s.label}
                    </text>
                  );
                })}
              </svg>
            </div>

            {/* Active / Hovered Sector Breakdown */}
            <div className="flex-1 w-full min-w-0 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5">
              <div className="flex items-start justify-between gap-2 pb-1.5 mb-1.5 border-b border-slate-100 dark:border-slate-800">
                <div className="min-w-0">
                  <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                    {hoveredSector !== null ? 'Sektor Dipilih' : 'Sektor Dominan'}
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {activeSector
                      ? `${activeSector.label} · ${SECTOR_NAMES_ID[activeSector.label]} (${activeSector.centerDeg}°)`
                      : 'Tenang (Calm)'}
                  </div>
                </div>
                {activeSector && (
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <div className="text-xs font-bold text-sky-600 dark:text-sky-400">
                      {activeSector.totalPct.toFixed(1)}%
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      {activeSector.totalCount} titik
                    </div>
                  </div>
                )}
              </div>

              {activeSector ? (
                <div className="space-y-1">
                  {SPEED_BINS.map((bin, idx) => {
                    const count = activeSector.binCounts[idx];
                    const barRatio =
                      activeSector.totalCount > 0
                        ? (count / activeSector.totalCount) * 100
                        : 0;
                    return (
                      <div key={bin.id} className="flex items-center gap-1.5 text-[10.5px]">
                        <span
                          className="w-2 h-2 rounded-xs shrink-0"
                          style={{
                            backgroundColor: isDark ? bin.darkColor : bin.lightColor,
                          }}
                        />
                        <span className="w-12 font-mono text-[10px] text-slate-600 dark:text-slate-300 shrink-0">
                          {bin.label.replace(' KT', '')}
                        </span>
                        <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${barRatio}%`,
                              backgroundColor: isDark ? bin.darkColor : bin.lightColor,
                            }}
                          />
                        </div>
                        <span className="w-7 text-right font-mono tabular-nums text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
                          {count}
                        </span>
                      </div>
                    );
                  })}
                  <div className="pt-1 flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    <span>Avg {activeSector.avgKt.toFixed(1)} KT</span>
                    <span>Maks {activeSector.maxKt.toFixed(1)} KT</span>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Seluruh data angin &lt; 1 KT (tenang).
                </p>
              )}
            </div>
          </div>

          {/* Compact Inline Legend & Coverage Note */}
          <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1 text-[10px] text-slate-600 dark:text-slate-300">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              {SPEED_BINS.map((bin) => (
                <span key={bin.id} className="inline-flex items-center gap-1 font-mono">
                  <span
                    className="w-2 h-2 rounded-xs shrink-0"
                    style={{
                      backgroundColor: isDark ? bin.darkColor : bin.lightColor,
                    }}
                  />
                  <span>{bin.label.replace(' KT', '')}</span>
                </span>
              ))}
              <span className="font-mono text-slate-400">KT</span>
            </div>
          </div>

          {roseData.directionalCount === 0 && roseData.calmCount === 0 && (
            <p className="text-[10.5px] text-amber-700 dark:text-amber-300">
              Titik baru akan otomatis mengisi arah angin Wind Rose.
            </p>
          )}
          {roseData.directionalCount === 0 &&
            roseData.totalSamples > 0 &&
            roseData.calmCount < roseData.totalSamples && (
              <p className="text-[10.5px] text-amber-700 dark:text-amber-300">
                Arah angin mulai direkam dari pembaruan terbaru.
              </p>
            )}
        </div>
      )}
    </div>
  );
};
