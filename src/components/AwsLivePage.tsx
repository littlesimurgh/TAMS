import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  RefreshCw,
  Settings,
  TrendingUp,
} from 'lucide-react';
import type { AwsHistoryPoint, AwsParsedReadings, ToastType } from '../types/qam';
import {
  computeAwsDashboardMetrics,
  computeWindStatsSummary,
  getAwsFreshnessInfo,
} from '../utils/awsHelpers';
import { AwsDashboardGrid } from './AwsDashboardGrid';
import { AwsTrendChart } from './AwsTrendChart';

interface AwsLivePageProps {
  awsReadings: AwsParsedReadings | null;
  awsStatus: 'idle' | 'loading' | 'online' | 'offline';
  awsViaLabel: string;
  awsHistory: AwsHistoryPoint[];
  autoRefresh: boolean;
  onToggleAutoRefresh: (val: boolean) => void;
  windUnit: 'ms' | 'kt';
  onChangeWindUnit: (val: 'ms' | 'kt') => void;
  apiUrl: string;
  customProxy: string;
  onSaveConfig: (apiUrl: string, customProxy: string) => void;
  onRefresh: () => void;
  onToast: (msg: string, type?: ToastType) => void;
}

interface SparklineCardProps {
  title: string;
  unit: string;
  values: number[];
  labels: string[];
  strokeColor: string;
}

