import React, { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, Gauge, Thermometer } from 'lucide-react';
import type { AwsHistoryPoint } from '../types/qam';
import { AwsWindRose } from './AwsWindRose';

export type AwsChartMetric = 'pressure' | 'temp' | 'both';

interface AwsTrendChartProps {
  awsHistory: AwsHistoryPoint[];
}

interface ChartDatum {
  ts: number;
  timeLabel: string;
  witaLabel: string;
  dateLabel: string;
  pressureHpa: number | null;
  qnhEstHpa: number | null;
  tempC: number | null;
}

interface SeriesSummary {
  latest: number | null;
  min: number | null;
  max: number | null;
  avg: number | null;
  delta: number | null;
  count: number;
}

function summarizeValues(values: (number | null)[]): SeriesSummary {
  const valid = values.filter((v): v is number => v !== null && !Number.isNaN(v));
  if (valid.length === 0) {
    return { latest: null, min: null, max: null, avg: null, delta: null, count: 0 };
  }
  const min = Math.min(...valid);
  const max = Math.max(...valid);
  const sum = valid.reduce((acc, v) => acc + v, 0);
  const avg = sum / valid.length;
  const latest = valid[valid.length - 1];
  const delta = valid.length >= 2 ? latest - valid[0] : 0;
  return { latest, min, max, avg, delta, count: valid.length };
}

function formatUtcAndWita(ts: number): { timeLabel: string; witaLabel: string; dateLabel: string } {
  const d = new Date(ts);
  const utcH = String(d.getUTCHours()).padStart(2, '0');
  const utcM = String(d.getUTCMinutes()).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');

  const witaDate = new Date(ts + 8 * 60 * 60 * 1000);
  const witaH = String(witaDate.getUTCHours()).padStart(2, '0');
  const witaM = String(witaDate.getUTCMinutes()).padStart(2, '0');

  return {
    timeLabel: `${utcH}:${utcM}`,
    witaLabel: `${witaH}:${witaM} WITA`,
    dateLabel: `${dd}/${mm}`,
  };
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: ChartDatum;
  }>;
  metric: AwsChartMetric;
  showQnhLine: boolean;
}

