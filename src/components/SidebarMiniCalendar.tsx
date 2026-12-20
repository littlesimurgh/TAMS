import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { getHolidayMapForMonth } from '../data/indoHolidays';
import { INDO_MONTHS_FULL } from '../data/stationData';
import type { WitaClockParts } from '../utils/scheduleSync';

interface SidebarMiniCalendarProps {
  witaParts: WitaClockParts;
}

const WEEKDAY_HEADERS = ['Ah', 'Sn', 'Sl', 'Rb', 'Km', 'Jm', 'Sb'] as const;

export const SidebarMiniCalendar: React.FC<SidebarMiniCalendarProps> = ({ witaParts }) => {
  const [viewYear, setViewYear] = useState(witaParts.year);
  const [viewMonth, setViewMonth] = useState(witaParts.month);
  const [isFollowingCurrent, setIsFollowingCurrent] = useState(true);

  // Otomatis mengikuti bulan WITA aktif ketika bulan berganti
  useEffect(() => {
    if (isFollowingCurrent) {
      setViewYear(witaParts.year);
      setViewMonth(witaParts.month);
    }
  }, [isFollowingCurrent, witaParts.month, witaParts.year]);

  const holidayMap = useMemo(
    () => getHolidayMapForMonth(viewYear, viewMonth),
    [viewYear, viewMonth],
  );

  const monthHolidays = useMemo(
    () => Array.from(holidayMap.values()).sort((a, b) => a.day - b.day),
    [holidayMap],
  );

  const calendarCells = useMemo(() => {
    const firstDayOfWeek = new Date(Date.UTC(viewYear, viewMonth - 1, 1)).getUTCDay(); // 0 = Ahad
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();
    const cells: Array<number | null> = [];

    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push(day);
    }
    return cells;
  }, [viewYear, viewMonth]);

  const isViewingCurrentMonth =
    viewYear === witaParts.year && viewMonth === witaParts.month;

  const shiftMonth = (delta: number) => {
    const next = new Date(Date.UTC(viewYear, viewMonth - 1 + delta, 1));
    const nextY = next.getUTCFullYear();
    const nextM = next.getUTCMonth() + 1;
    setViewYear(nextY);
    setViewMonth(nextM);
    setIsFollowingCurrent(nextY === witaParts.year && nextM === witaParts.month);
  };

  const goToCurrentMonth = () => {
    setViewYear(witaParts.year);
    setViewMonth(witaParts.month);
    setIsFollowingCurrent(true);
  };

  const monthLabel = `${INDO_MONTHS_FULL[viewMonth - 1] || ''} ${viewYear}`;

  return (
    <div
      aria-label={`Kalender ${monthLabel}`}
      className="rounded-xl bg-slate-50/90 dark:bg-slate-800/45 border border-slate-200/80 dark:border-slate-700/60 px-2.5 py-2.5 select-none"
    >
      {/* Header Bulan */}
      <div className="flex items-center justify-between gap-1 mb-2 px-0.5">
        <button
          type="button"
          onClick={goToCurrentMonth}
          disabled={isViewingCurrentMonth}
          className={`text-[11.5px] font-bold tracking-tight truncate ${
            isViewingCurrentMonth
              ? 'text-slate-800 dark:text-slate-100 cursor-default'
              : 'text-sky-700 dark:text-sky-300 hover:underline cursor-pointer'
          }`}
          title={
            isViewingCurrentMonth
              ? `Bulan aktif (WITA): ${monthLabel}`
              : 'Kembali ke bulan saat ini'
          }
        >
          {monthLabel}
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="w-5 h-5 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer"
            aria-label="Bulan sebelumnya"
            title="Bulan sebelumnya"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="w-5 h-5 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer"
            aria-label="Bulan berikutnya"
            title="Bulan berikutnya"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Nama Hari (Ahad – Sabtu) */}
      <div className="grid grid-cols-7 gap-y-0.5 text-center mb-1">
        {WEEKDAY_HEADERS.map((label, idx) => {
          const isWeekendHeader = idx === 0 || idx === 6;
          return (
            <span
              key={label}
              className={`text-[9.5px] font-semibold leading-none py-0.5 ${
                isWeekendHeader
                  ? 'text-rose-500 dark:text-rose-400'
                  : 'text-slate-400 dark:text-slate-500'
              }`}
            >
              {label}
            </span>
          );
        })}
      </div>

      {/* Grid Tanggal */}
      <div className="grid grid-cols-7 gap-0.5 text-center">
        {calendarCells.map((day, idx) => {
          if (day === null) {
            return <span key={`empty-${idx}`} className="h-6" aria-hidden="true" />;
          }

          const colIdx = idx % 7;
          const isWeekend = colIdx === 0 || colIdx === 6;
          const isToday = isViewingCurrentMonth && day === witaParts.day;
          const holiday = holidayMap.get(day);

          const titleParts: string[] = [];
          if (isToday) titleParts.push('Hari ini (WITA)');
          if (holiday) titleParts.push(holiday.label);
          else if (colIdx === 0) titleParts.push('Ahad');
          else if (colIdx === 6) titleParts.push('Sabtu');

          let cellClass = 'text-slate-700 dark:text-slate-300 font-medium';
          if (isToday) {
            cellClass = 'bg-sky-600 text-white font-bold shadow-xs';
          } else if (holiday) {
            cellClass =
              holiday.kind === 'nasional'
                ? 'bg-rose-100/80 dark:bg-rose-500/18 text-rose-600 dark:text-rose-400 font-bold'
                : 'bg-rose-50/90 dark:bg-rose-500/10 text-rose-500 dark:text-rose-300 font-semibold';
          } else if (isWeekend) {
            cellClass = 'text-rose-500 dark:text-rose-400 font-medium';
          }

          return (
            <span
              key={day}
              title={titleParts.length > 0 ? `${day} ${monthLabel} — ${titleParts.join(' · ')}` : undefined}
              className={`relative h-6 w-full inline-flex items-center justify-center rounded-md font-mono tabular-nums text-[10.5px] leading-none transition-colors ${cellClass}`}
            >
              {day}
              {holiday && (
                <span
                  aria-hidden="true"
                  className={`absolute bottom-[2px] w-1 h-1 rounded-full ${
                    isToday
                      ? 'bg-rose-200'
                      : holiday.kind === 'nasional'
                        ? 'bg-rose-500 dark:bg-rose-400'
                        : 'bg-rose-400/80 dark:bg-rose-300/80'
                  }`}
                />
              )}
            </span>
          );
        })}
      </div>

      {/* Keterangan Hari Besar Bulan Ini */}
      {monthHolidays.length > 0 && (
        <div className="mt-2 pt-2 border-t border-slate-200/80 dark:border-slate-700/60 space-y-1 max-h-[76px] overflow-y-auto pr-0.5">
          {monthHolidays.map((item) => (
            <div
              key={`${item.day}-${item.label}`}
              className="flex items-start gap-1.5 text-[10px] leading-tight"
              title={`${item.day} ${INDO_MONTHS_FULL[viewMonth - 1]}: ${item.label}`}
            >
              <span
                className={`font-mono tabular-nums font-bold shrink-0 w-4 text-right ${
                  item.kind === 'nasional'
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-rose-500/85 dark:text-rose-300'
                }`}
              >
                {item.day}
              </span>
              <span className="text-slate-600 dark:text-slate-300 truncate">
                {item.label}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
