import { DEFAULT_AWS_API_URL } from '../data/stationData';
import type { AwsParsedReadings } from '../types/qam';

export function unwrapAwsRecord(rawJson: unknown): Record<string, unknown> | null {
  if (!rawJson || typeof rawJson !== 'object') return null;
  if (Array.isArray(rawJson)) {
    return (rawJson[0] as Record<string, unknown>) || null;
  }
  const obj = rawJson as Record<string, unknown>;
  if (obj.data && typeof obj.data === 'object') {
    return Array.isArray(obj.data)
      ? ((obj.data[0] as Record<string, unknown>) || null)
      : (obj.data as Record<string, unknown>);
  }
  if (obj.result && typeof obj.result === 'object') {
    return Array.isArray(obj.result)
      ? ((obj.result[0] as Record<string, unknown>) || null)
      : (obj.result as Record<string, unknown>);
  }
  return obj;
}

function pickNumericField(obj: Record<string, unknown>, keys: string[]): number | null {
  const lowerMap: Record<string, unknown> = {};
  Object.keys(obj).forEach((k) => {
    lowerMap[k.toLowerCase()] = obj[k];
  });
  for (const key of keys) {
    const raw = lowerMap[key.toLowerCase()];
    if (
      raw !== undefined &&
      raw !== null &&
      raw !== '' &&
      raw !== '-' &&
      raw !== '9999' &&
      raw !== '-999'
    ) {
      const num = parseFloat(String(raw).replace(',', '.'));
      if (!isNaN(num) && num !== 9999 && num !== -999 && num !== -9999) return num;
    }
  }
  return null;
}

function pickStringField(obj: Record<string, unknown>, keys: string[]): string {
  const lowerMap: Record<string, unknown> = {};
  Object.keys(obj).forEach((k) => {
    lowerMap[k.toLowerCase()] = obj[k];
  });
  for (const key of keys) {
    const raw = lowerMap[key.toLowerCase()];
    if (raw !== undefined && raw !== null && String(raw).trim() !== '') {
      return String(raw).trim();
    }
  }
  return '';
}

export function degreeToCardinalIndo(deg: number | null): string {
  if (deg === null || isNaN(deg)) return '-';
  const dirs = [
    'Utara (N)',
    'Utara Timur Laut (NNE)',
    'Timur Laut (NE)',
    'Timur Timur Laut (ENE)',
    'Timur (E)',
    'Timur Tenggara (ESE)',
    'Tenggara (SE)',
    'Selatan Tenggara (SSE)',
    'Selatan (S)',
    'Selatan Barat Daya (SSW)',
    'Barat Daya (SW)',
    'Barat Barat Daya (WSW)',
    'Barat (W)',
    'Barat Barat Laut (WNW)',
    'Barat Laut (NW)',
    'Utara Barat Laut (NNW)',
  ];
  const idx = Math.round((((deg % 360) + 360) % 360) / 22.5) % 16;
  return dirs[idx];
}

export function computeMagnusDewPoint(tempC: number | null, rhPct: number | null): number | null {
  if (tempC === null || rhPct === null || rhPct <= 0) return null;
  const rhClamped = Math.min(100, Math.max(1, rhPct));
  const a = 17.625;
  const b = 243.04;
  const alpha = Math.log(rhClamped / 100) + (a * tempC) / (b + tempC);
  return (b * alpha) / (a - alpha);
}

export function parseAwsTimestampMs(rawTime: string): number | null {
  if (!rawTime) return null;
  // Normalize "YYYY-MM-DD HH:mm:ss" -> assume UTC or local ISO
  const cleaned = rawTime.trim();
  const isoCandidate = cleaned.includes('T') ? cleaned : cleaned.replace(' ', 'T');
  // BMKG AWS timestamps are typically UTC unless timezone offset is already specified
  const withZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(isoCandidate) ? isoCandidate : `${isoCandidate}Z`;
  const parsed = Date.parse(withZone);
  if (!isNaN(parsed)) return parsed;
  const fallback = Date.parse(cleaned);
  return isNaN(fallback) ? null : fallback;
}

export function getAwsFreshnessInfo(observedTimestampMs: number | null): {
  label: string;
  level: 'fresh' | 'stale' | 'critical' | 'unknown';
  ageMinutes: number | null;
} {
  if (!observedTimestampMs) {
    return { label: 'Waktu tidak diketahui', level: 'unknown', ageMinutes: null };
  }
  const diffMs = Date.now() - observedTimestampMs;
  const ageMinutes = Math.max(0, Math.round(diffMs / 60000));

  if (ageMinutes < 1) {
    return { label: 'Live', level: 'fresh', ageMinutes };
  }
  if (ageMinutes <= 15) {
    return { label: `${ageMinutes} delay`, level: 'fresh', ageMinutes };
  }
  if (ageMinutes <= 30) {
    return { label: `${ageMinutes} high delay`, level: 'stale', ageMinutes };
  }
  const hrs = Math.floor(ageMinutes / 60);
  const mins = ageMinutes % 60;
  const ageText = hrs > 0 ? `${hrs}j ${mins}m lalu` : `${ageMinutes} mnt lalu`;
  return { label: `${ageText} (Late)`, level: 'critical', ageMinutes };
}

export interface WindStatTriple {
  dir: number | null;
  speedKt: number | null;
}

export interface WindWindowSummary {
  avg: WindStatTriple;
  max: WindStatTriple;
  min: WindStatTriple;
  sampleCount: number;
  source: 'api' | 'history' | 'live' | 'empty';
}

