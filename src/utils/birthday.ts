import { OBSERVER_NIPS } from '../data/stationData';
import type { ObserverNip } from '../types/qam';

export interface NipBirthday {
  year: number;
  month: number;
  day: number;
  yyyy: string;
  mm: string;
  dd: string;
}

export interface BirthdayStaffMatch {
  name: string;
  nip: string;
  birthday: NipBirthday;
}

/**
 * Mengekstrak tanggal lahir dari 8 digit pertama NIP PNS (format: YYYYMMDD).
 * Menghapus spasi/karakter non-angka terlebih dahulu dan memvalidasi bulan 01–12 serta tanggal 01–31.
 */
export function getBirthdayFromNIP(nip: string): NipBirthday | null {
  const digits = String(nip || '').replace(/\D/g, '');
  if (digits.length < 8) return null;

  const yyyy = digits.slice(0, 4);
  const mm = digits.slice(4, 6);
  const dd = digits.slice(6, 8);

  const year = parseInt(yyyy, 10);
  const month = parseInt(mm, 10);
  const day = parseInt(dd, 10);

  if (
    Number.isNaN(year) ||
    Number.isNaN(month) ||
    Number.isNaN(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }

  return { year, month, day, yyyy, mm, dd };
}

function normalizeStaffName(name: string): string {
  return String(name || '').trim().replace(/\s+/g, ' ').toUpperCase();
}

/**
 * Menggunakan field `nip` pada data pegawai secara langsung jika tersedia;
 * jika belum ada, mencari kecocokan nama pada daftar cadangan `OBSERVER_NIPS`.
 */
export function resolveStaffNip(
  staff: { name: string; nip?: string | null },
  fallbackList: ObserverNip[] = OBSERVER_NIPS,
): string {
  const directNip = String(staff.nip || '').trim();
  if (directNip.replace(/\D/g, '').length >= 8) {
    return directNip;
  }

  const target = normalizeStaffName(staff.name);
  if (!target) return '';

  const exactMatch = fallbackList.find((item) => normalizeStaffName(item.name) === target);
  if (exactMatch) return exactMatch.nip;

  const partialMatch = fallbackList.find((item) => {
    const candidate = normalizeStaffName(item.name);
    return candidate.includes(target) || target.includes(candidate);
  });
  return partialMatch ? partialMatch.nip : '';
}

/**
 * Mengembalikan daftar pegawai yang berulang tahun pada tanggal WITA berjalan.
 */
export function getTodayBirthdayStaff(
  staffList: Array<{ name: string; nip?: string | null }>,
  witaParts: { month: number; day: number },
  fallbackList: ObserverNip[] = OBSERVER_NIPS,
): BirthdayStaffMatch[] {
  const seenNames = new Set<string>();
  const matches: BirthdayStaffMatch[] = [];

  for (const staff of staffList) {
    const normalized = normalizeStaffName(staff.name);
    if (!normalized || seenNames.has(normalized)) continue;

    const nip = resolveStaffNip(staff, fallbackList);
    const birthday = getBirthdayFromNIP(nip);
    if (!birthday) continue;

    if (birthday.month === witaParts.month && birthday.day === witaParts.day) {
      seenNames.add(normalized);
      matches.push({ name: staff.name, nip, birthday });
    }
  }

  return matches;
}

export function isStaffNameBirthdayToday(
  name: string,
  birthdayNameSet: Set<string>,
): boolean {
  return birthdayNameSet.has(normalizeStaffName(name));
}

export function normalizeBirthdayKey(name: string): string {
  return normalizeStaffName(name);
}

export function formatBirthdayNames(names: string[]): string {
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} & ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
}

export function buildBirthdayBannerMessage(names: string[]): string {
  const joinedNames = formatBirthdayNames(names);
  return `Selamat Ulang Tahun, ${joinedNames}! 🎉 Semoga sehat dan sukses selalu.`;
}
