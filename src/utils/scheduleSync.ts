import {
  DEC_ONWARDS_RULES_STORAGE_KEY,
  INDO_MONTHS_FULL,
  NOV_2026_SHIFT_RULES,
  SCHEDULE_SHEET_ID,
} from '../data/stationData';
import type { RosterData, ShiftRule, StaffShiftEntry } from '../types/qam';

export interface WitaClockParts {
  year: number;
  month: number;
  day: number;
  dayOfWeek: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalMinutes: number;
}

export function getWitaClockParts(now = new Date()): WitaClockParts {
  const witaDate = new Date(now.getTime() + 8 * 3600 * 1000);
  const hours = witaDate.getUTCHours();
  const minutes = witaDate.getUTCMinutes();
  const seconds = witaDate.getUTCSeconds();
  return {
    year: witaDate.getUTCFullYear(),
    month: witaDate.getUTCMonth() + 1,
    day: witaDate.getUTCDate(),
    dayOfWeek: witaDate.getUTCDay(),
    hours,
    minutes,
    seconds,
    totalMinutes: hours * 60 + minutes,
  };
}

const SHEET_MONTH_ABBRS: Record<number, string[]> = {
  1: ['JAN'],
  2: ['FEB', 'PEB'],
  3: ['MAR'],
  4: ['APR'],
  5: ['MEI', 'MAY'],
  6: ['JUN'],
  7: ['JUL'],
  8: ['AGU', 'AGS', 'AGT', 'AUG'],
  9: ['SEP', 'SEPT'],
  10: ['OKT', 'OCT'],
  11: ['NOV', 'NOP'],
  12: ['DES', 'DEC'],
};

const STAFF_NAME_ALIASES: string[][] = [
  ['REZQI'],
  ['LIOBA'],
  ['STEVENZON', 'STEVEN'],
  ['SEMUEL', 'SAMUEL'],
  ['WENDY'],
  ['AKBAR'],
  ['DAFFA'],
  ['AKHMAD', 'AHMAD'],
];

export function matchStaffIndexByText(rawText: string): number {
  const upper = String(rawText || '').toUpperCase();
  for (let i = 0; i < STAFF_NAME_ALIASES.length; i++) {
    if (STAFF_NAME_ALIASES[i].some((alias) => upper.includes(alias))) {
      return i;
    }
  }
  return -1;
}

export function buildMonthlySheetTabCandidates(month: number, year: number): string[] {
  const yy = String(year).slice(-2);
  const yyyy = String(year);
  const abbrList = SHEET_MONTH_ABBRS[month] || ['DES'];
  const fullUpper = (INDO_MONTHS_FULL[month - 1] || 'DESEMBER').toUpperCase();
  const candidates: string[] = [];

  abbrList.forEach((abbr) => {
    candidates.push(`${abbr} ${yy}`);
    candidates.push(`${abbr} ${yyyy}`);
  });

  candidates.push(`${fullUpper} ${yyyy}`);
  candidates.push(`${fullUpper} ${yy}`);
  abbrList.forEach((abbr) => {
    candidates.push(`${abbr}-${yy}`);
    candidates.push(`${abbr}${yy}`);
  });

  return [...new Set(candidates)];
}

interface GvizCell {
  v?: unknown;
  f?: string;
}

interface GvizRow {
  c?: (GvizCell | null)[];
}

interface GvizTable {
  rows?: GvizRow[];
}