export interface WindStatsSummary {
  oneMin: WindWindowSummary;
  tenMin: WindWindowSummary;
}

function circularMeanDeg(dirs: number[]): number | null {
  if (dirs.length === 0) return null;
  let sinSum = 0;
  let cosSum = 0;
  for (const d of dirs) {
    const rad = (d * Math.PI) / 180;
    sinSum += Math.sin(rad);
    cosSum += Math.cos(rad);
  }
  if (Math.abs(sinSum) < 1e-9 && Math.abs(cosSum) < 1e-9) return null;
  const meanRad = Math.atan2(sinSum / dirs.length, cosSum / dirs.length);
  const deg = (meanRad * 180) / Math.PI;
  return ((Math.round(deg) % 360) + 360) % 360;
}

function extractApiWindow(
  rec: Record<string, unknown> | undefined,
  windUnit: 'ms' | 'kt',
  keys: {
    avgSpeed: string[];
    maxSpeed: string[];
    minSpeed: string[];
    avgDir: string[];
    maxDir: string[];
    minDir: string[];
  },
): WindWindowSummary | null {
  if (!rec) return null;
  const toKt = (v: number | null) =>
    v === null ? null : windUnit === 'ms' ? v * 1.943844 : v;

  const avgSpeed = toKt(pickNumericField(rec, keys.avgSpeed));
  const maxSpeed = toKt(pickNumericField(rec, keys.maxSpeed));
  const minSpeed = toKt(pickNumericField(rec, keys.minSpeed));
  const avgDir = pickNumericField(rec, keys.avgDir);
  const maxDir = pickNumericField(rec, keys.maxDir);
  const minDir = pickNumericField(rec, keys.minDir);

  const hasAny =
    avgSpeed !== null ||
    maxSpeed !== null ||
    minSpeed !== null ||
    avgDir !== null ||
    maxDir !== null ||
    minDir !== null;

  if (!hasAny) return null;

  const normDir = (d: number | null) =>
    d === null ? null : ((Math.round(d) % 360) + 360) % 360;

  return {
    avg: { dir: normDir(avgDir), speedKt: avgSpeed },
    max: { dir: normDir(maxDir ?? avgDir), speedKt: maxSpeed },
    min: { dir: normDir(minDir ?? avgDir), speedKt: minSpeed },
    sampleCount: 1,
    source: 'api',
  };
}

interface WindSample {
  ts: number;
  speedKt: number;
  dir: number | null;
}

function summarizeWindSamples(
  samples: WindSample[],
  apiGustKt: number | null,
  apiGustDir: number | null,
  source: 'history' | 'live',
): WindWindowSummary {
  if (samples.length === 0) {
    return {
      avg: { dir: null, speedKt: null },
      max: { dir: null, speedKt: null },
      min: { dir: null, speedKt: null },
      sampleCount: 0,
      source: 'empty',
    };
  }

  let speedSum = 0;
  let maxSample = samples[0];
  let minSample = samples[0];
  const validDirs: number[] = [];

  for (const s of samples) {
    speedSum += s.speedKt;
    if (s.speedKt >= maxSample.speedKt) maxSample = s;
    if (s.speedKt <= minSample.speedKt) minSample = s;
    if (s.dir !== null && !Number.isNaN(s.dir)) validDirs.push(s.dir);
  }

  const avgSpeedKt = speedSum / samples.length;
  const avgDir = circularMeanDeg(validDirs);
  const normDir = (d: number | null) =>
    d === null ? null : ((Math.round(d) % 360) + 360) % 360;

  const useApiGust = apiGustKt !== null && apiGustKt > maxSample.speedKt;

  return {
    avg: { dir: avgDir, speedKt: avgSpeedKt },
    max: {
      dir: normDir(useApiGust ? apiGustDir ?? maxSample.dir ?? avgDir : maxSample.dir ?? avgDir),
      speedKt: useApiGust ? apiGustKt : maxSample.speedKt,
    },
    min: {
      dir: normDir(minSample.dir ?? avgDir),
      speedKt: minSample.speedKt,
    },
    sampleCount: samples.length,
    source,
  };
}

