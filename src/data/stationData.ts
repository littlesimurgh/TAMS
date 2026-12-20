import type { FodStaff, ObserverNip, RosterData, ShiftRule } from '../types/qam';

export const AUTH_USERS: Record<string, string> = {
  '97380': 'opr97380',
};

export const AUTH_SESSION_KEY = 'qam-wats-auth-v1';
export const ARCHIVE_STORAGE_KEY = 'qam-archive-records-v1';
export const ARCHIVE_MAX_ITEMS = 2500;
export const ROSTER_CACHE_STORAGE_KEY = 'qam-cached-roster-v2';
export const DEC_ONWARDS_RULES_STORAGE_KEY = 'qam-dec2026-shift-rules-v1';
export const PREV_MONTH_ROSTER_STORAGE_KEY = 'qam-prev-month-roster-v1';
export const AWS_HISTORY_STORAGE_KEY = 'qam-aws-history-v1';

export const SCHEDULE_SHEET_ID = '1ZHj0Ui8f3Al8uUVa2cftEO5sE5E0rU4UROL8Oih2ojs';
export const SCHEDULE_SHEET_EDIT_URL =
  'https://docs.google.com/spreadsheets/d/1ZHj0Ui8f3Al8uUVa2cftEO5sE5E0rU4UROL8Oih2ojs/edit?usp=sharing';
export const DEFAULT_ARCHIVE_WEBHOOK_URL =
  'https://script.google.com/macros/s/AKfycbwFJeIdC0QICvPaMWmjXozDMTkHqvIYJsFbULsZDAU5luRC2apheh-__WdwsAhPadZn/exec';
export const ARCHIVE_SHEET_URL_STORAGE_KEY = 'qam-archive-sheet-url';
export const DEFAULT_ARCHIVE_SHEET_URL = '';

export const DEFAULT_AWS_API_URL = 'http://202.90.199.132/aws-new/data/station/latest/5000000068';
export const DEFAULT_METAR_SAMPLE =
  'METAR WATS 271100Z 16003KT 110V210 8000 -RA SCT016 26/26 Q1012 NOSIG=';

export const INDO_DAYS = ['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
export const INDO_MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];
export const INDO_MONTHS_FULL = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export const FOD_STAFF_LIST: FodStaff[] = [
  { name: 'Rezqi Fauzy, S. Tr. Met', nip: '19991011 202403 1 001', key: 'REZQI' },
  { name: 'Lioba S. Soera, S.Tr. Met', nip: '19900928 200911 2 001', key: 'LIOBA' },
  { name: 'Stevenzon H. Kore, S.Tr. Met', nip: '19870929 200604 1 001', key: 'STEVENZON' },
  { name: 'Semuel R. Uli, S.Tr. Met', nip: '19850310 200604 1 001', key: 'SEMUEL' },
  { name: 'Wendy Anderson, S.Tr. Met', nip: '19980415 202106 1 001', key: 'WENDY' },
  { name: 'Akbar Pangestu, S.Tr. Met', nip: '20010104 202403 1 001', key: 'AKBAR' },
  { name: "Daffa' Haidar Nasik, S.Tr. Met", nip: '20010810 202512 1 002', key: 'DAFFA' },
  { name: 'Akhmad H. Karsena, S.Tr. Met', nip: '19960617 202001 1 001', key: 'AKHMAD' },
];

// Referensi NIP pegawai (8 digit pertama: YYYYMMDD tanggal lahir) untuk fitur Ulang Tahun Pegawai.
// Jika daftar pegawai sudah memiliki field `nip`, parser akan memakainya langsung.
export const OBSERVER_NIPS: ObserverNip[] = FOD_STAFF_LIST.map(({ name, nip }) => ({
  name,
  nip,
}));

export const NOV_2026_SHIFT_RULES: ShiftRule[] = [
  { code: 'D', startMin: 0, endMin: 450, crossesMidnight: false, isOperational: true, timeLabel: '00.00–07.30', shortLabel: 'Dinas D (00.00–07.30)' },
  { code: 'P', startMin: 450, endMin: 930, crossesMidnight: false, isOperational: true, timeLabel: '07.30–15.30', shortLabel: 'Dinas P (07.30–15.30)' },
  { code: 'M', startMin: 930, endMin: 1440, crossesMidnight: false, isOperational: true, timeLabel: '15.30–00.00', shortLabel: 'Dinas M (15.30–00.00)' },
  { code: 'F1', startMin: 390, endMin: 750, crossesMidnight: false, isOperational: false, timeLabel: '06.30–12.30', shortLabel: 'Forecaster F1 (06.30–12.30)' },
  { code: 'F2', startMin: 930, endMin: 1290, crossesMidnight: false, isOperational: false, timeLabel: '15.30–21.30', shortLabel: 'Forecaster F2 (15.30–21.30)' },
  { code: 'PD', startMin: 450, endMin: 810, crossesMidnight: false, isOperational: false, timeLabel: '07.30–13.30', shortLabel: 'Pengolahan Data (07.30–13.30)' },
];