function parseShiftLegendFromTable(table: GvizTable, dayHeaderRowIdx = 0): ShiftRule[] | null {
  if (!table || !Array.isArray(table.rows)) return null;

  const nonObserverCodes = new Set(['F', 'F1', 'F2', 'F3', 'PD', 'R', 'L', 'C', 'CTA', 'CT', 'TB', 'TD', 'DL', 'I']);
  const nonObserverRoleRegex =
    /\b(forecaster|prakirawan|pengolahan\s*data|administrasi|tata\s*usaha|kepala|teknisi|libur|cuti|tugas)\b/i;
  const timeRangeRegex = /(\d{1,2})[.:,](\d{2})\s*(?:[-–—]+|s\.?\/?d\.?|sampai)\s*(\d{1,2})[.:,](\d{2})/i;

  const cellStr = (row: GvizRow | undefined, idx: number): string => {
    if (!row || !Array.isArray(row.c) || !row.c[idx]) return '';
    const c = row.c[idx];
    return String(c?.f ?? c?.v ?? '').trim();
  };

  const extracted: ShiftRule[] = [];
  const seenCodes = new Set<string>();
  const startRow = Math.max(0, dayHeaderRowIdx + 1);

  for (let r = startRow; r < table.rows.length; r++) {
    const row = table.rows[r];
    if (!row || !Array.isArray(row.c)) continue;

    const staffProbe = `${cellStr(row, 0)} ${cellStr(row, 1)} ${cellStr(row, 2)}`;
    if (matchStaffIndexByText(staffProbe) !== -1) continue;

    let code = '';
    let descText = '';

    for (let c = 0; c <= Math.min(5, row.c.length - 1); c++) {
      const val = cellStr(row, c);
      if (!val) continue;
      if (/^(ket|keterangan|no|bulan|tanggal)\s*:?$/i.test(val)) continue;

      const combinedMatch = val.match(/^(?:shift\s+|dinas\s+)?([A-Z]{1,3}\d?)\s*:\s*(.{5,})$/i);
      if (combinedMatch && !/^(ket|no)$/i.test(combinedMatch[1])) {
        code = combinedMatch[1].toUpperCase();
        const extraParts = [combinedMatch[2]];
        for (let k = c + 1; k <= Math.min(14, row.c.length - 1); k++) {
          const kv = cellStr(row, k);
          if (kv) extraParts.push(kv);
        }
        descText = extraParts.join(' ');
        break;
      }

      const codeOnlyMatch = val.match(/^(?:shift\s+|dinas\s+)?([A-Z]{1,3}\d?)\s*:?$/i);
      if (codeOnlyMatch && !/^(ket|no)$/i.test(codeOnlyMatch[1])) {
        code = codeOnlyMatch[1].toUpperCase();
        const descParts: string[] = [];
        for (let k = c + 1; k <= Math.min(14, row.c.length - 1); k++) {
          const kv = cellStr(row, k);
          if (kv) descParts.push(kv);
        }
        descText = descParts.join(' ');
        break;
      }
    }

    if (!code || !descText || seenCodes.has(code)) continue;

    const tm = descText.match(timeRangeRegex);
    if (!tm) continue;

    const h1 = parseInt(tm[1], 10);
    const m1 = parseInt(tm[2], 10);
    const h2 = parseInt(tm[3], 10);
    const m2 = parseInt(tm[4], 10);
    if (h1 > 24 || m1 > 59 || h2 > 24 || m2 > 59) continue;

    const startMin = h1 === 24 && m1 === 0 ? 0 : h1 * 60 + m1;
    const rawEndMin = h2 === 24 && m2 === 0 ? 1440 : h2 * 60 + m2;
    const endMin = rawEndMin === 0 ? 1440 : rawEndMin;
    const crossesMidnight = endMin <= startMin;

    const timeLabel = `${String(h1).padStart(2, '0')}.${String(m1).padStart(2, '0')}–${String(h2).padStart(2, '0')}.${String(m2).padStart(2, '0')}`;
    const isOperational = !nonObserverCodes.has(code) && !nonObserverRoleRegex.test(descText);

    let shortLabel = `Dinas ${code} (${timeLabel})`;
    if (!isOperational) {
      if (code.startsWith('F')) shortLabel = `Forecaster ${code} (${timeLabel})`;
      else if (code === 'PD') shortLabel = `Pengolahan Data (${timeLabel})`;
      else shortLabel = `${code} (${timeLabel})`;
    }

    seenCodes.add(code);
    extracted.push({
      code,
      startMin,
      endMin,
      crossesMidnight,
      isOperational,
      timeLabel,
      shortLabel,
    });
  }

  const operationalCount = extracted.filter((r) => r.isOperational).length;
  return operationalCount >= 2 ? extracted : null;
}