export function computeWindStatsSummary(
  awsReadings: AwsParsedReadings | null,
  awsHistory: Array<{ ts: number; windKt: number | null; windDir?: number | null }>,
  windUnit: 'ms' | 'kt',
): WindStatsSummary {
  const rec = awsReadings?.rawRecord;

  const apiOneMin = extractApiWindow(rec, windUnit, {
    avgSpeed: ['ws_1m_avg', 'ws_1min_avg', 'ws1m_avg', 'ws1min', 'windspeed_1m', 'ff_1m_avg', 'ws_1m'],
    maxSpeed: ['ws_1m_max', 'ws_1min_max', 'ws1m_max', 'ff_1m_max', 'gust_1m', 'ws1m_gust'],
    minSpeed: ['ws_1m_min', 'ws_1min_min', 'ws1m_min', 'ff_1m_min'],
    avgDir: ['wd_1m_avg', 'wd_1min_avg', 'wd1m_avg', 'wd1min', 'winddir_1m', 'dd_1m_avg', 'wd_1m'],
    maxDir: ['wd_1m_max', 'wd_1min_max', 'wd1m_max', 'dd_1m_max'],
    minDir: ['wd_1m_min', 'wd_1min_min', 'wd1m_min', 'dd_1m_min'],
  });

  const apiTenMin = extractApiWindow(rec, windUnit, {
    avgSpeed: ['ws_10m_avg', 'ws_10min_avg', 'ws10m_avg', 'ws10min', 'windspeed_10m', 'ff_10m_avg', 'ws_10m'],
    maxSpeed: ['ws_10m_max', 'ws_10min_max', 'ws10m_max', 'ff_10m_max', 'gust_10m', 'ws10m_gust'],
    minSpeed: ['ws_10m_min', 'ws_10min_min', 'ws10m_min', 'ff_10m_min'],
    avgDir: ['wd_10m_avg', 'wd_10min_avg', 'wd10m_avg', 'wd10min', 'winddir_10m', 'dd_10m_avg', 'wd_10m'],
    maxDir: ['wd_10m_max', 'wd_10min_max', 'wd10m_max', 'dd_10m_max'],
    minDir: ['wd_10m_min', 'wd_10min_min', 'wd10m_min', 'dd_10m_min'],
  });

  const samples: WindSample[] = [];
  for (const pt of awsHistory) {
    if (pt.windKt !== null && pt.windKt !== undefined && !Number.isNaN(pt.windKt)) {
      samples.push({
        ts: pt.ts,
        speedKt: pt.windKt,
        dir:
          pt.windDir !== undefined && pt.windDir !== null && !Number.isNaN(pt.windDir)
            ? pt.windDir
            : null,
      });
    }
  }

  const liveTs = awsReadings?.observedTimestampMs ?? Date.now();
  if (awsReadings && awsReadings.windKt !== null && !Number.isNaN(awsReadings.windKt)) {
    const hasDuplicate = samples.some((s) => Math.abs(s.ts - liveTs) < 20_000);
    if (!hasDuplicate) {
      samples.push({
        ts: liveTs,
        speedKt: awsReadings.windKt,
        dir: awsReadings.windDir,
      });
    }
  }

  const refTs = samples.reduce((max, s) => (s.ts > max ? s.ts : max), 0);

  const oneMinSamples = samples.filter(
    (s) => refTs - s.ts <= 90_000 && refTs - s.ts >= -60_000,
  );
  const tenMinSamples = samples.filter(
    (s) => refTs - s.ts <= 600_000 && refTs - s.ts >= -60_000,
  );

  const liveFallback: WindSample[] =
    awsReadings && awsReadings.windKt !== null
      ? [{ ts: liveTs, speedKt: awsReadings.windKt, dir: awsReadings.windDir }]
      : [];

  const resolvedOneMin =
    apiOneMin ??
    (oneMinSamples.length > 0
      ? summarizeWindSamples(
          oneMinSamples,
          null,
          null,
          oneMinSamples.length > 1 ? 'history' : 'live',
        )
      : summarizeWindSamples(liveFallback, null, null, 'live'));

  const resolvedTenMin =
    apiTenMin ??
    (tenMinSamples.length > 0
      ? summarizeWindSamples(
          tenMinSamples,
          awsReadings?.windGustKt ?? null,
          awsReadings?.windDir ?? null,
          tenMinSamples.length > 1 ? 'history' : 'live',
        )
      : summarizeWindSamples(
          liveFallback,
          awsReadings?.windGustKt ?? null,
          awsReadings?.windDir ?? null,
          'live',
        ));

  return {
    oneMin: resolvedOneMin,
    tenMin: resolvedTenMin,
  };
}

/**
 * Stull (2011) empirical wet-bulb temperature approximation (°C).
 */
export function computeWetBulbC(tempC: number | null, rhPct: number | null): number | null {
  if (tempC === null || rhPct === null || Number.isNaN(tempC) || Number.isNaN(rhPct)) {
    return null;
  }
  const T = tempC;
  const RH = Math.min(100, Math.max(1, rhPct));
  return (
    T * Math.atan(0.151977 * Math.sqrt(RH + 8.313659)) +
    Math.atan(T + RH) -
    Math.atan(RH - 1.676331) +
    0.00391838 * Math.pow(RH, 1.5) * Math.atan(0.023101 * RH) -
    4.686035
  );
}

export interface AwsDashboardMetrics {
  pressure: {
    tendency: number | null;
    qff: number | null;
    qfe: number | null;
    qnh: number | null;
    change3h: number | null;
    range3h: string;
    change24h: number | null;
    range24h: string;
    chart3h: Array<{ ts: number; val: number }>;
    chart3hTime: string;
  };
  temperature: {
    avg1m: number | null;
    avg10m: number | null;
    max10m: number | null;
    min10m: number | null;
    max24h: number | null;
    avg24h: number | null;
    min24h: number | null;
    rh: number | null;
    dewPoint: number | null;
    wetBulb: number | null;
  };
  precipitation: {
    total1h: number | null;
    total3h: number | null;
    total6h: number | null;
    total24h: number | null;
    note1h: string;
    note3h: string;
    note6h: string;
    note24h: string;
  };
  solar: {
    sunshineHours: number | null;
    radiation1mWm2: number | null;
  };
  evaporation: {
    total24h: number | null;
    initialWaterLevel: number | null;
    waterLevel: number | null;
    waterTempAvg1m: number | null;
    waterTempMax24h: number | null;
    waterTempMin24h: number | null;
    windEvapAvg1mMs: number | null;
    windEvapTotal24hKmDay: number | null;
  };
}

