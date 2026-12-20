const WITA_OFFSET_MS = 8 * 60 * 60 * 1000;
const WITA_INPUT_REGEX = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

function pad2(num: number): string {
  return String(num).padStart(2, '0');
}

/**
 * Formats a Date as YYYY-MM-DDTHH:mm in WITA (UTC+8) for datetime-local inputs.
 */
export function toWitaDateTimeInputValue(date: Date): string {
  const shifted = new Date(date.getTime() + WITA_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = pad2(shifted.getUTCMonth() + 1);
  const day = pad2(shifted.getUTCDate());
  const hour = pad2(shifted.getUTCHours());
  const minute = pad2(shifted.getUTCMinutes());
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

/**
 * Parses a datetime-local string (interpreted strictly as WITA / UTC+8) into a UTC ISO string.
 * Returns null if the format or calendar date/time is invalid.
 */
export function parseWitaDateTimeInputToIso(value: string): string | null {
  const match = value.trim().match(WITA_INPUT_REGEX);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }

  // Verify exact calendar date (prevents rollover like Feb 31 -> Mar 3)
  const checkUtc = new Date(Date.UTC(year, month - 1, day, hour, minute, 0, 0));
  if (
    checkUtc.getUTCFullYear() !== year ||
    checkUtc.getUTCMonth() !== month - 1 ||
    checkUtc.getUTCDate() !== day
  ) {
    return null;
  }

  const realUtcMs = checkUtc.getTime() - WITA_OFFSET_MS;
  return new Date(realUtcMs).toISOString();
}

/**
 * Returns the nearest upcoming :00 or :30 mark in WITA strictly after baseDate.
 */
export function getNearestWitaSlot(targetMinute: 0 | 30, baseDate: Date = new Date()): Date {
  const shifted = new Date(baseDate.getTime() + WITA_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth();
  const day = shifted.getUTCDate();
  const hour = shifted.getUTCHours();

  let candidateShiftedMs = Date.UTC(year, month, day, hour, targetMinute, 0, 0);
  if (candidateShiftedMs <= shifted.getTime()) {
    candidateShiftedMs += 60 * 60 * 1000;
  }

  return new Date(candidateShiftedMs - WITA_OFFSET_MS);
}

/**
 * Formats an ISO timestamp in WITA (Asia/Makassar) with optional seconds.
 */
export function formatWitaTimestamp(
  iso: string | null,
  options?: { includeSeconds?: boolean },
): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';

  const formatter = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: options?.includeSeconds ? '2-digit' : undefined,
    hour12: false,
  });

  return `${formatter.format(parsed).replace(/\./g, ':')} WITA`;
}

/**
 * Formats an ISO timestamp in compact UTC for quick cross-checking with WMO headers.
 */
export function formatUtcTimestamp(iso: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';

  const formatter = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  return `${formatter.format(parsed).replace(/\./g, ':')} UTC`;
}