export function parseGvizTableToRoster(
  table: GvizTable | null,
  meta: { fallbackMonth?: number; fallbackYear?: number; sheetTab?: string } = {},
  currentMonth = 12,
  currentYear = 2026,
): RosterData | null {
  if (!table || !Array.isArray(table.rows)) return null;

  let detectedMonth = meta.fallbackMonth || currentMonth;
  let detectedYear = meta.fallbackYear || currentYear;
  let headerMonthFound = false;
  let dayHeaderRowIdx = 0;
  const dayColMap: Record<number, number> = {};
  const staffShifts: StaffShiftEntry[] = [];

  const cellVal = (row: GvizRow | undefined, colIdx: number): string => {
    if (!row || !Array.isArray(row.c) || !row.c[colIdx]) return '';
    const c = row.c[colIdx];
    return String(c?.f ?? c?.v ?? '').trim();
  };

  for (let r = 0; r < table.rows.length; r++) {
    const row = table.rows[r];
    if (!row || !Array.isArray(row.c)) continue;

    const rowTextJoined = row.c
      .map((c) => String((c && (c.f ?? c.v)) ?? '').trim())
      .join(' ');

    if (r < 10) {
      for (let m = 0; m < INDO_MONTHS_FULL.length; m++) {
        if (new RegExp(`\\b${INDO_MONTHS_FULL[m]}\\b`, 'i').test(rowTextJoined)) {
          detectedMonth = m + 1;
          headerMonthFound = true;
        }
      }
      if (!headerMonthFound && /bulan/i.test(rowTextJoined)) {
        Object.keys(SHEET_MONTH_ABBRS).forEach((mKey) => {
          const numKey = parseInt(mKey, 10);
          SHEET_MONTH_ABBRS[numKey].forEach((abbr) => {
            if (new RegExp(`\\b${abbr}\\b`, 'i').test(rowTextJoined)) {
              detectedMonth = numKey;
              headerMonthFound = true;
            }
          });
        });
      }
      const yrMatch = rowTextJoined.match(/\b(202\d|203\d)\b/);
      if (yrMatch) {
        detectedYear = parseInt(yrMatch[1], 10);
      }
    }

    let dayMatchesInRow = 0;
    const tempMap: Record<number, number> = {};
    for (let c = 1; c < row.c.length; c++) {
      const v = cellVal(row, c);
      if (/^([1-9]|[12]\d|3[01])$/.test(v)) {
        tempMap[parseInt(v, 10)] = c;
        dayMatchesInRow++;
      }
    }
    if (dayMatchesInRow >= 20) {
      Object.assign(dayColMap, tempMap);
      dayHeaderRowIdx = r;
      continue;
    }

    if (Object.keys(dayColMap).length >= 20) {
      const nameCandidate = `${cellVal(row, 0)} ${cellVal(row, 1)} ${cellVal(row, 2)}`;
      const staffIndex = matchStaffIndexByText(nameCandidate);
      if (staffIndex !== -1 && !staffShifts.some((s) => s.staffIndex === staffIndex)) {
        const nextRow = table.rows[r + 1];
        const nextName = nextRow
          ? `${cellVal(nextRow, 0)} ${cellVal(nextRow, 1)} ${cellVal(nextRow, 2)}`
          : '';
        const canFallbackNextRow = Boolean(nextRow && matchStaffIndexByText(nextName) === -1);

        const shifts: Record<number, string> = {};
        Object.keys(dayColMap).forEach((dayStr) => {
          const dayNum = parseInt(dayStr, 10);
          const colIdx = dayColMap[dayNum];
          let code = cellVal(row, colIdx).toUpperCase();
          if (!code && canFallbackNextRow) {
            code = cellVal(nextRow, colIdx).toUpperCase();
          }
          if (code) shifts[dayNum] = code;
        });
        staffShifts.push({ staffIndex, shifts });
      }
    }
  }

  if (staffShifts.length === 0) return null;

  const parsedShiftRules = parseShiftLegendFromTable(table, dayHeaderRowIdx);

  return {
    month: detectedMonth,
    year: detectedYear,
    headerMonthFound,
    sheetTab: meta.sheetTab || '',
    source: 'Google Sheets Live',
    shiftRules: parsedShiftRules,
    staffShifts,
  };
}

let gvizCallbackSeq = 0;