function fmtUtcHm(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

function avgOf(vals: number[]): number | null {
  if (vals.length === 0) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

function minOf(vals: number[]): number | null {
  if (vals.length === 0) return null;
  return Math.min(...vals);
}

function maxOf(vals: number[]): number | null {
  if (vals.length === 0) return null;
  return Math.max(...vals);
}

interface RainWindowResult {
  total: number | null;
  source: 'api' | 'computed' | 'daily' | 'insufficient';
  note: string;
}

function isSeriesCumulative(sorted: Array<{ ts: number; rainMm: number }>): boolean {
  if (sorted.length < 2) return true;
  let drops = 0;
  let dropsToNearZero = 0;
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1].rainMm;
    const curr = sorted[i].rainMm;
    if (curr + 1e-6 < prev) {
      drops += 1;
      if (curr <= 0.5) dropsToNearZero += 1;
    }
  }
  // A cumulative daily gauge drops rarely (typically once at 00 UTC back to ~0)
  return drops === 0 || (drops <= 2 && dropsToNearZero === drops);
}

function computeWindowRainfall(
  points: Array<{ ts: number; rainMm: number | null }>,
  refTs: number,
  windowMs: number,
  currentRain: number | null,
  windowLabel: string,
  is24h: boolean,
): RainWindowResult {
  const valid = points
    .filter((p): p is { ts: number; rainMm: number } => p.rainMm !== null && !Number.isNaN(p.rainMm))
    .sort((a, b) => a.ts - b.ts);

  if (valid.length === 0) {
    if (currentRain === 0) {
      return { total: 0, source: 'daily', note: 'Tidak ada hujan tercatat (0.0 mm)' };
    }
    if (is24h && currentRain !== null) {
      return { total: currentRain, source: 'daily', note: 'Total kumulatif API AWS saat ini' };
    }
    return {
      total: null,
      source: 'insufficient',
      note: `Menunggu riwayat data AWS untuk menghitung total ${windowLabel}`,
    };
  }

  const cumulative = isSeriesCumulative(valid);
  const windowStart = refTs - windowMs;
  const inWin = valid.filter((p) => p.ts > windowStart && p.ts <= refTs + 60_000);
  const beforeWin = valid.filter((p) => p.ts <= windowStart);
  const baseline = beforeWin.length > 0 ? beforeWin[beforeWin.length - 1] : null;
  const latestVal = valid[valid.length - 1].rainMm;

  // If latest cumulative counter is 0 and no rain occurred inside the window
  if (cumulative && latestVal === 0 && inWin.every((p) => p.rainMm === 0)) {
    return { total: 0, source: 'computed', note: `Tidak ada hujan dalam ${windowLabel}` };
  }

  if (!cumulative) {
    // Per-interval gauge: sum directly inside the window
    const sum = inWin.reduce((acc, p) => acc + Math.max(0, p.rainMm), 0);
    return {
      total: sum,
      source: 'computed',
      note: `Akumulasi ${inWin.length} sampel interval dalam ${windowLabel}`,
    };
  }

  // Cumulative gauge (e.g. BMKG AWS daily tipping bucket counter)
  if (baseline) {
    // Exact delta across [baseline, ...inWin] handling potential daily reset to 0
    const seq = [baseline, ...inWin];
    let total = 0;
    for (let i = 1; i < seq.length; i++) {
      const prev = seq[i - 1].rainMm;
      const curr = seq[i].rainMm;
      if (curr >= prev) {
        total += curr - prev;
      } else {
        // Counter reset (e.g., 00:00 UTC)
        total += Math.max(0, curr);
      }
    }
    return {
      total,
      source: 'computed',
      note: `Selisih kumulatif riwayat AWS selama ${windowLabel} (${seq.length} sampel)`,
    };
  }

  // No baseline point before windowStart yet
  if (is24h) {
    return {
      total: latestVal,
      source: 'daily',
      note: 'Nilai kumulatif terbaru dari sensor hujan AWS',
    };
  }

  // Shorter window (1h / 3h / 6h) without baseline before windowStart:
  // Do NOT falsely copy the daily total (e.g. 10.0 mm) into 1h/3h/6h.
  const firstInWin = inWin[0];
  const lastInWin = inWin[inWin.length - 1];
  const spanMs = firstInWin && lastInWin ? lastInWin.ts - firstInWin.ts : 0;

  if (inWin.length >= 2 && spanMs >= windowMs * 0.75) {
    let total = 0;
    for (let i = 1; i < inWin.length; i++) {
      const prev = inWin[i - 1].rainMm;
      const curr = inWin[i].rainMm;
      total += curr >= prev ? curr - prev : Math.max(0, curr);
    }
    return {
      total,
      source: 'computed',
      note: `Dihitung dari ${inWin.length} sampel terakhir (${Math.round(spanMs / 60000)} mnt)`,
    };
  }

  return {
    total: null,
    source: 'insufficient',
    note: `Riwayat AWS belum mencakup ${windowLabel} penuh (data kumulatif API tidak memiliki field ${windowLabel})`,
  };
}