export const FALLBACK_NOV_2026_ROSTER: RosterData = {
  month: 11,
  year: 2026,
  source: 'Cache Awal',
  shiftRules: NOV_2026_SHIFT_RULES,
  staffShifts: [
    { staffIndex: 1, shifts: { 1: 'CTA', 2: 'CTA', 3: 'D', 4: 'D', 5: 'L', 6: 'M', 7: 'P', 8: 'PD', 9: 'M', 10: 'D', 11: 'L', 12: 'M', 13: 'D', 14: 'PD', 15: 'F1', 16: 'D', 17: 'L', 18: 'M', 19: 'M', 20: 'PD', 21: 'F1', 22: 'D', 23: 'L', 24: 'M', 25: 'P', 26: 'PD', 27: 'D', 28: 'D', 29: 'L', 30: 'L' } },
    { staffIndex: 2, shifts: { 1: 'L', 2: 'R', 3: 'R', 4: 'R', 5: 'R', 6: 'R', 7: 'L', 8: 'L', 9: 'R', 10: 'R', 11: 'R', 12: 'R', 13: 'R', 14: 'L', 15: 'L', 16: 'R', 17: 'R', 18: 'R', 19: 'R', 20: 'R', 21: 'L', 22: 'L', 23: 'R', 24: 'R', 25: 'R' } },
    { staffIndex: 3, shifts: { 1: 'M', 2: 'P', 3: 'PD', 4: 'F1', 5: 'D', 6: 'L', 7: 'M', 8: 'P', 9: 'PD', 10: 'F1', 11: 'D', 12: 'L', 13: 'M', 14: 'P', 15: 'PD', 16: 'F1', 17: 'D', 18: 'L', 19: 'P', 20: 'P', 21: 'PD', 22: 'F1', 23: 'D', 24: 'L', 25: 'L', 26: 'M', 27: 'P', 28: 'PD', 29: 'F1', 30: 'D' } },
    { staffIndex: 4, shifts: { 1: 'F1', 2: 'D', 3: 'L', 4: 'M', 5: 'P', 6: 'PD', 7: 'F1', 8: 'D', 9: 'L', 10: 'M', 11: 'P', 12: 'PD', 13: 'F1', 14: 'D', 15: 'L', 16: 'M', 17: 'P', 18: 'PD', 19: 'F1', 20: 'D', 21: 'L', 22: 'M', 23: 'P', 24: 'PD', 25: 'F1', 26: 'D', 27: 'L', 28: 'L', 29: 'M', 30: 'P' } },
    { staffIndex: 0, shifts: { 23: 'L', 24: 'L', 25: 'M', 26: 'P', 27: 'PD', 28: 'F1', 29: 'D', 30: 'L' } },
    { staffIndex: 5, shifts: { 1: 'L', 2: 'M', 3: 'P', 4: 'PD', 5: 'F1', 6: 'D', 7: 'L', 8: 'M', 9: 'P', 10: 'PD', 11: 'F1', 12: 'D', 13: 'L', 14: 'M', 15: 'P', 16: 'PD', 17: 'F1', 18: 'D', 19: 'L', 20: 'M', 21: 'P', 22: 'PD', 23: 'F1', 24: 'D', 25: 'L', 26: 'L', 27: 'M', 28: 'P', 29: 'PD', 30: 'F1' } },
    { staffIndex: 6, shifts: { 1: 'P', 2: 'F1', 3: 'F1', 4: 'L', 5: 'M', 6: 'P', 7: 'PD', 8: 'F1', 9: 'D', 10: 'L', 11: 'M', 12: 'P', 13: 'PD', 14: 'F1', 15: 'D', 16: 'L', 17: 'M', 18: 'P', 19: 'PD', 20: 'F1', 21: 'D', 22: 'L', 23: 'M', 24: 'P', 25: 'PD', 26: 'F1', 27: 'F1', 28: 'L', 29: 'L', 30: 'M' } },
    { staffIndex: 7, shifts: { 1: 'D', 2: 'L', 3: 'M', 4: 'P', 5: 'PD', 6: 'F1', 7: 'D', 8: 'L', 9: 'F1', 10: 'P', 11: 'PD', 12: 'F1', 13: 'P', 14: 'L', 15: 'M', 16: 'P', 17: 'PD', 18: 'F1', 19: 'D', 20: 'L', 21: 'M', 22: 'P', 23: 'PD', 24: 'F1', 25: 'D', 26: 'L', 27: 'L', 28: 'M', 29: 'P', 30: 'PD' } },
  ],
};
