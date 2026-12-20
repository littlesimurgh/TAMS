export interface IndoHolidayItem {
  day: number;
  label: string;
  kind: 'nasional' | 'cuti';
}

interface HolidayEntry {
  label: string;
  kind: 'nasional' | 'cuti';
}

// Hari Libur Nasional & Cuti Bersama Indonesia (SKB 3 Menteri) untuk 2026–2027
const HOLIDAYS_BY_DATE: Record<string, HolidayEntry> = {
  // === 2026 ===
  '2026-01-01': { label: 'Tahun Baru 2026 Masehi', kind: 'nasional' },
  '2026-01-16': { label: 'Isra Mikraj Nabi Muhammad SAW', kind: 'nasional' },
  '2026-02-16': { label: 'Cuti Bersama Imlek 2577', kind: 'cuti' },
  '2026-02-17': { label: 'Tahun Baru Imlek 2577', kind: 'nasional' },
  '2026-03-18': { label: 'Cuti Bersama Nyepi', kind: 'cuti' },
  '2026-03-19': { label: 'Hari Suci Nyepi (Saka 1948)', kind: 'nasional' },
  '2026-03-20': { label: 'Cuti Bersama Idulfitri', kind: 'cuti' },
  '2026-03-21': { label: 'Hari Raya Idulfitri 1447 H', kind: 'nasional' },
  '2026-03-22': { label: 'Hari Raya Idulfitri 1447 H', kind: 'nasional' },
  '2026-03-23': { label: 'Cuti Bersama Idulfitri', kind: 'cuti' },
  '2026-03-24': { label: 'Cuti Bersama Idulfitri', kind: 'cuti' },
  '2026-04-03': { label: 'Wafat Yesus Kristus', kind: 'nasional' },
  '2026-04-05': { label: 'Hari Paskah', kind: 'nasional' },
  '2026-05-01': { label: 'Hari Buruh Internasional', kind: 'nasional' },
  '2026-05-14': { label: 'Kenaikan Yesus Kristus', kind: 'nasional' },
  '2026-05-15': { label: 'Cuti Bersama Kenaikan', kind: 'cuti' },
  '2026-05-27': { label: 'Hari Raya Iduladha 1447 H', kind: 'nasional' },
  '2026-05-28': { label: 'Cuti Bersama Iduladha', kind: 'cuti' },
  '2026-05-31': { label: 'Hari Raya Waisak 2570 BE', kind: 'nasional' },
  '2026-06-01': { label: 'Hari Lahir Pancasila', kind: 'nasional' },
  '2026-06-16': { label: 'Tahun Baru Islam 1448 H', kind: 'nasional' },
  '2026-08-17': { label: 'Hari Kemerdekaan RI', kind: 'nasional' },
  '2026-08-25': { label: 'Maulid Nabi Muhammad SAW', kind: 'nasional' },
  '2026-12-24': { label: 'Cuti Bersama Natal', kind: 'cuti' },
  '2026-12-25': { label: 'Hari Raya Natal', kind: 'nasional' },

  // === 2027 ===
  '2027-01-01': { label: 'Tahun Baru 2027 Masehi', kind: 'nasional' },
  '2027-01-05': { label: 'Isra Mikraj Nabi Muhammad SAW', kind: 'nasional' },
  '2027-02-05': { label: 'Cuti Bersama Imlek 2578', kind: 'cuti' },
  '2027-02-06': { label: 'Tahun Baru Imlek 2578', kind: 'nasional' },
  '2027-03-08': { label: 'Hari Suci Nyepi (Saka 1949)', kind: 'nasional' },
  '2027-03-09': { label: 'Cuti Bersama Idulfitri', kind: 'cuti' },
  '2027-03-10': { label: 'Hari Raya Idulfitri 1448 H', kind: 'nasional' },
  '2027-03-11': { label: 'Hari Raya Idulfitri 1448 H', kind: 'nasional' },
  '2027-03-12': { label: 'Cuti Bersama Idulfitri', kind: 'cuti' },
  '2027-03-15': { label: 'Cuti Bersama Idulfitri', kind: 'cuti' },
  '2027-03-25': { label: 'Cuti Bersama Wafat Kristus', kind: 'cuti' },
  '2027-03-26': { label: 'Wafat Yesus Kristus', kind: 'nasional' },
  '2027-03-28': { label: 'Hari Paskah', kind: 'nasional' },
  '2027-05-01': { label: 'Hari Buruh Internasional', kind: 'nasional' },
  '2027-05-06': { label: 'Kenaikan Yesus Kristus', kind: 'nasional' },
  '2027-05-17': { label: 'Hari Raya Iduladha 1448 H', kind: 'nasional' },
  '2027-05-20': { label: 'Hari Raya Waisak 2571 BE', kind: 'nasional' },
  '2027-06-01': { label: 'Hari Lahir Pancasila', kind: 'nasional' },
  '2027-06-06': { label: 'Tahun Baru Islam 1449 H', kind: 'nasional' },
  '2027-08-15': { label: 'Maulid Nabi Muhammad SAW', kind: 'nasional' },
  '2027-08-17': { label: 'Hari Kemerdekaan RI', kind: 'nasional' },
  '2027-12-25': { label: 'Hari Raya Natal', kind: 'nasional' },
  '2027-12-26': { label: 'Isra Mikraj 1449 H', kind: 'nasional' },
};

// Tanggal tetap nasional untuk tahun di luar 2026–2027
const FIXED_NATIONAL_HOLIDAYS: Record<string, string> = {
  '01-01': 'Tahun Baru Masehi',
  '05-01': 'Hari Buruh Internasional',
  '06-01': 'Hari Lahir Pancasila',
  '08-17': 'Hari Kemerdekaan RI',
  '12-25': 'Hari Raya Natal',
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getHolidayMapForMonth(
  year: number,
  month: number,
): Map<number, IndoHolidayItem> {
  const map = new Map<number, IndoHolidayItem>();
  const prefix = `${year}-${pad2(month)}-`;

  Object.entries(HOLIDAYS_BY_DATE).forEach(([dateKey, entry]) => {
    if (!dateKey.startsWith(prefix)) return;
    const day = parseInt(dateKey.slice(8, 10), 10);
    if (!Number.isNaN(day)) {
      map.set(day, { day, label: entry.label, kind: entry.kind });
    }
  });

  if (year < 2026 || year > 2027) {
    const mmPrefix = `${pad2(month)}-`;
    Object.entries(FIXED_NATIONAL_HOLIDAYS).forEach(([mmdd, label]) => {
      if (!mmdd.startsWith(mmPrefix)) return;
      const day = parseInt(mmdd.slice(3, 5), 10);
      if (!Number.isNaN(day) && !map.has(day)) {
        map.set(day, { day, label, kind: 'nasional' });
      }
    });
  }

  return map;
}