export function computeAwsDashboardMetrics(
  awsReadings: AwsParsedReadings | null,
  awsHistory: Array<{
    ts: number;
    pressureHpa: number | null;
    qnhEstHpa: number | null;
    tempC: number | null;
    windKt: number | null;
    rainMm: number | null;
    solarWm2?: number | null;
  }>,
  windUnit: 'ms' | 'kt',
): AwsDashboardMetrics {
  const rec = awsReadings?.rawRecord ?? {};
  const sorted = [...awsHistory].sort((a, b) => a.ts - b.ts);
  const liveTs = awsReadings?.observedTimestampMs ?? Date.now();
  const refTs = sorted.length > 0 ? Math.max(sorted[sorted.length - 1].ts, liveTs) : liveTs;

  const pickOrNull = (keys: string[]) => pickNumericField(rec, keys);

  // ---- PRESSURE ----
  const pFE = pickOrNull(['qfe', 'pressure_qfe', 'pa_qfe']) ?? awsReadings?.pressureHpa ?? null;
  const pNH = pickOrNull(['qnh', 'pressure_qnh', 'pa_qnh']) ?? awsReadings?.qnhEstHpa ?? null;
  const pFF = pickOrNull(['qff', 'pressure_qff', 'pa_qff', 'mslp', 'pressure_msl']);
  const pTendency =
    pickOrNull(['pressure_tendency', 'p_tendency', 'tendency', 'pressure_avg', 'pressure']) ?? pFE;

  const pSeries = sorted
    .filter((p) => p.pressureHpa !== null && !Number.isNaN(p.pressureHpa))
    .map((p) => ({ ts: p.ts, val: p.pressureHpa as number }));

  if (
    awsReadings?.pressureHpa !== null &&
    awsReadings?.pressureHpa !== undefined &&
    !pSeries.some((p) => Math.abs(p.ts - liveTs) < 20_000)
  ) {
    pSeries.push({ ts: liveTs, val: awsReadings.pressureHpa });
    pSeries.sort((a, b) => a.ts - b.ts);
  }

  const p3h = pSeries.filter((p) => refTs - p.ts <= 3 * 3600_000);
  const p24h = pSeries.filter((p) => refTs - p.ts <= 24 * 3600_000);

  const apiChg3h = pickOrNull(['pressure_change_3h', 'dp_3h', 'p_change_3h', 'bar_change_3h']);
  const apiChg24h = pickOrNull(['pressure_change_24h', 'dp_24h', 'p_change_24h', 'bar_change_24h']);

  const change3h =
    apiChg3h ?? (p3h.length >= 2 ? p3h[p3h.length - 1].val - p3h[0].val : null);
  const change24h =
    apiChg24h ?? (p24h.length >= 2 ? p24h[p24h.length - 1].val - p24h[0].val : null);

  const range3h =
    p3h.length >= 2
      ? `${fmtUtcHm(p3h[0].ts)}-${fmtUtcHm(p3h[p3h.length - 1].ts)}`
      : `${fmtUtcHm(refTs - 3 * 3600_000)}-${fmtUtcHm(refTs)}`;
  const range24h =
    p24h.length >= 2
      ? `${fmtUtcHm(p24h[0].ts)}-${fmtUtcHm(p24h[p24h.length - 1].ts)}`
      : `${fmtUtcHm(refTs - 24 * 3600_000)}-${fmtUtcHm(refTs)}`;

  // ---- TEMPERATURE ----
  const tSeries = sorted
    .filter((p) => p.tempC !== null && !Number.isNaN(p.tempC))
    .map((p) => ({ ts: p.ts, val: p.tempC as number }));

  if (
    awsReadings?.tempC !== null &&
    awsReadings?.tempC !== undefined &&
    !tSeries.some((p) => Math.abs(p.ts - liveTs) < 20_000)
  ) {
    tSeries.push({ ts: liveTs, val: awsReadings.tempC });
  }

  const t1mVals = tSeries.filter((p) => refTs - p.ts <= 90_000).map((p) => p.val);
  const t10mVals = tSeries.filter((p) => refTs - p.ts <= 600_000).map((p) => p.val);
  const t24hVals = tSeries.filter((p) => refTs - p.ts <= 24 * 3600_000).map((p) => p.val);

  const liveTemp = awsReadings?.tempC ?? null;
  const rh = awsReadings?.rhPct ?? null;
  const dewPoint = awsReadings?.dewPointC ?? null;
  const wetBulb =
    pickOrNull(['wetbulb', 'wet_bulb', 'tw', 'twb']) ?? computeWetBulbC(liveTemp, rh);

  const avg1m = pickOrNull(['temp_1m_avg', 'ta_1m_avg', 'temp_avg_1m']) ?? avgOf(t1mVals) ?? liveTemp;
  const avg10m =
    pickOrNull(['temp_10m_avg', 'ta_10m_avg', 'temp_avg_10m']) ?? avgOf(t10mVals) ?? liveTemp;
  const max10m =
    pickOrNull(['temp_10m_max', 'ta_10m_max', 'temp_max_10m']) ?? maxOf(t10mVals) ?? liveTemp;
  const min10m =
    pickOrNull(['temp_10m_min', 'ta_10m_min', 'temp_min_10m']) ?? minOf(t10mVals) ?? liveTemp;
  const max24h =
    pickOrNull(['temp_24h_max', 'ta_24h_max', 'temp_max_24h', 'temp_max', 'ta_max']) ??
    maxOf(t24hVals) ??
    liveTemp;
  const avg24h =
    pickOrNull(['temp_24h_avg', 'ta_24h_avg', 'temp_avg_24h']) ?? avgOf(t24hVals) ?? liveTemp;
  const min24h =
    pickOrNull(['temp_24h_min', 'ta_24h_min', 'temp_min_24h', 'temp_min', 'ta_min']) ??
    minOf(t24hVals) ??
    liveTemp;

  // ---- PRECIPITATION ----
  const currentRain = awsReadings?.rainMm ?? null;
  const rainSeries: Array<{ ts: number; rainMm: number | null }> = [...sorted];
  if (
    currentRain !== null &&
    !rainSeries.some((p) => Math.abs(p.ts - liveTs) < 20_000)
  ) {
    rainSeries.push({ ts: liveTs, rainMm: currentRain });
    rainSeries.sort((a, b) => a.ts - b.ts);
  }

  const resolveRain = (
    keys: string[],
    windowMs: number,
    windowLabel: string,
    is24h: boolean,
  ): RainWindowResult => {
    const apiVal = pickOrNull(keys);
    if (apiVal !== null) {
      return {
        total: apiVal,
        source: 'api',
        note: `Data langsung dari API AWS (${windowLabel})`,
      };
    }
    return computeWindowRainfall(rainSeries, refTs, windowMs, currentRain, windowLabel, is24h);
  };

  const r1h = resolveRain(
    ['rain_1h', 'rr_1h', 'precip_1h', 'rain_1hr', 'rr1h', 'ch_1j', 'ch_1h', 'rf_1h', 'total_precip_1h', 'rr_1'],
    3600_000,
    '1 jam',
    false,
  );
  const r3h = resolveRain(
    ['rain_3h', 'rr_3h', 'precip_3h', 'rain_3hr', 'rr3h', 'ch_3j', 'ch_3h', 'rf_3h', 'total_precip_3h', 'rr_3'],
    3 * 3600_000,
    '3 jam',
    false,
  );
  const r6h = resolveRain(
    ['rain_6h', 'rr_6h', 'precip_6h', 'rain_6hr', 'rr6h', 'ch_6j', 'ch_6h', 'rf_6h', 'total_precip_6h', 'rr_6'],
    6 * 3600_000,
    '6 jam',
    false,
  );
  const r24h = resolveRain(
    ['rain_24h', 'rr_24h', 'precip_24h', 'rain_24hr', 'rr24h', 'rain_total', 'ch_24j', 'ch_24h', 'rf_24h', 'total_precip_24h', 'rr_24'],
    24 * 3600_000,
    '24 jam',
    true,
  );

  // ---- SOLAR RADIATION ----
  const apiSunshine = pickOrNull([
    'sunshine',
    'sunshine_duration',
    'sd',
    'ss',
    'lama_penyinaran',
    'solar_duration',
  ]);

  // Estimate sunshine hours from WMO threshold (>=120 W/m²) across real recorded history points
  let computedSunshineHours: number | null = null;
  const solarPts = sorted.filter(
    (p) =>
      p.solarWm2 !== undefined &&
      p.solarWm2 !== null &&
      !Number.isNaN(p.solarWm2) &&
      refTs - p.ts <= 24 * 3600_000,
  );
  if (solarPts.length >= 2) {
    let brightMs = 0;
    for (let i = 1; i < solarPts.length; i++) {
      const dt = Math.min(solarPts[i].ts - solarPts[i - 1].ts, 30 * 60_000);
      if (dt > 0 && (solarPts[i].solarWm2 as number) >= 120) {
        brightMs += dt;
      }
    }
    computedSunshineHours = brightMs / 3600_000;
  }

  const radiation1mWm2 =
    pickOrNull(['sr_1m_avg', 'solrad_1m', 'rad_1m', 'radiation_1m']) ?? awsReadings?.solarWm2 ?? null;

  // ---- EVAPORATION ----
  const evapTotal24h = pickOrNull([
    'evap',
    'evaporation',
    'evap_24h',
    'penguapan',
    'total_evaporation',
    'ep_24h',
  ]);
  const initialWaterLevel = pickOrNull([
    'initial_water_level',
    'wl_init',
    'water_level_init',
    'wl_awal',
    'init_wl',
  ]);
  const waterLevel =
    pickOrNull(['waterlevel', 'water_level', 'wl', 'pancilevel']) ?? awsReadings?.waterLevel ?? null;
  const waterTempAvg1m = pickOrNull([
    'water_temp',
    'watertemp',
    'wt',
    'wt_avg',
    'wt_1m_avg',
    'temp_air_panci',
    'suhu_air',
  ]);
  const waterTempMax24h = pickOrNull(['water_temp_max', 'wt_max', 'wt_24h_max']);
  const waterTempMin24h = pickOrNull(['water_temp_min', 'wt_min', 'wt_24h_min']);

  const apiEvapWind = pickOrNull(['wind_evap', 'evap_wind', 'ws_evap', 'wind_evap_1m']);
  const windEvapMsFromApi =
    apiEvapWind !== null ? (windUnit === 'ms' ? apiEvapWind : apiEvapWind / 1.943844) : null;

  const wind24hMs = sorted
    .filter((p) => p.windKt !== null && !Number.isNaN(p.windKt) && refTs - p.ts <= 24 * 3600_000)
    .map((p) => (p.windKt as number) / 1.943844);

  const avgWind24hMs = avgOf(wind24hMs);
  const apiWindTotal24h = pickOrNull(['wind_run', 'wind_evap_24h', 'wind_total_24h', 'ws_run']);

  return {
    pressure: {
      tendency: pTendency,
      qff: pFF,
      qfe: pFE,
      qnh: pNH,
      change3h,
      range3h,
      change24h,
      range24h,
      chart3h: p3h,
      chart3hTime: p3h.length > 0 ? fmtUtcHm(p3h[p3h.length - 1].ts) : fmtUtcHm(refTs),
    },
    temperature: {
      avg1m,
      avg10m,
      max10m,
      min10m,
      max24h,
      avg24h,
      min24h,
      rh,
      dewPoint,
      wetBulb,
    },
    precipitation: {
      total1h: r1h.total,
      total3h: r3h.total,
      total6h: r6h.total,
      total24h: r24h.total,
      note1h: r1h.note,
      note3h: r3h.note,
      note6h: r6h.note,
      note24h: r24h.note,
    },
    solar: {
      sunshineHours: apiSunshine ?? computedSunshineHours,
      radiation1mWm2,
    },
    evaporation: {
      total24h: evapTotal24h,
      initialWaterLevel,
      waterLevel,
      waterTempAvg1m,
      waterTempMax24h,
      waterTempMin24h,
      windEvapAvg1mMs: windEvapMsFromApi ?? awsReadings?.windMs ?? null,
      windEvapTotal24hKmDay:
        apiWindTotal24h ?? (avgWind24hMs !== null ? avgWind24hMs * 86.4 : null),
    },
  };
}

