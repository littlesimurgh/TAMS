export type AppPage = 'qam' | 'pd' | 'archive' | 'aws' | 'gts';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}

export interface FodStaff {
  name: string;
  nip: string;
  key: string;
}

export interface ObserverNip {
  name: string;
  nip: string;
}

export interface ShiftRule {
  code: string;
  startMin: number;
  endMin: number;
  crossesMidnight: boolean;
  isOperational: boolean;
  timeLabel: string;
  shortLabel: string;
}

export interface StaffShiftEntry {
  staffIndex: number;
  shifts: Record<number, string>;
}

export interface RosterData {
  month: number;
  year: number;
  headerMonthFound?: boolean;
  sheetTab?: string;
  source: string;
  shiftRules: ShiftRule[] | null;
  staffShifts: StaffShiftEntry[];
}

export interface QamConfig {
  headerInstansi: string;
  month: string;
  year: string;
  qfeOffset: string;
  qfeManual: string;
  ttManual?: string;
  tdManual?: string;
  ttDecimal: string;
  tdDecimal: string;
  qnhDecimal: string;
  customSuppInfo: string;
  fodName: string;
  fodNip: string;
  includeNip: boolean;
  waBold: boolean;
  waMonospaceWrap: boolean;
  speciAsMet: boolean;
  cbFormat: 'typeFirst' | 'heightFirst';
  cavokMode: 'cavok' | 'expanded';
}

export interface ParsedQam {
  valid: boolean;
  rawType: string;
  reportTitle: string;
  location: string;
  dateStr: string;
  timeStr: string;
  previewClock: string;
  wind: string;
  visibility: string;
  rvr: string;
  weather: string;
  cloud: string;
  ttTd: string;
  qnh: string;
  qfe: string;
  suppInfo: string;
  trend: string;
  numericTemp: number | null;
  numericDewPoint: number | null;
  numericQnh: number | null;
  numericWindKt: number | null;
  numericWindDir: number | null;
}

export interface ArchiveRecord {
  id: string;
  slotKey: string;
  savedAt: string;
  rawType: string;
  location: string;
  dateStr: string;
  timeStr: string;
  wind: string;
  visibility: string;
  weather: string;
  cloud: string;
  ttTd: string;
  qnh: string;
  qfe: string;
  trend: string;
  fodName: string;
  metarRaw: string;
  qamText: string;
  syncedCloud: boolean;
}

export interface AwsDerivedMetar {
  wind: string;
  ttTd: string;
  qnh: string;
  tempC: number | null;
  dewPointC: number | null;
  qnhHpa: number | null;
  windKt: number | null;
  windDir: number | null;
  observedAtRaw: string;
  observedTimestampMs: number | null;
}

export interface AwsParsedReadings {
  stationId?: string;
  stationName: string;
  rawTime: string;
  observedTimestampMs: number | null;
  windKt: number | null;
  windMs: number | null;
  windGustKt: number | null;
  windDir: number | null;
  cardinalIndo: string;
  tempC: number | null;
  dewPointC: number | null;
  rhPct: number | null;
  pressureHpa: number | null;
  qnhEstHpa: number | null;
  rainMm: number | null;
  solarWm2: number | null;
  battVolt: number | null;
  waterLevel: number | null;
  metarDerived: AwsDerivedMetar;
  rawRecord: Record<string, unknown>;
  rawJson: unknown;
}

export interface AwsHistoryPoint {
  ts: number;
  label: string;
  pressureHpa: number | null;
  qnhEstHpa: number | null;
  tempC: number | null;
  windKt: number | null;
  windDir?: number | null;
  windGustKt?: number | null;
  rainMm: number | null;
  rhPct?: number | null;
  dewPointC?: number | null;
  solarWm2?: number | null;
}

export interface CrossCheckIssue {
  field: 'Suhu' | 'Titik Embun' | 'QNH' | 'Angin';
  metarVal: string;
  awsVal: string;
  severity: 'warning' | 'info';
  detail: string;
}

export type GtsSandiType = 'SYNOP' | 'METAR' | 'TAF' | 'WXREV';

export interface GtsScheduleItem {
  id: number;
  type: GtsSandiType;
  timeUTC: string; // HH:MM:00
  sandi: string;
  header: string;
  sent: boolean;
}