const CustomTrendTooltip: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  metric,
  showQnhLine,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm px-3.5 py-2.5 shadow-lg text-xs">
      <div className="flex items-center justify-between gap-4 pb-1.5 mb-1.5 border-b border-slate-100 dark:border-slate-800">
        <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
          {item.dateLabel} · {item.timeLabel} UTC
        </span>
        <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
          {item.witaLabel}
        </span>
      </div>

      <div className="flex flex-col gap-1">
        {(metric === 'pressure' || metric === 'both') && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-600 dark:text-slate-300">Tekanan (QFE):</span>
            <span className="font-mono tabular-nums font-semibold text-indigo-600 dark:text-indigo-400">
              {item.pressureHpa !== null ? `${item.pressureHpa.toFixed(1)} hPa` : '-- hPa'}
            </span>
          </div>
        )}
        {metric === 'pressure' && showQnhLine && item.qnhEstHpa !== null && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-500 dark:text-slate-400">Estimasi QNH:</span>
            <span className="font-mono tabular-nums font-semibold text-sky-600 dark:text-sky-400">
              {item.qnhEstHpa.toFixed(1)} hPa
            </span>
          </div>
        )}
        {(metric === 'temp' || metric === 'both') && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-600 dark:text-slate-300">Suhu Udara:</span>
            <span className="font-mono tabular-nums font-semibold text-amber-600 dark:text-amber-400">
              {item.tempC !== null ? `${item.tempC.toFixed(1)} °C` : '-- °C'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

export const AwsTrendChart: React.FC<AwsTrendChartProps> = ({ awsHistory }) => {
  const [metric, setMetric] = useState<AwsChartMetric>('pressure');
  const [showQnhLine, setShowQnhLine] = useState<boolean>(false);
  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false,
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const el = document.documentElement;
    const update = () => setIsDark(el.classList.contains('dark'));
    update();
    const observer = new MutationObserver(update);
    observer.observe(el, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  const chartData = useMemo<ChartDatum[]>(() => {
    if (!awsHistory || awsHistory.length === 0) return [];
    const now = Date.now();
    const cutoff24h = now - 24 * 60 * 60 * 1000;

    return [...awsHistory]
      .filter((pt) => pt.ts >= cutoff24h)
      .sort((a, b) => a.ts - b.ts)
      .map((pt) => {
        const { timeLabel, witaLabel, dateLabel } = formatUtcAndWita(pt.ts);
        return {
          ts: pt.ts,
          timeLabel: pt.label || timeLabel,
          witaLabel,
          dateLabel,
          pressureHpa: pt.pressureHpa,
          qnhEstHpa: pt.qnhEstHpa,
          tempC: pt.tempC,
        };
      });
  }, [awsHistory]);

  const pressureSummary = useMemo(
    () => summarizeValues(chartData.map((d) => d.pressureHpa)),
    [chartData],
  );
  const tempSummary = useMemo(
    () => summarizeValues(chartData.map((d) => d.tempC)),
    [chartData],
  );

  const pressureDomain = useMemo<[number | string, number | string]>(() => {
    const vals = chartData.flatMap((d) =>
      showQnhLine && metric === 'pressure'
        ? [d.pressureHpa, d.qnhEstHpa]
        : [d.pressureHpa],
    ).filter((v): v is number => v !== null && !Number.isNaN(v));
    if (vals.length === 0) return ['auto', 'auto'];
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const pad = Math.max(0.5, (max - min) * 0.15);
    return [
      Math.floor((min - pad) * 10) / 10,
      Math.ceil((max + pad) * 10) / 10,
    ];
  }, [chartData, showQnhLine, metric]);

  const tempDomain = useMemo<[number | string, number | string]>(() => {
    const vals = chartData
      .map((d) => d.tempC)
      .filter((v): v is number => v !== null && !Number.isNaN(v));
    if (vals.length === 0) return ['auto', 'auto'];
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const pad = Math.max(0.8, (max - min) * 0.15);
    return [
      Math.floor((min - pad) * 10) / 10,
      Math.ceil((max + pad) * 10) / 10,
    ];
  }, [chartData]);

  const hasVisibleSeriesData = useMemo(() => {
    if (metric === 'pressure') return pressureSummary.count > 0;
    if (metric === 'temp') return tempSummary.count > 0;
    return pressureSummary.count > 0 || tempSummary.count > 0;
  }, [metric, pressureSummary.count, tempSummary.count]);

  const gridStroke = isDark ? '#1e293b' : '#e2e8f0';
  const axisTickColor = isDark ? '#94a3b8' : '#64748b';
  const pressureColor = isDark ? '#818cf8' : '#4f46e5';
  const qnhColor = isDark ? '#38bdf8' : '#0ea5e9';
  const tempColor = isDark ? '#fbbf24' : '#d97706';

  const activeSummary = metric === 'temp' ? tempSummary : pressureSummary;
  const activeUnit = metric === 'temp' ? '°C' : 'hPa';

  return (
    <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 transition-colors">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left Column: 24-Hour Trend Chart */}
        <div className="lg:col-span-7 flex flex-col min-w-0">
          {/* Header & Metric Selector */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 mb-3">
            <div className="flex flex-col gap-0.5 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <Activity className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Tren Fluktuasi 24 Jam
                </h3>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {chartData.length} titik (UTC)
                </span>
              </div>
              <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                Tekanan udara dan suhu permukaan Stasiun Tardamu.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {metric === 'pressure' && (
                <label className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer select-none whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={showQnhLine}
                    onChange={(e) => setShowQnhLine(e.target.checked)}
                    className="w-3.5 h-3.5 rounded text-sky-600 border-slate-300 dark:border-slate-600 focus:ring-sky-500"
                  />
                  <span>QNH</span>
                </label>
              )}

              <div
                role="tablist"
                aria-label="Pilih parameter grafik tren 24 jam"
                className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={metric === 'pressure'}
                  onClick={() => setMetric('pressure')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    metric === 'pressure'
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Gauge className="w-3 h-3" />
                  <span>Tekanan</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={metric === 'temp'}
                  onClick={() => setMetric('temp')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    metric === 'temp'
                      ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Thermometer className="w-3 h-3" />
                  <span>Suhu</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={metric === 'both'}
                  onClick={() => setMetric('both')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    metric === 'both'
                      ? 'bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <span>Keduanya</span>
                </button>
              </div>
            </div>
          </div>

          {/* 24-Hour Metric Summary Strip */}
          {hasVisibleSeriesData && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
              {metric !== 'both' ? (
                <>
                  <div className="px-2.5 py-2 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                    <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
                      Terkini
                    </div>
                    <div className="mt-0.5 font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-white">
                      {activeSummary.latest !== null ? activeSummary.latest.toFixed(1) : '--.-'}{' '}
                      <span className="text-[10.5px] font-medium text-slate-400">{activeUnit}</span>
                    </div>
                  </div>
                  <div className="px-2.5 py-2 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                    <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
                      Min / Maks 24j
                    </div>
                    <div className="mt-0.5 font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-white">
                      {activeSummary.min !== null ? activeSummary.min.toFixed(1) : '--'}
                      <span className="text-slate-400 mx-0.5">/</span>
                      {activeSummary.max !== null ? activeSummary.max.toFixed(1) : '--'}{' '}
                      <span className="text-[10.5px] font-medium text-slate-400">{activeUnit}</span>
                    </div>
                  </div>
                  <div className="px-2.5 py-2 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                    <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
                      Rata-Rata 24j
                    </div>
                    <div className="mt-0.5 font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-white">
                      {activeSummary.avg !== null ? activeSummary.avg.toFixed(1) : '--.-'}{' '}
                      <span className="text-[10.5px] font-medium text-slate-400">{activeUnit}</span>
                    </div>
                  </div>
                  <div className="px-2.5 py-2 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                    <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
                      Perubahan
                    </div>
                    <div
                      className={`mt-0.5 font-mono tabular-nums text-sm font-bold ${
                        activeSummary.delta === null
                          ? 'text-slate-500 dark:text-slate-400'
                          : activeSummary.delta > 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : activeSummary.delta < 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {activeSummary.delta !== null
                        ? `${activeSummary.delta >= 0 ? '+' : ''}${activeSummary.delta.toFixed(1)} ${activeUnit}`
                        : `-- ${activeUnit}`}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="px-2.5 py-2 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                    <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
                      QFE / Avg
                    </div>
                    <div className="mt-0.5 font-mono tabular-nums text-xs font-bold text-indigo-600 dark:text-indigo-400">
                      {pressureSummary.latest !== null ? pressureSummary.latest.toFixed(1) : '--.-'}
                      <span className="text-slate-400 mx-0.5">/</span>
                      {pressureSummary.avg !== null ? pressureSummary.avg.toFixed(1) : '--.-'}{' '}
                      <span className="text-[10px] font-medium text-slate-400">hPa</span>
                    </div>
                  </div>
                  <div className="px-2.5 py-2 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                    <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
                      Rentang QFE
                    </div>
                    <div className="mt-0.5 font-mono tabular-nums text-xs font-bold text-slate-900 dark:text-white">
                      {pressureSummary.min !== null ? pressureSummary.min.toFixed(1) : '--'}–
                      {pressureSummary.max !== null ? pressureSummary.max.toFixed(1) : '--'}{' '}
                      <span className="text-[10px] font-medium text-slate-400">hPa</span>
                    </div>
                  </div>
                  <div className="px-2.5 py-2 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                    <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
                      Suhu / Avg
                    </div>
                    <div className="mt-0.5 font-mono tabular-nums text-xs font-bold text-amber-600 dark:text-amber-400">
                      {tempSummary.latest !== null ? tempSummary.latest.toFixed(1) : '--.-'}
                      <span className="text-slate-400 mx-0.5">/</span>
                      {tempSummary.avg !== null ? tempSummary.avg.toFixed(1) : '--.-'}{' '}
                      <span className="text-[10px] font-medium text-slate-400">°C</span>
                    </div>
                  </div>
                  <div className="px-2.5 py-2 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                    <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
                      Rentang Suhu
                    </div>
                    <div className="mt-0.5 font-mono tabular-nums text-xs font-bold text-slate-900 dark:text-white">
                      {tempSummary.min !== null ? tempSummary.min.toFixed(1) : '--'}–
                      {tempSummary.max !== null ? tempSummary.max.toFixed(1) : '--'}{' '}
                      <span className="text-[10px] font-medium text-slate-400">°C</span>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Recharts Line Visualization */}
          {!hasVisibleSeriesData ? (
            <div className="flex-1 min-h-[250px] rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 flex flex-col items-center justify-center text-center px-5">
              <Activity className="w-7 h-7 text-slate-300 dark:text-slate-600 mb-2" />
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Belum ada data riwayat AWS dalam 24 jam terakhir
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
                Klik Refresh atau aktifkan Auto 15d untuk mulai merekam tren tekanan udara dan suhu.
              </p>
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-between rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40 p-3">
              <div className="w-full h-[270px] my-auto">
                <ResponsiveContainer width="100%" height={270} minWidth={0}>
                  <LineChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 2 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="timeLabel"
                      tick={{ fill: axisTickColor, fontSize: 10.5, fontFamily: 'JetBrains Mono, monospace' }}
                      axisLine={{ stroke: gridStroke }}
                      tickLine={false}
                      minTickGap={26}
                    />

                    {(metric === 'pressure' || metric === 'both') && (
                      <YAxis
                        yAxisId="pressure"
                        orientation="left"
                        domain={pressureDomain}
                        tickFormatter={(v: number) => v.toFixed(1)}
                        tick={{
                          fill: metric === 'both' ? pressureColor : axisTickColor,
                          fontSize: 10.5,
                          fontFamily: 'JetBrains Mono, monospace',
                        }}
                        axisLine={false}
                        tickLine={false}
                        width={48}
                      />
                    )}

                    {(metric === 'temp' || metric === 'both') && (
                      <YAxis
                        yAxisId="temp"
                        orientation={metric === 'both' ? 'right' : 'left'}
                        domain={tempDomain}
                        tickFormatter={(v: number) => `${v.toFixed(1)}°`}
                        tick={{
                          fill: metric === 'both' ? tempColor : axisTickColor,
                          fontSize: 10.5,
                          fontFamily: 'JetBrains Mono, monospace',
                        }}
                        axisLine={false}
                        tickLine={false}
                        width={44}
                      />
                    )}

                    <Tooltip
                      cursor={{ stroke: axisTickColor, strokeWidth: 1, strokeDasharray: '4 4' }}
                      content={<CustomTrendTooltip metric={metric} showQnhLine={showQnhLine} />}
                    />

                    {metric === 'pressure' && pressureSummary.avg !== null && (
                      <ReferenceLine
                        yAxisId="pressure"
                        y={pressureSummary.avg}
                        stroke={pressureColor}
                        strokeOpacity={0.35}
                        strokeDasharray="4 4"
                      />
                    )}

                    {metric === 'temp' && tempSummary.avg !== null && (
                      <ReferenceLine
                        yAxisId="temp"
                        y={tempSummary.avg}
                        stroke={tempColor}
                        strokeOpacity={0.35}
                        strokeDasharray="4 4"
                      />
                    )}

                    {(metric === 'pressure' || metric === 'both') && (
                      <Line
                        yAxisId="pressure"
                        type="monotone"
                        dataKey="pressureHpa"
                        name="Tekanan Udara (hPa)"
                        stroke={pressureColor}
                        strokeWidth={2.2}
                        dot={chartData.length <= 24 ? { r: 3, fill: pressureColor, strokeWidth: 0 } : false}
                        activeDot={{ r: 5, fill: pressureColor, stroke: isDark ? '#0f172a' : '#ffffff', strokeWidth: 2 }}
                        connectNulls
                        isAnimationActive={false}
                      />
                    )}

                    {metric === 'pressure' && showQnhLine && (
                      <Line
                        yAxisId="pressure"
                        type="monotone"
                        dataKey="qnhEstHpa"
                        name="Estimasi QNH (hPa)"
                        stroke={qnhColor}
                        strokeWidth={1.75}
                        strokeDasharray="5 4"
                        dot={false}
                        activeDot={{ r: 4, fill: qnhColor }}
                        connectNulls
                        isAnimationActive={false}
                      />
                    )}

                    {(metric === 'temp' || metric === 'both') && (
                      <Line
                        yAxisId="temp"
                        type="monotone"
                        dataKey="tempC"
                        name="Suhu Udara (°C)"
                        stroke={tempColor}
                        strokeWidth={2.2}
                        dot={chartData.length <= 24 ? { r: 3, fill: tempColor, strokeWidth: 0 } : false}
                        activeDot={{ r: 5, fill: tempColor, stroke: isDark ? '#0f172a' : '#ffffff', strokeWidth: 2 }}
                        connectNulls
                        isAnimationActive={false}
                      />
                    )}
                  </LineChart>
                </ResponsiveContainer>
              </div>

              {/* Chart Legend & Status Note */}
              <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-500 dark:text-slate-400">
                <div className="flex flex-wrap items-center gap-3">
                  {(metric === 'pressure' || metric === 'both') && (
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                      <span
                        className="w-2.5 h-0.5 rounded-full"
                        style={{ backgroundColor: pressureColor }}
                      />
                      <span>QFE (hPa)</span>
                    </span>
                  )}
                  {metric === 'pressure' && showQnhLine && (
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
                      <span
                        className="w-2.5 border-t-2 border-dashed"
                        style={{ borderColor: qnhColor }}
                      />
                      <span>Est. QNH</span>
                    </span>
                  )}
                  {(metric === 'temp' || metric === 'both') && (
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                      <span
                        className="w-2.5 h-0.5 rounded-full"
                        style={{ backgroundColor: tempColor }}
                      />
                      <span>Suhu (°C)</span>
                    </span>
                  )}
                </div>

                <span className="font-mono tabular-nums">
                  {chartData.length === 1
                    ? '1 titik tercatat'
                    : `${chartData[0].timeLabel}–${chartData[chartData.length - 1].timeLabel} UTC`}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Wind Rose 24-Hour Distribution */}
        <div className="lg:col-span-5 flex flex-col min-w-0 pt-5 border-t border-slate-200 dark:border-slate-800 lg:pt-0 lg:border-t-0 lg:pl-5 lg:border-l lg:border-slate-200 dark:lg:border-slate-800">
          <AwsWindRose awsHistory={awsHistory} isDark={isDark} />
        </div>
      </div>
    </section>
  );
};
