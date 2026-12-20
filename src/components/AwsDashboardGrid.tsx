import React, { useEffect, useMemo, useState } from 'react';
import {
  Droplets,
  Flag,
  Gauge,
  Sun,
  Thermometer,
  Waves,
} from 'lucide-react';
import type { AwsHistoryPoint, AwsParsedReadings } from '../types/qam';
import {
  computeAwsDashboardMetrics,
  computeWindStatsSummary,
  type WindWindowSummary,
} from '../utils/awsHelpers';
import { DetailedWindCompass } from './DetailedWindCompass';

interface AwsDashboardGridProps {
  awsReadings: AwsParsedReadings | null;
  awsHistory: AwsHistoryPoint[];
  windUnit: 'ms' | 'kt';
}

const fmtNum = (val: number | null | undefined, digits = 1): string =>
  val !== null && val !== undefined && !Number.isNaN(val) ? val.toFixed(digits) : '--';

const fmtSigned = (val: number | null | undefined, digits = 1): string => {
  if (val === null || val === undefined || Number.isNaN(val)) return '--';
  const rounded = Number(val.toFixed(digits));
  if (rounded === 0) return (0).toFixed(digits);
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(digits)}`;
};

const MetricTile: React.FC<{
  label: string;
  unit?: string;
  value: string;
  size?: 'lg' | 'md' | 'sm';
  className?: string;
  title?: string;
}> = ({ label, unit, value, size = 'md', className = '', title }) => (
  <div
    title={title}
    className={`rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/90 dark:border-slate-800 px-3 py-2 flex flex-col min-w-0 ${className}`}
  >
    <div className="flex items-start justify-between gap-1.5 shrink-0">
      <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 leading-tight truncate">
        {label}
      </span>
      {unit && (
        <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 shrink-0">
          {unit}
        </span>
      )}
    </div>
    <div
      className={`flex-1 flex items-center justify-center font-mono tabular-nums font-bold text-slate-900 dark:text-white text-center leading-tight ${
        size === 'lg'
          ? 'text-2xl sm:text-[28px] py-1.5'
          : size === 'sm'
            ? 'text-sm sm:text-base py-0.5'
            : 'text-xl sm:text-2xl py-1'
      }`}
    >
      {value}
    </div>
  </div>
);

const InlineStatRow: React.FC<{
  label: string;
  value: string;
  unit?: string;
}> = ({ label, value, unit }) => (
  <div className="rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/90 dark:border-slate-800 px-2.5 py-2 flex items-center justify-between gap-2 min-w-0">
    <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
      {label}
    </span>
    <div className="flex items-baseline gap-1 shrink-0">
      <span className="font-mono tabular-nums text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
        {value}
      </span>
      {unit && (
        <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
          {unit}
        </span>
      )}
    </div>
  </div>
);

const PressureMiniChart: React.FC<{ points: Array<{ ts: number; val: number }> }> = ({
  points,
}) => {
  if (points.length < 2) {
    return (
      <div className="flex-1 flex items-center justify-center text-[10px] font-mono text-slate-400 dark:text-slate-500 py-2">
        Menunggu data
      </div>
    );
  }
  const vals = points.map((p) => p.val);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const w = 110;
  const h = 38;
  const pad = 4;
  const poly = points
    .map((p, i) => {
      const x = pad + (i / (points.length - 1)) * (w - pad * 2);
      const y = h - pad - ((p.val - min) / span) * (h - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-9 overflow-visible my-0.5">
      <polyline
        fill="none"
        stroke="currentColor"
        className="text-sky-600 dark:text-sky-400"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={poly}
      />
    </svg>
  );
};

const WindWindowTable: React.FC<{
  title: string;
  stats: WindWindowSummary;
  displayUnit: 'ms' | 'kt';
}> = ({ title, stats, displayUnit }) => {
  const fmtDir = (dir: number | null) =>
    dir !== null && !Number.isNaN(dir) ? `${Math.round(dir)}°` : '--';

  const fmtSpeed = (spdKt: number | null) => {
    if (spdKt === null || Number.isNaN(spdKt)) return '--';
    if (displayUnit === 'ms') {
      return (spdKt / 1.943844).toFixed(1);
    }
    return String(Math.round(spdKt));
  };

  const rows: Array<{ label: string; dir: number | null; speedKt: number | null }> = [
    { label: 'Average', dir: stats.avg.dir, speedKt: stats.avg.speedKt },
    { label: 'Maximum', dir: stats.max.dir, speedKt: stats.max.speedKt },
    { label: 'Minimum', dir: stats.min.dir, speedKt: stats.min.speedKt },
  ];

  return (
    <div className="min-w-0">
      <div className="grid grid-cols-[1fr_3.25rem_3.25rem] items-center px-2.5 pb-1 text-[10.5px] font-semibold">
        <span className="text-slate-500 dark:text-slate-400 truncate">{title}</span>
        <span className="text-right text-slate-700 dark:text-slate-300">dir</span>
        <span
          className="text-right text-slate-700 dark:text-slate-300"
          title={displayUnit === 'ms' ? 'Kecepatan (m/s)' : 'Kecepatan (knot)'}
        >
          speed
        </span>
      </div>

      <div className="space-y-1.5">
        {rows.map((row) => (
          <div
            key={row.label}
            className="grid grid-cols-[1fr_3.25rem_3.25rem] items-center px-2.5 py-2 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/90 dark:border-slate-800"
          >
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {row.label}
            </span>
            <span className="text-right font-mono tabular-nums text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
              {fmtDir(row.dir)}
            </span>
            <span className="text-right font-mono tabular-nums text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
              {fmtSpeed(row.speedKt)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const AwsDashboardGrid: React.FC<AwsDashboardGridProps> = ({
  awsReadings,
  awsHistory,
  windUnit,
}) => {
  const [nowUtc, setNowUtc] = useState<Date>(() => new Date());
  const [displayWindUnit, setDisplayWindUnit] = useState<'ms' | 'kt'>('kt');
  const [solarUnit, setSolarUnit] = useState<'wm2' | 'jcm2'>('wm2');

  useEffect(() => {
    const timer = window.setInterval(() => setNowUtc(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const windStats = useMemo(
    () => computeWindStatsSummary(awsReadings, awsHistory, windUnit),
    [awsReadings, awsHistory, windUnit],
  );

  const metrics = useMemo(
    () => computeAwsDashboardMetrics(awsReadings, awsHistory, windUnit),
    [awsReadings, awsHistory, windUnit],
  );

  const utcYear = String(nowUtc.getUTCFullYear());
  const utcMonth = String(nowUtc.getUTCMonth() + 1).padStart(2, '0');
  const utcDay = String(nowUtc.getUTCDate()).padStart(2, '0');
  const utcHour = String(nowUtc.getUTCHours()).padStart(2, '0');
  const utcMin = String(nowUtc.getUTCMinutes()).padStart(2, '0');
  const utcSec = String(nowUtc.getUTCSeconds()).padStart(2, '0');

  const displaySpeedVal =
    displayWindUnit === 'kt' ? awsReadings?.windKt ?? null : awsReadings?.windMs ?? null;

  const displayRadiationVal =
    metrics.solar.radiation1mWm2 === null
      ? null
      : solarUnit === 'wm2'
        ? metrics.solar.radiation1mWm2
        : metrics.solar.radiation1mWm2 * 0.36; // 1 W/m² = 0.36 J/cm² per hour

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
      {/* ==================== COLUMN 1: UTC CLOCK, PRESSURE, TEMPERATURE ==================== */}
      <div className="flex flex-col gap-4 min-w-0">
        {/* Date & Time UTC */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 px-4 py-3.5 transition-colors">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Date
              </div>
              <div className="flex items-center gap-1 font-mono tabular-nums font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  {utcYear}
                </span>
                <span className="text-slate-400">-</span>
                <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  {utcMonth}
                </span>
                <span className="text-slate-400">-</span>
                <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  {utcDay}
                </span>
              </div>
            </div>

            <div className="min-w-0">
              <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Time
              </div>
              <div className="flex items-center gap-1 font-mono tabular-nums font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  {utcHour}
                </span>
                <span className="text-slate-400">:</span>
                <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  {utcMin}
                </span>
                <span className="text-slate-400">:</span>
                <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  {utcSec}
                </span>
                <span className="ml-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  UTC
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* PRESSURE */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col gap-3 transition-colors">
          <div className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-emerald-600 dark:text-emerald-400 uppercase">
            <Gauge className="w-4 h-4 shrink-0" />
            <span>Pressure</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <MetricTile
              label="Pressure Tendency"
              unit="mb"
              value={fmtNum(metrics.pressure.tendency, 1)}
              size="lg"
              className="h-full"
            />
            <div className="flex flex-col gap-1.5">
              <InlineStatRow label="QFF" value={fmtNum(metrics.pressure.qff, 1)} unit="mb" />
              <InlineStatRow label="QFE" value={fmtNum(metrics.pressure.qfe, 1)} unit="mb" />
              <InlineStatRow label="QNH" value={fmtNum(metrics.pressure.qnh, 1)} unit="mb" />
            </div>
          </div>

          <div>
            <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
              Pressure Change
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/90 dark:border-slate-800 p-2 flex flex-col justify-between min-w-0">
                <div className="flex items-center justify-between gap-1 text-[9.5px] font-mono text-slate-500 dark:text-slate-400">
                  <span className="font-sans font-semibold text-slate-600 dark:text-slate-300">
                    3h
                  </span>
                  <span className="truncate">{metrics.pressure.range3h}</span>
                </div>
                <div className="flex items-baseline justify-center gap-1 mt-1.5">
                  <span className="font-mono tabular-nums text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    {fmtSigned(metrics.pressure.change3h, 1)}
                  </span>
                  <span className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400">
                    mb
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/90 dark:border-slate-800 p-2 flex flex-col justify-between min-w-0">
                <div className="flex items-center justify-between gap-1 text-[9.5px] font-mono text-slate-500 dark:text-slate-400">
                  <span className="font-sans font-semibold text-slate-600 dark:text-slate-300 truncate">
                    3h Chart
                  </span>
                  <span className="shrink-0">{metrics.pressure.chart3hTime}</span>
                </div>
                <PressureMiniChart points={metrics.pressure.chart3h} />
              </div>

              <div className="rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/90 dark:border-slate-800 p-2 flex flex-col justify-between min-w-0">
                <div className="flex items-center justify-between gap-1 text-[9.5px] font-mono text-slate-500 dark:text-slate-400">
                  <span className="font-sans font-semibold text-slate-600 dark:text-slate-300">
                    24h
                  </span>
                  <span className="truncate">{metrics.pressure.range24h}</span>
                </div>
                <div className="flex items-baseline justify-center gap-1 mt-1.5">
                  <span className="font-mono tabular-nums text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    {fmtSigned(metrics.pressure.change24h, 1)}
                  </span>
                  <span className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400">
                    mb
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* TEMPERATURE */}
        <div className="flex-1 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3 transition-colors">
          <div className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-emerald-600 dark:text-emerald-400 uppercase">
            <Thermometer className="w-4 h-4 shrink-0" />
            <span>Temperature</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <MetricTile
              label="Air Temp - Avg 1 Min"
              unit="°C"
              value={fmtNum(metrics.temperature.avg1m, 1)}
            />
            <MetricTile
              label="Air Temp - Avg 10 Min"
              unit="°C"
              value={fmtNum(metrics.temperature.avg10m, 1)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2.5">
            <div>
              <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Air Temperature - 10 Min
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <MetricTile
                  label="Maximum"
                  unit="°C"
                  value={fmtNum(metrics.temperature.max10m, 1)}
                  size="sm"
                  className="px-2 py-1.5"
                />
                <MetricTile
                  label="Minimum"
                  unit="°C"
                  value={fmtNum(metrics.temperature.min10m, 1)}
                  size="sm"
                  className="px-2 py-1.5"
                />
              </div>
            </div>

            <div>
              <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Air Temperature - 24 Hr
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <MetricTile
                  label="Max"
                  unit="°C"
                  value={fmtNum(metrics.temperature.max24h, 1)}
                  size="sm"
                  className="px-2 py-1.5"
                />
                <MetricTile
                  label="Avg"
                  unit="°C"
                  value={fmtNum(metrics.temperature.avg24h, 1)}
                  size="sm"
                  className="px-2 py-1.5"
                />
                <MetricTile
                  label="Min"
                  unit="°C"
                  value={fmtNum(metrics.temperature.min24h, 1)}
                  size="sm"
                  className="px-2 py-1.5"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <MetricTile
              label="Relative Humidity"
              unit="%"
              value={
                metrics.temperature.rh !== null
                  ? String(Math.round(metrics.temperature.rh))
                  : '--'
              }
              size="md"
              className="px-2.5 py-2"
            />
            <MetricTile
              label="Dew Point"
              unit="°C"
              value={fmtNum(metrics.temperature.dewPoint, 1)}
              size="md"
              className="px-2.5 py-2"
            />
            <MetricTile
              label="Wet Bulb"
              unit="°C"
              value={fmtNum(metrics.temperature.wetBulb, 1)}
              size="md"
              className="px-2.5 py-2"
            />
          </div>
        </div>
      </div>

      {/* ==================== COLUMN 2: WIND (KEEP CURRENT COMPASS) & SOLAR RADIATION ==================== */}
      <div className="flex flex-col gap-4 min-w-0">
        {/* WIND */}
        <div className="flex-1 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3 transition-colors">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-emerald-600 dark:text-emerald-400 uppercase">
              <Flag className="w-4 h-4 shrink-0" />
              <span>Wind</span>
            </div>

            <div
              role="tablist"
              aria-label="Satuan kecepatan angin"
              className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            >
              {(['ms', 'kt'] as const).map((unit) => {
                const active = displayWindUnit === unit;
                return (
                  <button
                    key={unit}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setDisplayWindUnit(unit)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {unit === 'ms' ? 'm/s' : 'knot'}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Current Speed Readout + Preserved Animated 16-Direction Wind Compass */}
          <div className="flex flex-col items-center justify-center gap-1.5 my-1">
            <div className="flex items-baseline gap-2">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Speed - {displayWindUnit === 'ms' ? 'm/s' : 'knot'}
              </span>
              <span className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white leading-none">
                {fmtNum(displaySpeedVal, 1)}
              </span>
            </div>

            <DetailedWindCompass
              windDir={awsReadings?.windDir ?? null}
              windKt={awsReadings?.windKt ?? null}
            />

            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10.5px] font-mono text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-sky-500" />
                <span>Asal Angin</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-500" />
                <span>Arah Menuju</span>
              </span>
              {awsReadings?.metarDerived?.wind && (
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  {awsReadings.metarDerived.wind}
                </span>
              )}
            </div>
          </div>

          {/* Wind - 1 Min & Wind - 10 Min Summary Tables */}
          <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-3">
            <WindWindowTable
              title="Wind - 1 Min"
              stats={windStats.oneMin}
              displayUnit={displayWindUnit}
            />
            <WindWindowTable
              title="Wind - 10 Min"
              stats={windStats.tenMin}
              displayUnit={displayWindUnit}
            />
          </div>
        </div>

        {/* SOLAR RADIATION */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col gap-3 transition-colors">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-emerald-600 dark:text-emerald-400 uppercase">
              <Sun className="w-4 h-4 shrink-0" />
              <span>Solar Radiation</span>
            </div>

            <div
              role="tablist"
              aria-label="Satuan radiasi surya"
              className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            >
              {(['wm2', 'jcm2'] as const).map((unit) => {
                const active = solarUnit === unit;
                return (
                  <button
                    key={unit}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSolarUnit(unit)}
                    title={
                      unit === 'jcm2'
                        ? 'Konversi setara energi per jam (1 W/m² = 0.36 J/cm²)'
                        : 'Watt per meter persegi'
                    }
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {unit === 'wm2' ? 'W/m²' : 'J/cm²'}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <MetricTile
              label="Sunshine Duration"
              unit="Hours"
              value={fmtNum(metrics.solar.sunshineHours, 1)}
              size="lg"
            />
            <MetricTile
              label="Radiation - Avg 1 Min"
              unit={solarUnit === 'wm2' ? 'W/m²' : 'J/cm²'}
              value={fmtNum(displayRadiationVal, 1)}
              size="lg"
            />
          </div>
        </div>
      </div>

      {/* ==================== COLUMN 3: PRECIPITATION & EVAPORATION ==================== */}
      <div className="flex flex-col gap-4 min-w-0">
        {/* PRECIPITATION */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col gap-3 transition-colors">
          <div className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-emerald-600 dark:text-emerald-400 uppercase">
            <Droplets className="w-4 h-4 shrink-0" />
            <span>Precipitation</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <MetricTile
              label="Total Precip - 1 Hr"
              unit="mm"
              value={fmtNum(metrics.precipitation.total1h, 1)}
              size="lg"
              title={metrics.precipitation.note1h}
            />
            <MetricTile
              label="Total Precip - 3 Hr"
              unit="mm"
              value={fmtNum(metrics.precipitation.total3h, 1)}
              size="lg"
              title={metrics.precipitation.note3h}
            />
            <MetricTile
              label="Total Precip - 6 Hr"
              unit="mm"
              value={fmtNum(metrics.precipitation.total6h, 1)}
              size="lg"
              title={metrics.precipitation.note6h}
            />
            <MetricTile
              label="Total Precip - 24 Hr"
              unit="mm"
              value={fmtNum(metrics.precipitation.total24h, 1)}
              size="lg"
              title={metrics.precipitation.note24h}
            />
          </div>
        </div>

        {/* EVAPORATION */}
        <div className="flex-1 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3 transition-colors">
          <div className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-emerald-600 dark:text-emerald-400 uppercase">
            <Waves className="w-4 h-4 shrink-0" />
            <span>Evaporation</span>
          </div>

          {/* Evaporation Total & Water Levels */}
          <div className="grid grid-cols-2 gap-2.5">
            <MetricTile
              label="Total Evap - 24 Hr"
              unit="mm"
              value={fmtNum(metrics.evaporation.total24h, 1)}
              size="lg"
              className="h-full"
            />
            <div className="flex flex-col gap-1.5">
              <InlineStatRow
                label="Initial Water Level"
                value={fmtNum(metrics.evaporation.initialWaterLevel, 1)}
              />
              <InlineStatRow
                label="Water Level"
                value={fmtNum(metrics.evaporation.waterLevel, 1)}
              />
            </div>
          </div>

          {/* Water Temperature */}
          <div>
            <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
              Water Temperature
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <MetricTile
                label="Average - 1 Min"
                unit="°C"
                value={fmtNum(metrics.evaporation.waterTempAvg1m, 1)}
                size="lg"
                className="h-full"
              />
              <div className="flex flex-col gap-1.5">
                <InlineStatRow
                  label="Maximum - 24 Hr"
                  value={fmtNum(metrics.evaporation.waterTempMax24h, 1)}
                />
                <InlineStatRow
                  label="Minimum - 24 Hr"
                  value={fmtNum(metrics.evaporation.waterTempMin24h, 1)}
                />
              </div>
            </div>
          </div>

          {/* Wind Evaporation */}
          <div>
            <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
              Wind Evaporation
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <MetricTile
                label="Average - 1 Min"
                unit="m/s"
                value={fmtNum(metrics.evaporation.windEvapAvg1mMs, 1)}
                size="lg"
              />
              <MetricTile
                label="Total - 24 Hr"
                unit="km/day"
                value={fmtNum(metrics.evaporation.windEvapTotal24hKmDay, 1)}
                size="lg"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