export function parseAwsPayload(
  rawJson: unknown,
  windUnit: 'ms' | 'kt',
  qfeOffsetVal: number,
): AwsParsedReadings | null {
  const rec = unwrapAwsRecord(rawJson);
  if (!rec) return null;

  const stationId = pickStringField(rec, ['idaws', 'station_id', 'id_stasiun', 'id']);
  const stationName =
    pickStringField(rec, ['nama_stasiun', 'station_name', 'name', 'stasiun', 'lokasi']) ||
    (stationId === '5000000068' ? 'AWS Digi Tardamu Sabu' : 'AWS Digital Tardamu');

  const rawTime = pickStringField(rec, [
    'tanggal',
    'waktu',
    'datetime',
    'date',
    'time',
    'timestamp',
    'created_at',
    'tgl',
  ]);
  const observedTimestampMs = parseAwsTimestampMs(rawTime);

  const windRaw = pickNumericField(rec, [
    'windspeed',
    'ws',
    'ff',
    'wind_speed',
    'kecepatan_angin',
    'ws_avg',
  ]);
  const windGustRaw = pickNumericField(rec, ['ws_max', 'windgust', 'gust', 'ff_max']);
  const windDir = pickNumericField(rec, [
    'winddir',
    'wd',
    'dd',
    'wind_dir',
    'arah_angin',
    'wd_avg',
  ]);
  const tempC = pickNumericField(rec, ['temp', 'ta', 'tt', 'temperature', 'suhu', 'temp_avg']);
  const dewFromApi = pickNumericField(rec, ['td', 'dewpoint', 'dew_point', 'titik_embun']);
  const rhPct = pickNumericField(rec, ['rh', 'humidity', 'kelembaban', 'rh_avg']);
  const pressureHpa = pickNumericField(rec, [
    'pressure',
    'pa',
    'pp',
    'qfe',
    'qnh',
    'tekanan',
    'air_pressure',
  ]);
  const rainMm = pickNumericField(rec, [
    'rain',
    'rr',
    'ch',
    'rainfall',
    'curah_hujan',
    'precipitation',
  ]);
  const solarWm2 = pickNumericField(rec, [
    'solrad',
    'solar',
    'sr',
    'sr_avg',
    'rad',
    'solarrad',
    'solar_rad',
    'solar_radiation',
    'radiation',
    'radiasi',
  ]);
  const battVolt = pickNumericField(rec, [
    'batt',
    'battery',
    'volt',
    'voltage',
    'tegangan',
    'vbat',
  ]);
  const waterLevel = pickNumericField(rec, ['waterlevel', 'water_level', 'wl', 'pancilevel']);

  let windKt: number | null = null;
  let windMs: number | null = null;
  if (windRaw !== null) {
    if (windUnit === 'ms') {
      windMs = windRaw;
      windKt = windRaw * 1.943844;
    } else {
      windKt = windRaw;
      windMs = windRaw / 1.943844;
    }
  }

  const windGustKt =
    windGustRaw !== null ? (windUnit === 'ms' ? windGustRaw * 1.943844 : windGustRaw) : null;

  const dewPointC = dewFromApi !== null ? dewFromApi : computeMagnusDewPoint(tempC, rhPct);
  const offset = isNaN(qfeOffsetVal) ? 1 : qfeOffsetVal;
  const qnhEstHpa = pressureHpa !== null ? pressureHpa + offset : null;

  let metarWindGroup = '';
  if (windKt !== null) {
    const roundedKt = Math.round(windKt);
    if (roundedKt === 0) {
      metarWindGroup = '00000KT';
    } else {
      const roundedDir = windDir !== null ? (Math.round(windDir / 10) * 10) % 360 || 360 : 0;
      const dirPad = roundedDir > 0 ? String(roundedDir).padStart(3, '0') : 'VRB';
      const spdPad = String(roundedKt).padStart(2, '0');
      metarWindGroup = `${dirPad}${spdPad}KT`;
    }
  }

  let metarTempGroup = '';
  if (tempC !== null && dewPointC !== null) {
    const fmtMetarT = (v: number) => {
      const r = Math.round(v);
      return r < 0 ? `M${String(Math.abs(r)).padStart(2, '0')}` : String(r).padStart(2, '0');
    };
    metarTempGroup = `${fmtMetarT(tempC)}/${fmtMetarT(dewPointC)}`;
  }

  let metarQnhGroup = '';
  if (qnhEstHpa !== null) {
    metarQnhGroup = `Q${String(Math.floor(qnhEstHpa)).padStart(4, '0')}`;
  }

  return {
    stationId: stationId || undefined,
    stationName,
    rawTime,
    observedTimestampMs,
    windKt,
    windMs,
    windGustKt,
    windDir,
    cardinalIndo: degreeToCardinalIndo(windDir),
    tempC,
    dewPointC,
    rhPct,
    pressureHpa,
    qnhEstHpa,
    rainMm,
    solarWm2,
    battVolt,
    waterLevel,
    metarDerived: {
      wind: metarWindGroup,
      ttTd: metarTempGroup,
      qnh: metarQnhGroup,
      tempC,
      dewPointC,
      qnhHpa: qnhEstHpa,
      windKt,
      windDir,
      observedAtRaw: rawTime,
      observedTimestampMs,
    },
    rawRecord: rec,
    rawJson,
  };
}