export function fetchGvizSheetTable(sheetName: string, timeoutMs = 8000): Promise<GvizTable | null> {
  return new Promise((resolve) => {
    const cbName = `__bmkgScheduleCb_${Date.now()}_${++gvizCallbackSeq}`;
    const script = document.createElement('script');
    let settled = false;

    const cleanup = () => {
      settled = true;
      try {
        delete (window as unknown as Record<string, unknown>)[cbName];
      } catch {
        (window as unknown as Record<string, unknown>)[cbName] = undefined;
      }
      if (script.parentNode) script.parentNode.removeChild(script);
    };

    const timer = setTimeout(() => {
      if (settled) return;
      cleanup();
      resolve(null);
    }, timeoutMs);

    (window as unknown as Record<string, (res: { status?: string; table?: GvizTable }) => void>)[
      cbName
    ] = (response) => {
      clearTimeout(timer);
      cleanup();
      if (response && response.status === 'error') {
        resolve(null);
        return;
      }
      resolve(response && response.table ? response.table : null);
    };

    const sheetParam = sheetName ? `&sheet=${encodeURIComponent(sheetName)}` : '';
    script.src = `https://docs.google.com/spreadsheets/d/${SCHEDULE_SHEET_ID}/gviz/tq?tqx=out:json;responseHandler:${cbName}${sheetParam}`;
    script.onerror = () => {
      clearTimeout(timer);
      cleanup();
      resolve(null);
    };
    document.body.appendChild(script);
  });
}

export function getEffectiveShiftRules(
  roster: RosterData,
  wita: WitaClockParts,
  decOnwardsShiftRules: ShiftRule[] | null,
): ShiftRule[] {
  if (roster && Array.isArray(roster.shiftRules) && roster.shiftRules.some((r) => r.isOperational)) {
    return roster.shiftRules;
  }
  const isDec2026OrLater = wita.year > 2026 || (wita.year === 2026 && wita.month >= 12);
  if (isDec2026OrLater && Array.isArray(decOnwardsShiftRules) && decOnwardsShiftRules.length > 0) {
    return decOnwardsShiftRules;
  }
  return NOV_2026_SHIFT_RULES;
}

export interface ActiveShiftInfo {
  code: string;
  badge: string;
  timeLabel: string;
  desc: string;
  dayOffset: number;
}

export function resolveActiveShiftWindow(
  totalMinutes: number,
  shiftRules: ShiftRule[],
): ActiveShiftInfo {
  const rules = (Array.isArray(shiftRules) ? shiftRules : NOV_2026_SHIFT_RULES).filter(
    (r) => r.isOperational,
  );
  const matches: { rule: ShiftRule; dayOffset: number; elapsed: number }[] = [];

  rules.forEach((rule) => {
    if (!rule.crossesMidnight) {
      if (totalMinutes >= rule.startMin && totalMinutes < rule.endMin) {
        matches.push({ rule, dayOffset: 0, elapsed: totalMinutes - rule.startMin });
      }
    } else {
      const isDiniHariPreMidnight = rule.code.startsWith('D') && rule.startMin >= 1260;
      if (totalMinutes >= rule.startMin) {
        matches.push({
          rule,
          dayOffset: isDiniHariPreMidnight ? 1 : 0,
          elapsed: totalMinutes - rule.startMin,
        });
      } else if (totalMinutes < rule.endMin) {
        matches.push({
          rule,
          dayOffset: isDiniHariPreMidnight ? 0 : -1,
          elapsed: 1440 - rule.startMin + totalMinutes,
        });
      }
    }
  });

  if (matches.length > 0) {
    matches.sort((a, b) => a.elapsed - b.elapsed);
    const chosen = matches[0];
    return {
      code: chosen.rule.code,
      badge: `DINAS ${chosen.rule.code}`,
      timeLabel: chosen.rule.timeLabel,
      desc: `${chosen.rule.shortLabel} WITA`,
      dayOffset: chosen.dayOffset,
    };
  }

  const fallbackRule = rules[0] || NOV_2026_SHIFT_RULES[0];
  return {
    code: fallbackRule.code,
    badge: `DINAS ${fallbackRule.code}`,
    timeLabel: fallbackRule.timeLabel,
    desc: `${fallbackRule.shortLabel} WITA`,
    dayOffset: 0,
  };
}