const SparklineTrendCard: React.FC<SparklineCardProps> = ({
  title,
  unit,
  values,
  labels,
  strokeColor,
}) => {
  if (values.length < 2) {
    return (
      <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
        <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">{title}</div>
        <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-3">
          Menunggu minimal 2 pembaruan data AWS untuk menampilkan tren.
        </div>
      </div>
    );
  }

  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const width = 220;
  const height = 56;
  const pad = 6;

  const pts = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * (width - pad * 2);
    const y = height - pad - ((v - min) / span) * (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const delta = values[values.length - 1] - values[0];
  const deltaStr = `${delta >= 0 ? '+' : ''}${delta.toFixed(1)} ${unit}`;

  return (
    <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{title}</span>
        <span className="font-mono tabular-nums text-[11px] font-semibold text-slate-600 dark:text-slate-400">
          {deltaStr}
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-14 overflow-visible">
        <polyline
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={pts.join(' ')}
        />
      </svg>
      <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1">
        <span>
          Min {min.toFixed(1)} · Max {max.toFixed(1)} {unit}
        </span>
        <span>
          {labels[0]}–{labels[labels.length - 1]}
        </span>
      </div>
    </div>
  );
};

export const AwsLivePage: React.FC<AwsLivePageProps> = ({
  awsReadings,
  awsStatus,
  awsViaLabel,
  awsHistory,
  autoRefresh,
  onToggleAutoRefresh,
  windUnit,
  onChangeWindUnit,
  apiUrl,
  customProxy,
  onSaveConfig,
  onRefresh,
  onToast,
}) => {
  const [configOpen, setConfigOpen] = useState(false);
  const [apiInput, setApiInput] = useState(apiUrl);
  const [proxyInput, setProxyInput] = useState(customProxy);

  useEffect(() => {
    setApiInput(apiUrl);
  }, [apiUrl]);

  useEffect(() => {
    setProxyInput(customProxy);
  }, [customProxy]);

  const freshness = useMemo(
    () => getAwsFreshnessInfo(awsReadings?.observedTimestampMs ?? null),
    [awsReadings?.observedTimestampMs],
  );

  const copyText = async (text: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast(msg);
    } catch {
      onToast('Gagal menyalin otomatis.', 'error');
    }
  };

  const handleCopyGasProxy = () => {
    const gasCode = [
      'function doGet(e) {',
      '  var url = (e && e.parameter && e.parameter.url) ? e.parameter.url : "http://202.90.199.132/aws-new/data/station/latest/5000000068";',
      '  var resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });',
      '  return ContentService.createTextOutput(resp.getContentText()).setMimeType(ContentService.MimeType.JSON);',
      '}',
    ].join('\n');
    copyText(
      gasCode,
      'Script Proxy Google Apps Script disalin! Deploy sebagai Web App (Anyone) lalu tempel URL-nya.',
    );
  };

  const pressureSeries = useMemo(
    () =>
      awsHistory
        .filter((h) => h.pressureHpa !== null)
        .map((h) => ({ v: h.pressureHpa as number, l: h.label })),
    [awsHistory],
  );
  const tempSeries = useMemo(
    () =>
      awsHistory
        .filter((h) => h.tempC !== null)
        .map((h) => ({ v: h.tempC as number, l: h.label })),
    [awsHistory],
  );
  const windSeries = useMemo(
    () =>
      awsHistory
        .filter((h) => h.windKt !== null)
        .map((h) => ({ v: h.windKt as number, l: h.label })),
    [awsHistory],
  );

  const tickerItems = useMemo<Array<{ label: string; value: string; tone?: 'sky' | 'emerald' | 'amber' | 'rose' | 'indigo' }>>(() => {
    if (!awsReadings) {
      return [
        {
          label: 'Status',
          value: 'Menunggu data observasi AWS untuk merangkum kondisi 10 menit terakhir',
        },
      ];
    }

    const wind10 = computeWindStatsSummary(awsReadings, awsHistory, windUnit).tenMin;
    const dash = computeAwsDashboardMetrics(awsReadings, awsHistory, windUnit);

    const items: Array<{ label: string; value: string; tone?: 'sky' | 'emerald' | 'amber' | 'rose' | 'indigo' }> = [];

    // Wind 10-min summary
    if (wind10.avg.speedKt !== null) {
      const dirPart = wind10.avg.dir !== null ? `${Math.round(wind10.avg.dir)}° · ` : '';
      const avgKt = Math.round(wind10.avg.speedKt);
      const minKt = wind10.min.speedKt !== null ? Math.round(wind10.min.speedKt) : null;
      const maxKt = wind10.max.speedKt !== null ? Math.round(wind10.max.speedKt) : null;
      const rangePart =
        minKt !== null && maxKt !== null && minKt !== maxKt
          ? ` (min ${minKt} / maks ${maxKt} KT)`
          : maxKt !== null
            ? ` (maks ${maxKt} KT)`
            : '';
      items.push({
        label: 'Angin 10m',
        value: `${dirPart}${avgKt} KT${rangePart}`,
        tone: 'sky',
      });
    }

    // Temperature 10-min summary
    if (dash.temperature.avg10m !== null) {
      const minT = dash.temperature.min10m;
      const maxT = dash.temperature.max10m;
      const rangePart =
        minT !== null && maxT !== null && Math.abs(maxT - minT) >= 0.05
          ? ` (${minT.toFixed(1)}–${maxT.toFixed(1)}°C)`
          : '';
      items.push({
        label: 'Suhu 10m',
        value: `Rata-rata ${dash.temperature.avg10m.toFixed(1)}°C${rangePart}`,
        tone: 'amber',
      });
    }

    // Humidity, Dew Point & Wet Bulb
    if (dash.temperature.rh !== null || dash.temperature.dewPoint !== null) {
      const parts: string[] = [];
      if (dash.temperature.rh !== null) parts.push(`RH ${Math.round(dash.temperature.rh)}%`);
      if (dash.temperature.dewPoint !== null) parts.push(`TD ${dash.temperature.dewPoint.toFixed(1)}°C`);
      if (dash.temperature.wetBulb !== null) parts.push(`TW ${dash.temperature.wetBulb.toFixed(1)}°C`);
      items.push({
        label: 'Kelembapan',
        value: parts.join(' · '),
        tone: 'emerald',
      });
    }

    // Pressure summary + 10-min delta if available
    const liveTs = awsReadings.observedTimestampMs ?? Date.now();
    const p10 = awsHistory
      .filter(
        (h) =>
          h.pressureHpa !== null &&
          !Number.isNaN(h.pressureHpa) &&
          liveTs - h.ts <= 600_000 &&
          liveTs - h.ts >= -60_000,
      )
      .sort((a, b) => a.ts - b.ts);
    if (dash.pressure.qfe !== null || dash.pressure.qnh !== null) {
      const pParts: string[] = [];
      if (dash.pressure.qfe !== null) pParts.push(`QFE ${dash.pressure.qfe.toFixed(1)} hPa`);
      if (dash.pressure.qnh !== null) pParts.push(`QNH ${dash.pressure.qnh.toFixed(1)} hPa`);
      if (p10.length >= 2) {
        const dp = (p10[p10.length - 1].pressureHpa as number) - (p10[0].pressureHpa as number);
        if (Math.abs(dp) >= 0.05) {
          pParts.push(`Δ10m ${dp > 0 ? '+' : ''}${dp.toFixed(1)} hPa`);
        }
      } else if (dash.pressure.change3h !== null) {
        pParts.push(`Δ3j ${dash.pressure.change3h > 0 ? '+' : ''}${dash.pressure.change3h.toFixed(1)} hPa`);
      }
      items.push({
        label: 'Tekanan',
        value: pParts.join(' · '),
        tone: 'indigo',
      });
    }

    // Precipitation summary
    if (awsReadings.rainMm !== null) {
      const rr = awsReadings.rainMm;
      const cond =
        rr <= 0
          ? 'Tidak Hujan'
          : rr < 5
            ? 'Hujan Ringan'
            : rr <= 10
              ? 'Hujan Sedang'
              : 'Hujan Lebat';
      items.push({
        label: 'Hujan',
        value: `${rr.toFixed(1)} mm (${cond})`,
        tone: rr > 0 ? 'sky' : 'emerald',
      });
    }

    // Solar radiation
    if (dash.solar.radiation1mWm2 !== null) {
      items.push({
        label: 'Radiasi',
        value: `${dash.solar.radiation1mWm2.toFixed(1)} W/m²`,
        tone: 'amber',
      });
    }

    // Compact METAR wind/temp/QNH derived string
    const metarParts = [
      awsReadings.metarDerived?.wind,
      awsReadings.metarDerived?.ttTd,
      awsReadings.metarDerived?.qnh,
    ].filter(Boolean);
    if (metarParts.length > 0) {
      items.push({
        label: 'METAR',
        value: metarParts.join(' '),
        tone: 'emerald',
      });
    }

    return items.length > 0
      ? items
      : [{ label: 'Observasi', value: 'Data 10 menit terakhir belum tersedia' }];
  }, [awsReadings, awsHistory, windUnit]);

  const rawEntries = awsReadings?.rawRecord ? Object.entries(awsReadings.rawRecord) : [];

  return (
    <div className="flex flex-col gap-5">
      {/* Header & Controls Card */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden transition-colors">
        <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5 text-sm">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {awsReadings?.stationName || 'AWS Digital Tardamu'}
              </h2>
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  awsStatus === 'online' || (awsStatus === 'loading' && awsReadings)
                    ? 'bg-emerald-500 animate-pulse'
                    : awsStatus === 'loading'
                      ? 'bg-amber-500 animate-ping'
                      : awsStatus === 'offline'
                        ? 'bg-rose-500'
                        : 'bg-slate-400'
                }`}
                title={
                  awsStatus === 'online'
                    ? `Terhubung (${awsViaLabel})`
                    : awsStatus === 'loading'
                      ? 'Memuat data AWS...'
                      : awsStatus === 'offline'
                        ? 'Gagal terhubung'
                        : 'Menunggu data'
                }
                aria-label={
                  awsStatus === 'online' || (awsStatus === 'loading' && awsReadings)
                    ? 'Status AWS terhubung'
                    : awsStatus === 'loading'
                      ? 'Memuat data AWS'
                      : awsStatus === 'offline'
                        ? 'Status AWS terputus'
                        : 'Menunggu data AWS'
                }
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              <span>
                {awsReadings?.rawTime
                  ? `Observasi AWS: ${awsReadings.rawTime}`
                  : 'Observasi AWS: Belum dimuat'}
              </span>
              {awsReadings && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`font-sans font-semibold ${
                      freshness.level === 'fresh'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : freshness.level === 'stale'
                          ? 'text-amber-600 dark:text-amber-400'
                          : freshness.level === 'critical'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {freshness.label}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-xl text-xs font-semibold text-white bg-sky-600 hover:bg-sky-500 transition-all"
            >
              <RefreshCw
                className={`w-4 h-4 ${awsStatus === 'loading' ? 'animate-spin' : ''}`}
              />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => setConfigOpen((v) => !v)}
              aria-expanded={configOpen}
              aria-label="Setting"
              title="Setting"
              className={`h-9 w-9 inline-flex items-center justify-center rounded-xl border transition-colors ${
                configOpen
                  ? 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/30'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700 border-slate-200 dark:border-slate-700'
              }`}
            >
              <Settings className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            </button>
          </div>
        </div>

        {/* 10-Minute Important Observation Running Ticker */}
        <div
          className="border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/70 px-3 sm:px-4 py-2 flex items-center gap-3 overflow-hidden"
          role="region"
          aria-label="Rangkuman observasi AWS 10 menit terakhir"
        >
          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/30 text-[10.5px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span>Recap Observation</span>
          </div>

          <div
            className="aws-ticker-viewport relative flex-1 min-w-0 overflow-hidden"
            title="Arahkan kursor untuk menjeda teks berjalan"
          >
            <div className="aws-ticker-track items-center gap-6 pr-6">
              {[0, 1].map((dupIdx) => (
                <div
                  key={dupIdx}
                  aria-hidden={dupIdx === 1}
                  className="flex items-center gap-6 shrink-0"
                >
                  {tickerItems.map((item, idx) => (
                    <span
                      key={`${dupIdx}-${idx}`}
                      className="inline-flex items-center gap-1.5 text-xs whitespace-nowrap"
                    >
                      <span className="font-semibold text-slate-500 dark:text-slate-400">
                        {item.label}:
                      </span>
                      <span
                        className={`font-mono tabular-nums font-semibold ${
                          item.tone === 'sky'
                            ? 'text-sky-700 dark:text-sky-300'
                            : item.tone === 'emerald'
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : item.tone === 'amber'
                                ? 'text-amber-700 dark:text-amber-300'
                                : item.tone === 'rose'
                                  ? 'text-rose-700 dark:text-rose-300'
                                  : item.tone === 'indigo'
                                    ? 'text-indigo-700 dark:text-indigo-300'
                                    : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {item.value}
                      </span>
                      <span className="text-slate-300 dark:text-slate-700 pl-3" aria-hidden="true">
                        •
                      </span>
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Collapsible API, Refresh & Wind Unit Settings Drawer */}
        {configOpen && (
          <div className="px-4 sm:px-5 py-4 bg-slate-50/90 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 text-xs flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2.5 pb-3 border-b border-slate-200/80 dark:border-slate-800">
              <label className="h-9 inline-flex items-center gap-2 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoRefresh}
                  onChange={(e) => onToggleAutoRefresh(e.target.checked)}
                  className="w-3.5 h-3.5 rounded text-sky-600 border-slate-300 dark:border-slate-600 focus:ring-sky-500"
                />
                <span>Auto 15d</span>
              </label>

              <select
                value={windUnit}
                onChange={(e) => onChangeWindUnit(e.target.value as 'ms' | 'kt')}
                className="h-9 text-xs font-mono font-medium bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 outline-none focus:border-sky-500"
                title="Satuan asli kecepatan angin dari API AWS"
              >
                <option value="ms">Input Angin: m/s</option>
                <option value="kt">Input Angin: Knot</option>
              </select>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
              <div className="lg:col-span-5">
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Alamat Endpoint API AWS
                </label>
                <input
                  type="url"
                  value={apiInput}
                  onChange={(e) => setApiInput(e.target.value)}
                  className="w-full font-mono text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 focus:border-sky-500 outline-none"
                />
              </div>

              <div className="lg:col-span-4">
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  URL Google Apps Script Proxy{' '}
                  <span className="font-normal text-slate-400">(Opsional)</span>
                </label>
                <input
                  type="url"
                  value={proxyInput}
                  onChange={(e) => setProxyInput(e.target.value)}
                  placeholder="Kosongkan untuk Server Proxy otomatis"
                  className="w-full font-mono text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 focus:border-sky-500 outline-none"
                />
              </div>

              <div className="lg:col-span-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSaveConfig(apiInput.trim(), proxyInput.trim())}
                  className="flex-1 px-3 py-2 rounded-xl font-semibold text-white bg-sky-600 hover:bg-sky-500 transition-colors"
                >
                  Simpan
                </button>
                <button
                  type="button"
                  onClick={handleCopyGasProxy}
                  className="px-3 py-2 rounded-xl font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 transition-colors shrink-0"
                >
                  Salin Script Proxy
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 3-Column Operational AWS Dashboard Grid (matches reference layout & data sections) */}
      <AwsDashboardGrid
        awsReadings={awsReadings}
        awsHistory={awsHistory}
        windUnit={windUnit}
      />

      {/* 24-Hour Recharts Trend Visualization */}
      <AwsTrendChart awsHistory={awsHistory} />

      {/* Sparkline History Trends */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5">
        <div className="flex items-center justify-between gap-2 mb-3.5">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Tren Pembacaan Terkini
            </h3>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {awsHistory.length} titik observasi tersimpan
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <SparklineTrendCard
            title="Tekanan Udara (hPa)"
            unit="hPa"
            values={pressureSeries.map((p) => p.v)}
            labels={pressureSeries.map((p) => p.l)}
            strokeColor="#6366f1"
          />
          <SparklineTrendCard
            title="Suhu Udara (°C)"
            unit="°C"
            values={tempSeries.map((p) => p.v)}
            labels={tempSeries.map((p) => p.l)}
            strokeColor="#f59e0b"
          />
          <SparklineTrendCard
            title="Kecepatan Angin (KT)"
            unit="KT"
            values={windSeries.map((p) => p.v)}
            labels={windSeries.map((p) => p.l)}
            strokeColor="#0ea5e9"
          />
        </div>
      </section>

      {/* All Raw Sensor Fields & JSON Inspector */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
        <details className="group">
          <summary className="flex items-center justify-between cursor-pointer select-none">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Semua Parameter Sensor &amp; Raw JSON API
              </span>
              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                ·
              </span>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {rawEntries.length} field
              </span>
            </div>
            <ChevronDown className="w-4 h-4 text-slate-400 transition-transform duration-200 group-open:rotate-180" />
          </summary>

          <div className="mt-4 flex flex-col gap-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
              {rawEntries.map(([k, val]) => {
                const displayVal =
                  val === null || val === undefined || val === ''
                    ? '-'
                    : typeof val === 'object'
                      ? JSON.stringify(val)
                      : String(val);
                return (
                  <div
                    key={k}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                  >
                    <div className="text-[10px] font-mono text-slate-400 truncate" title={k}>
                      {k}
                    </div>
                    <div
                      className="font-mono font-semibold text-slate-800 dark:text-slate-200 mt-0.5 truncate"
                      title={displayVal}
                    >
                      {displayVal}
                    </div>
                  </div>
                );
              })}
            </div>
            <pre className="p-3.5 rounded-xl bg-slate-900 dark:bg-slate-950 text-emerald-300 font-mono text-[11px] max-h-64 overflow-auto leading-relaxed">
              {awsReadings?.rawJson
                ? JSON.stringify(awsReadings.rawJson, null, 2)
                : 'Belum ada respons JSON.'}
            </pre>
          </div>
        </details>
      </section>
    </div>
  );
};