const AWS_PROXY_TIMEOUT_MS = 8000;

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs = AWS_PROXY_TIMEOUT_MS,
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    if (!text.trim()) throw new Error('Respons kosong');
    return JSON.parse(text);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(`Timeout ${Math.round(timeoutMs / 1000)} dtk`);
    }
    if (err instanceof SyntaxError) {
      throw new Error('Respons bukan JSON valid');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function isUsableAwsJsonPayload(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object') return false;
  if (Array.isArray(payload)) return payload.length > 0;
  const keys = Object.keys(payload as Record<string, unknown>);
  if (keys.length === 0) return false;
  // Reject bare error wrappers returned with HTTP 200 by some CORS proxies
  const lowerKeys = keys.map((k) => k.toLowerCase());
  const onlyErrorLike = lowerKeys.every((k) =>
    ['error', 'message', 'status', 'code', 'details'].includes(k),
  );
  return !onlyErrorLike;
}

export async function fetchAwsStationRaw(
  apiUrlInput: string,
  customProxyInput: string,
  gtsServerBase: string,
): Promise<{ payload: unknown; via: string }> {
  const apiUrl = (apiUrlInput || DEFAULT_AWS_API_URL).trim();
  const customProxy = (customProxyInput || '').trim();
  const localGtsBase = (gtsServerBase || 'http://localhost:3000').replace(/\/+$/, '');
  const cacheBuster = `_t=${Date.now()}`;
  const sep = apiUrl.includes('?') ? '&' : '?';
  const targetWithBust = `${apiUrl}${sep}${cacheBuster}`;

  const attempts: { label: string; url: string; timeout: number }[] = [];

  if (customProxy) {
    const proxyUrl = customProxy.includes('?')
      ? `${customProxy}&url=${encodeURIComponent(apiUrl)}&${cacheBuster}`
      : `${customProxy}?url=${encodeURIComponent(apiUrl)}&${cacheBuster}`;
    attempts.push({ label: 'Apps Script Proxy', url: proxyUrl, timeout: AWS_PROXY_TIMEOUT_MS });
  }

  // Prioritize same-origin Express proxy (/api/aws-proxy) when hosted by server.ts
  attempts.push({
    label: 'Server Proxy',
    url: `/api/aws-proxy?url=${encodeURIComponent(apiUrl)}&${cacheBuster}`,
    timeout: AWS_PROXY_TIMEOUT_MS,
  });

  if (
    typeof window !== 'undefined' &&
    (window.location.protocol !== 'https:' || apiUrl.startsWith('https://'))
  ) {
    attempts.push({ label: 'Koneksi Langsung', url: targetWithBust, timeout: AWS_PROXY_TIMEOUT_MS });
  }

  // Fallback CORS proxies (sequential, 8s timeout per attempt)
  attempts.push(
    {
      label: 'AllOrigins Proxy',
      url: `https://api.allorigins.win/raw?url=${encodeURIComponent(targetWithBust)}`,
      timeout: AWS_PROXY_TIMEOUT_MS,
    },
    {
      label: 'CorsProxy.io',
      url: `https://corsproxy.io/?url=${encodeURIComponent(targetWithBust)}`,
      timeout: AWS_PROXY_TIMEOUT_MS,
    },
    {
      label: 'CodeTabs Proxy',
      url: `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(targetWithBust)}`,
      timeout: AWS_PROXY_TIMEOUT_MS,
    },
  );

  if (typeof window === 'undefined' || window.location.origin !== localGtsBase) {
    attempts.push({
      label: 'Server Lokal',
      url: `${localGtsBase}/api/aws-proxy?url=${encodeURIComponent(apiUrl)}`,
      timeout: 2000,
    });
  }

  const failures: string[] = [];

  for (const route of attempts) {
    try {
      const json = await fetchJsonWithTimeout(route.url, route.timeout);
      if (isUsableAwsJsonPayload(json)) {
        return { payload: json, via: route.label };
      }
      failures.push(`${route.label} (format tidak sesuai)`);
    } catch (err) {
      const reason = err instanceof Error && err.message ? err.message : 'gagal';
      failures.push(`${route.label} (${reason})`);
    }
  }

  const detail = failures.slice(0, 5).join('; ');
  throw new Error(
    `Gagal mengambil data AWS dari semua jalur proxy (AllOrigins, CorsProxy.io, CodeTabs). Detail: ${detail}. Coba refresh beberapa saat lagi atau cek pengaturan API/Proxy.`,
  );
}