export async function fetchSyncedRosterFromGoogleSheet(
  customTab: string,
  currentRoster: RosterData,
  decOnwardsRules: ShiftRule[] | null,
): Promise<{
  roster: RosterData | null;
  newDecRules: ShiftRule[] | null;
  statusNote: string;
}> {
  const wita = getWitaClockParts(new Date());
  const candidates = buildMonthlySheetTabCandidates(wita.month, wita.year);
  const primaryExpectedTab = candidates[0];

  let chosenRoster: RosterData | null = null;
  let statusNote = '';
  let newDecRules = decOnwardsRules;

  const getFingerprint = (r: RosterData | null) =>
    r && Array.isArray(r.staffShifts) ? JSON.stringify(r.staffShifts) : '';

  if (customTab.trim()) {
    const [defaultTable, customTable] = await Promise.all([
      fetchGvizSheetTable(''),
      fetchGvizSheetTable(customTab.trim()),
    ]);
    const defaultRoster = parseGvizTableToRoster(
      defaultTable,
      { sheetTab: 'Tab #1' },
      currentRoster.month,
      currentRoster.year,
    );
    const parsedCustom = parseGvizTableToRoster(
      customTable,
      { fallbackMonth: wita.month, fallbackYear: wita.year, sheetTab: customTab.trim() },
      currentRoster.month,
      currentRoster.year,
    );
    if (parsedCustom) {
      chosenRoster = parsedCustom;
      statusNote = `Tab Aktif: ${customTab.trim()} (Manual)`;
      if (
        defaultRoster &&
        getFingerprint(parsedCustom) === getFingerprint(defaultRoster) &&
        parsedCustom.month !== wita.month
      ) {
        statusNote = `Tab "${customTab.trim()}" tidak ditemukan — memakai Tab #1`;
      }
    }
  } else {
    const [defaultTable, firstCandTable] = await Promise.all([
      fetchGvizSheetTable(''),
      fetchGvizSheetTable(primaryExpectedTab),
    ]);

    const defaultRoster = parseGvizTableToRoster(
      defaultTable,
      { sheetTab: 'Tab #1' },
      currentRoster.month,
      currentRoster.year,
    );
    const defaultFp = getFingerprint(defaultRoster);

    for (let i = 0; i < candidates.length; i++) {
      const candName = candidates[i];
      const candTable = i === 0 ? firstCandTable : await fetchGvizSheetTable(candName, 5500);
      const candRoster = parseGvizTableToRoster(
        candTable,
        { fallbackMonth: wita.month, fallbackYear: wita.year, sheetTab: candName },
        currentRoster.month,
        currentRoster.year,
      );
      if (!candRoster) continue;

      const candFp = getFingerprint(candRoster);
      const differsFromFirstTab = Boolean(defaultFp && candFp !== defaultFp);
      const headerMatchesCurrentWita = candRoster.month === wita.month && candRoster.year === wita.year;

      if (differsFromFirstTab || headerMatchesCurrentWita) {
        candRoster.month = wita.month;
        candRoster.year = wita.year;
        candRoster.sheetTab = candName;
        chosenRoster = candRoster;
        statusNote = `Tab Aktif: ${candName} · Otomatis WITA`;
        break;
      }
    }

    if (!chosenRoster && defaultRoster) {
      chosenRoster = defaultRoster;
      statusNote = `Tab "${primaryExpectedTab}" belum ada — menampilkan Tab #1`;
    }
  }

  if (chosenRoster) {
    const isDec2026OrLater =
      chosenRoster.year > 2026 || (chosenRoster.year === 2026 && chosenRoster.month >= 12);

    if (isDec2026OrLater && Array.isArray(chosenRoster.shiftRules) && chosenRoster.shiftRules.length > 0) {
      newDecRules = chosenRoster.shiftRules;
      try {
        localStorage.setItem(DEC_ONWARDS_RULES_STORAGE_KEY, JSON.stringify(newDecRules));
      } catch {}
    } else if (isDec2026OrLater && (!chosenRoster.shiftRules || chosenRoster.shiftRules.length === 0)) {
      if (!newDecRules) {
        const decTable = await fetchGvizSheetTable('DES 26', 6000);
        const decParsed = parseGvizTableToRoster(
          decTable,
          { fallbackMonth: 12, fallbackYear: 2026, sheetTab: 'DES 26' },
          12,
          2026,
        );
        if (decParsed && Array.isArray(decParsed.shiftRules) && decParsed.shiftRules.length > 0) {
          newDecRules = decParsed.shiftRules;
          try {
            localStorage.setItem(DEC_ONWARDS_RULES_STORAGE_KEY, JSON.stringify(newDecRules));
          } catch {}
        }
      }
      if (newDecRules) {
        chosenRoster.shiftRules = newDecRules;
      }
    }
  }

  return { roster: chosenRoster, newDecRules, statusNote };
}
