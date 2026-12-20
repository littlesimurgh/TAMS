import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Archive,
  Bell,
  BellOff,
  Calendar,
  ChevronDown,
  Clock,
  CloudLightning,
  ExternalLink,
  FileText,
  LogOut,
  Menu,
  MessageSquarePlus,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  RefreshCw,
  Send,
  Sun,
  X,
} from 'lucide-react';
import {
  FOD_STAFF_LIST,
  INDO_DAYS,
  INDO_MONTHS_FULL,
  INDO_MONTHS_SHORT,
  SCHEDULE_SHEET_EDIT_URL,
} from '../data/stationData';
import type { GtsQueueHealth } from '../lib/supabase';
import type { AppPage, RosterData, ShiftRule, ToastType } from '../types/qam';
import {
  ActiveShiftInfo,
  buildMonthlySheetTabCandidates,
  getEffectiveShiftRules,
  WitaClockParts,
} from '../utils/scheduleSync';
import {
  buildBirthdayBannerMessage,
  getTodayBirthdayStaff,
  isStaffNameBirthdayToday,
  normalizeBirthdayKey,
} from '../utils/birthday';
import { BmkgEmblem } from './BmkgEmblem';
import { DemoBanner } from './DemoModeUI';
import { FeedbackModal } from './FeedbackModal';
import { SidebarMiniCalendar } from './SidebarMiniCalendar';

interface WorkspaceShellProps {
  activePage: AppPage;
  onSelectPage: (page: AppPage) => void;
  archiveCount: number;
  awsStatus: 'idle' | 'loading' | 'online' | 'offline';
  gtsHealth: GtsQueueHealth;
  onOpenGtsQueue: () => void;
  witaClockStr: string;
  utcClockStr: string;
  witaParts: WitaClockParts;
  shiftInfo: ActiveShiftInfo;
  onDutyNames: string[];
  activeRoster: RosterData;
  prevMonthRoster: RosterData | null;
  decOnwardsRules: ShiftRule[] | null;
  scheduleSyncState: 'syncing' | 'ok' | 'cached';
  scheduleStatusNote: string;
  customSheetTab: string;
  onApplyCustomSheetTab: (tab: string) => void;
  onRefreshSchedule: () => void;
  currentSlotLabel: string;
  currentSlotArchived: boolean;
  reminderEnabled: boolean;
  onToggleReminder: () => void;
  reminderCountdown: string | null;
  onToggleTheme: () => void;
  onLogout: () => void;
  onToast: (msg: string, type?: ToastType) => void;
  isDemoMode?: boolean;
  onExitDemo?: () => void;
  children: React.ReactNode;
}

export const WorkspaceShell: React.FC<WorkspaceShellProps> = ({
  activePage,
  onSelectPage,
  archiveCount,
  awsStatus,
  gtsHealth,
  onOpenGtsQueue,
  witaClockStr,
  utcClockStr,
  witaParts,
  shiftInfo,
  onDutyNames,
  activeRoster,
  prevMonthRoster,
  decOnwardsRules,
  scheduleSyncState,
  scheduleStatusNote,
  customSheetTab,
  onApplyCustomSheetTab,
  onRefreshSchedule,
  currentSlotLabel,
  currentSlotArchived,
  reminderEnabled,
  onToggleReminder,
  reminderCountdown,
  onToggleTheme,
  onLogout,
  onToast,
  isDemoMode = false,
  onExitDemo,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarHidden, setSidebarHidden] = useState<boolean>(() => {
    try {
      return localStorage.getItem('stamet_sidebar_hidden') === '1';
    } catch {
      return false;
    }
  });
  const [rosterOpen, setRosterOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [tabInput, setTabInput] = useState(customSheetTab);
  const [dismissedBirthdayDateKey, setDismissedBirthdayDateKey] = useState('');

  const todayWitaDateKey = `${witaParts.year}-${String(witaParts.month).padStart(2, '0')}-${String(witaParts.day).padStart(2, '0')}`;

  const birthdayStaffToday = useMemo(
    () => getTodayBirthdayStaff(FOD_STAFF_LIST, { month: witaParts.month, day: witaParts.day }),
    [witaParts.month, witaParts.day],
  );

  const birthdayNameSet = useMemo(
    () => new Set(birthdayStaffToday.map((item) => normalizeBirthdayKey(item.name))),
    [birthdayStaffToday],
  );

  const showBirthdayBanner =
    birthdayStaffToday.length > 0 && dismissedBirthdayDateKey !== todayWitaDateKey;

  const renderStaffNameWithBirthday = (name: string) => {
    const hasBirthday = isStaffNameBirthdayToday(name, birthdayNameSet);
    return (
      <>
        {name}
        {hasBirthday && (
          <span
            className="ml-1 inline-block"
            role="img"
            aria-label="Berulang tahun hari ini"
            title="Berulang tahun hari ini"
          >
            🎂
          </span>
        )}
      </>
    );
  };

  const renderStaffNamesList = (names: string[], separator: string) =>
    names.map((name, idx) => (
      <React.Fragment key={`${name}-${idx}`}>
        {idx > 0 && separator}
        {renderStaffNameWithBirthday(name)}
      </React.Fragment>
    ));

  const toggleSidebar = () => {
    setSidebarHidden((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('stamet_sidebar_hidden', next ? '1' : '0');
      } catch {}
      return next;
    });
  };

  const pageLabels: Record<AppPage, string> = {
    qam: 'QAM',
    pd: 'Peringatan Dini',
    archive: 'Arsip Laporan',
    aws: 'AWS Live',
    gts: 'Auto-GTS',
  };

  const dayName = INDO_DAYS[witaParts.dayOfWeek];
  const monthShort = INDO_MONTHS_SHORT[witaParts.month - 1];
  const dateLabel = `${dayName}, ${String(witaParts.day).padStart(2, '0')} ${monthShort} ${witaParts.year}`;
  const expectedTabHint = buildMonthlySheetTabCandidates(witaParts.month, witaParts.year)[0];

  const effectiveRules = getEffectiveShiftRules(activeRoster, witaParts, decOnwardsRules);

  const getStaffForDay = (roster: RosterData | null, dayNum: number) => {
    if (!roster || !Array.isArray(roster.staffShifts) || dayNum < 1) return [];
    return roster.staffShifts
      .map((entry) => {
        const staff = FOD_STAFF_LIST[entry.staffIndex];
        if (!staff) return null;
        return {
          staffIndex: entry.staffIndex,
          name: staff.name,
          code: (entry.shifts?.[dayNum] || '-').toUpperCase(),
        };
      })
      .filter((x): x is { staffIndex: number; name: string; code: string } => Boolean(x));
  };

  const todayEntries = getStaffForDay(activeRoster, witaParts.day);
  let lookupEntries = todayEntries;
  if (shiftInfo.dayOffset === -1) {
    if (witaParts.day > 1) {
      lookupEntries = getStaffForDay(activeRoster, witaParts.day - 1);
    } else if (prevMonthRoster) {
      const prevLast = new Date(Date.UTC(witaParts.year, witaParts.month - 1, 0)).getUTCDate();
      lookupEntries = getStaffForDay(prevMonthRoster, prevLast);
    }
  } else if (shiftInfo.dayOffset === 1) {
    const tmr = getStaffForDay(activeRoster, witaParts.day + 1);
    if (tmr.length > 0) lookupEntries = tmr;
  }

  let lanjutanOnDuty = lookupEntries.filter((x) => x.code === shiftInfo.code);
  if (lanjutanOnDuty.length === 0 && lookupEntries !== todayEntries) {
    lanjutanOnDuty = todayEntries.filter((x) => x.code === shiftInfo.code);
  }

  const opRulesSorted = effectiveRules
    .filter((r) => r.isOperational)
    .slice()
    .sort((a, b) => a.startMin - b.startMin);
  const supRulesSorted = effectiveRules
    .filter((r) => !r.isOperational)
    .slice()
    .sort((a, b) => a.startMin - b.startMin);
  const orderedRules: { code: string; isOperational: boolean; shortLabel: string }[] = [
    ...opRulesSorted,
    ...supRulesSorted,
  ];

  ['F1', 'F2', 'PD'].forEach((extraCode) => {
    if (!orderedRules.some((r) => r.code === extraCode) && todayEntries.some((e) => e.code === extraCode)) {
      orderedRules.push({
        code: extraCode,
        isOperational: false,
        shortLabel: extraCode === 'PD' ? 'Pengolahan Data' : `Forecaster ${extraCode}`,
      });
    }
  });

  const gtsAlertTotal = gtsHealth.failedCount + gtsHealth.overdueCount;

  const navItems: {
    id: AppPage;
    label: string;
    icon: React.ReactNode;
    meta?: string;
    liveDot?: 'online' | 'offline' | 'loading' | 'idle';
    gtsIndicator?: 'failed' | 'overdue' | 'pending' | null;
  }[] = [
    { id: 'qam', label: 'QAM', icon: <FileText className="w-4 h-4 shrink-0" /> },
    { id: 'pd', label: 'Peringatan Dini', icon: <CloudLightning className="w-4 h-4 shrink-0" /> },
    {
      id: 'aws',
      label: 'AWS Live',
      icon: <Radio className="w-4 h-4 shrink-0" />,
      liveDot: awsStatus,
    },
    {
      id: 'gts',
      label: 'Auto-GTS',
      icon: <Send className="w-4 h-4 shrink-0" />,
      gtsIndicator:
        gtsHealth.failedCount > 0
          ? 'failed'
          : gtsHealth.overdueCount > 0
            ? 'overdue'
            : gtsHealth.upcomingPendingCount > 0
              ? 'pending'
              : null,
    },
    {
      id: 'archive',
      label: 'Arsip Laporan',
      icon: <Archive className="w-4 h-4 shrink-0" />,
      meta: String(archiveCount),
    },
  ];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full justify-between p-4 gap-3 overflow-hidden">
      <div className="flex flex-col min-h-0 flex-1 overflow-y-auto">
        {/* Brand Zone */}
        <div className="flex items-center justify-between gap-2 px-2 py-2 mb-5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-500/15 border border-sky-200/80 dark:border-sky-400/25 flex items-center justify-center shrink-0 p-1">
              <BmkgEmblem className="w-7 h-7" clipId="sidebarBmkgClip" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 dark:text-white tracking-tight truncate">
                Stamet Tardamu
              </div>
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                WATS · 97380
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleSidebar}
            className="hidden lg:inline-flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            title="Sembunyikan bilah samping"
            aria-label="Sembunyikan bilah samping"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex flex-col gap-1" aria-label="Menu Utama">
          {navItems.map((item) => {
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectPage(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-sky-600 text-white shadow-sm shadow-sky-600/20 font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {item.meta !== undefined && (
                  <span
                    className={`font-mono tabular-nums text-xs ${
                      isActive ? 'text-sky-100' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {item.meta}
                  </span>
                )}
                {item.liveDot && (
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      item.liveDot === 'online'
                        ? isActive
                          ? 'bg-emerald-200 animate-pulse'
                          : 'bg-emerald-500 animate-pulse'
                        : item.liveDot === 'loading'
                          ? 'bg-amber-400 animate-pulse'
                          : item.liveDot === 'offline'
                            ? 'bg-rose-500'
                            : 'bg-slate-400'
                    }`}
                    title={`Status AWS: ${item.liveDot}`}
                  />
                )}
                {item.gtsIndicator === 'failed' && (
                  <span
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-mono tabular-nums text-[10px] font-bold shrink-0 ${
                      isActive
                        ? 'bg-rose-500 text-white'
                        : 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/35'
                    }`}
                    title={`Auto-GTS: ${gtsHealth.failedCount} gagal (24 jam terakhir)${
                      gtsHealth.overdueCount > 0 ? `, ${gtsHealth.overdueCount} telat` : ''
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
                    <span>{gtsAlertTotal}</span>
                  </span>
                )}
                {item.gtsIndicator === 'overdue' && (
                  <span
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-mono tabular-nums text-[10px] font-bold shrink-0 ${
                      isActive
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/35'
                    }`}
                    title={`Auto-GTS: ${gtsHealth.overdueCount} antrean pending melewati jadwal (>2 menit)`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
                    <span>{gtsHealth.overdueCount}</span>
                  </span>
                )}
                {item.gtsIndicator === 'pending' && (
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      isActive ? 'bg-emerald-200' : 'bg-emerald-500'
                    }`}
                    title={`Auto-GTS normal (${gtsHealth.upcomingPendingCount} antrean menunggu jadwal)`}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Kalender Bulan Berjalan (otomatis WITA) */}
        <div className="mt-4 pt-4 border-t border-slate-200/70 dark:border-slate-800/80">
          <SidebarMiniCalendar witaParts={witaParts} />
        </div>
      </div>

      {/* Sidebar Footer: Dual Clock + Active Duty Roster Trigger */}
      <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-3 shrink-0">
        <div className="px-2">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
            {dateLabel}
          </div>
          <div className="font-mono tabular-nums text-xs font-bold text-slate-900 dark:text-amber-300">
            {witaClockStr}
          </div>
          <div className="font-mono tabular-nums text-xs font-semibold text-sky-700 dark:text-sky-300 mt-0.5">
            {utcClockStr}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setRosterOpen(true)}
          className="w-full text-left px-3 py-2.5 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 hover:bg-slate-200/70 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 transition-colors"
        >
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
            <span className="flex items-center gap-1.5">
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  scheduleSyncState === 'syncing'
                    ? 'bg-amber-400 animate-pulse'
                    : scheduleSyncState === 'ok'
                      ? 'bg-emerald-500'
                      : 'bg-amber-500'
                }`}
              />
              <span>{shiftInfo.badge}</span>
            </span>
            <ChevronDown className="w-3.5 h-3.5 opacity-70" />
          </div>
          <div className="flex items-center gap-1 text-xs font-semibold text-slate-900 dark:text-white mt-0.5 min-w-0">
            {onDutyNames.length === 1 ? (
              <>
                <span className="truncate">{onDutyNames[0]}</span>
                {isStaffNameBirthdayToday(onDutyNames[0], birthdayNameSet) && (
                  <span
                    className="shrink-0"
                    role="img"
                    aria-label="Berulang tahun hari ini"
                    title="Berulang tahun hari ini"
                  >
                    🎂
                  </span>
                )}
              </>
            ) : (
              <span className="truncate">
                {onDutyNames.length > 0 ? renderStaffNamesList(onDutyNames, ' & ') : 'Sesuai Jadwal Stasiun'}
              </span>
            )}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
            {shiftInfo.timeLabel} WITA · Lihat jadwal
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            setFeedbackOpen(true);
          }}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-sky-700 dark:hover:text-sky-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-transparent hover:border-slate-200 dark:hover:border-slate-700/80 transition-colors cursor-pointer"
        >
          <MessageSquarePlus className="w-3.5 h-3.5 shrink-0" />
          <span>Laporkan</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {isDemoMode && onExitDemo && <DemoBanner onExitDemo={onExitDemo} />}

      <div className="flex-1 flex min-h-0">
        {/* Desktop Sidebar */}
        <aside
          aria-hidden={sidebarHidden}
          className={`hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:bottom-0 ${
            isDemoMode ? 'lg:top-10' : 'lg:top-0'
          } bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 z-30 transition-transform duration-200 ${
            sidebarHidden ? 'lg:-translate-x-full lg:pointer-events-none' : 'lg:translate-x-0'
          }`}
        >
          {renderSidebarContent()}
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 h-full z-10">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="absolute top-3.5 right-3.5 p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Tutup menu"
              >
                <X className="w-4 h-4" />
              </button>
              {renderSidebarContent()}
            </aside>
          </div>
        )}

        {/* Main Content Shell */}
        <div
          className={`flex-1 flex flex-col min-w-0 min-h-0 transition-[padding] duration-200 ${
            sidebarHidden ? 'lg:pl-0' : 'lg:pl-64'
          }`}
        >
          {/* Clean Single-Row Top Bar */}
          <header
            className={`sticky ${
              isDemoMode ? 'top-10' : 'top-0'
            } z-20 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4`}
          >
            {/* Zone 1: Mobile trigger / Desktop sidebar toggle + Breadcrumb */}
            <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Buka navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            {sidebarHidden && (
              <button
                type="button"
                onClick={toggleSidebar}
                className="hidden lg:inline-flex items-center justify-center p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title="Tampilkan bilah samping"
                aria-label="Tampilkan bilah samping"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            )}
            <div className="flex items-center gap-2 text-sm min-w-0 whitespace-nowrap">
              <span className="hidden sm:inline text-slate-500 dark:text-slate-400">
                Stamet Tardamu
              </span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700">/</span>
              <h1 className="font-semibold text-slate-900 dark:text-white truncate">
                {pageLabels[activePage]}
              </h1>
            </div>
          </div>

          {/* Zone 2 & 3: GTS Alert Badges, Alarm Toggle, Theme, Logout */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {gtsHealth.failedCount > 0 && (
              <button
                type="button"
                onClick={onOpenGtsQueue}
                className="h-9 inline-flex items-center gap-1.5 px-2.5 sm:px-3 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white border border-rose-500/70 shadow-sm shadow-rose-600/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title={`Ada ${gtsHealth.failedCount} sandi GTS gagal dalam 24 jam terakhir. Klik untuk membuka tab Antrean Bot (Supabase).`}
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0 animate-pulse" />
                <span className="hidden sm:inline font-mono tabular-nums">
                  GTS Gagal: {gtsHealth.failedCount}
                </span>
                <span className="sm:hidden font-mono tabular-nums">
                  Gagal: {gtsHealth.failedCount}
                </span>
              </button>
            )}

            {gtsHealth.overdueCount > 0 && (
              <button
                type="button"
                onClick={onOpenGtsQueue}
                className="h-9 inline-flex items-center gap-1.5 px-2.5 sm:px-3 rounded-xl text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-slate-950 border border-amber-400/80 shadow-sm shadow-amber-500/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title={`Ada ${gtsHealth.overdueCount} antrean pending melewati jadwal (>2 menit). Periksa bot CMD atau koneksi internet. Klik untuk membuka tab Antrean Bot (Supabase).`}
              >
                <Clock className="w-3.5 h-3.5 shrink-0 animate-pulse" />
                <span className="hidden sm:inline font-mono tabular-nums">
                  GTS Telat: {gtsHealth.overdueCount}
                </span>
                <span className="sm:hidden font-mono tabular-nums">
                  Telat: {gtsHealth.overdueCount}
                </span>
              </button>
            )}

            {/* Observation Reminder Icon Toggle */}
            <button
              type="button"
              onClick={onToggleReminder}
              aria-pressed={reminderEnabled}
              aria-label={
                reminderEnabled
                  ? `Pengingat observasi aktif${reminderCountdown ? ` (${reminderCountdown})` : ''}`
                  : 'Pengingat observasi nonaktif'
              }
              className={`h-9 w-9 inline-flex items-center justify-center rounded-xl border transition-all shrink-0 cursor-pointer ${
                reminderCountdown
                  ? 'bg-amber-400 dark:bg-amber-500/25 text-slate-950 dark:text-amber-300 border-amber-400 dark:border-amber-400/70 shadow-sm shadow-amber-400/40 dark:shadow-[0_0_12px_rgba(251,191,36,0.4)] animate-pulse'
                  : reminderEnabled
                    ? 'bg-sky-500 dark:bg-sky-500/25 text-white dark:text-sky-300 border-sky-500 dark:border-sky-400/70 shadow-sm shadow-sky-500/35 dark:shadow-[0_0_12px_rgba(56,189,248,0.38)] hover:bg-sky-400 dark:hover:bg-sky-500/35'
                    : 'bg-slate-200/70 dark:bg-slate-900 text-slate-400 dark:text-slate-600 border-slate-200 dark:border-slate-800 hover:text-slate-600 dark:hover:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800/80'
              }`}
              title={
                reminderCountdown
                  ? `Pengingat aktif (${reminderCountdown}) — klik untuk mematikan`
                  : reminderEnabled
                    ? 'Pengingat observasi aktif (:00 & :30 UTC) — klik untuk mematikan'
                    : 'Pengingat observasi nonaktif — klik untuk mengaktifkan'
              }
            >
              {reminderEnabled ? (
                <Bell className="w-4 h-4 shrink-0" />
              ) : (
                <BellOff className="w-4 h-4 shrink-0" />
              )}
            </button>

            {sidebarHidden && (
              <button
                type="button"
                onClick={() => setFeedbackOpen(true)}
                className="hidden lg:inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-sky-500/15 text-slate-600 dark:text-slate-300 hover:text-sky-700 dark:hover:text-sky-300 border border-slate-200 dark:border-slate-700 transition-colors shrink-0 cursor-pointer"
                title="Lapor Bug / Saran"
                aria-label="Lapor Bug / Saran"
              >
                <MessageSquarePlus className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onToggleTheme}
              className="h-9 w-9 inline-flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-700 dark:text-amber-300 border border-slate-200 dark:border-slate-700 transition-colors shrink-0"
              title="Ganti Mode Terang / Gelap"
              aria-label="Ganti Tema"
            >
              <Sun className="w-4 h-4 hidden dark:block" />
              <Moon className="w-4 h-4 block dark:hidden" />
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="h-9 inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-500/15 text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 border border-slate-200 dark:border-slate-700 transition-colors whitespace-nowrap shrink-0"
              title="Keluar dari sesi"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </header>

        {/* Active Page Body */}
        <div
          className={`flex-1 w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 ${
            sidebarHidden ? 'max-w-none' : 'max-w-[1440px]'
          }`}
        >
          {showBirthdayBanner && (
            <div
              role="status"
              aria-live="polite"
              className="mb-4 flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-50 via-rose-50/80 to-amber-50 dark:from-amber-500/12 dark:via-rose-500/10 dark:to-amber-500/12 border border-amber-300/70 dark:border-amber-400/30 text-amber-950 dark:text-amber-100 shadow-xs"
            >
              <p className="text-xs sm:text-[13px] font-medium leading-snug">
                {buildBirthdayBannerMessage(birthdayStaffToday.map((item) => item.name))}
              </p>
              <button
                type="button"
                onClick={() => setDismissedBirthdayDateKey(todayWitaDateKey)}
                className="p-1 rounded-lg text-amber-700/80 dark:text-amber-300/80 hover:text-amber-950 dark:hover:text-amber-100 hover:bg-amber-200/60 dark:hover:bg-amber-400/20 transition-colors shrink-0 cursor-pointer"
                title="Tutup ucapan ulang tahun"
                aria-label="Tutup ucapan ulang tahun"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {children}
        </div>
      </div>

      {/* Roster Schedule Modal / Drawer */}
      {rosterOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setRosterOpen(false)}
          />
          <div className="relative z-10 w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 p-5 text-xs">
            <div className="flex items-start justify-between gap-3 pb-3 mb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  <span>Jadwal Dinas Hari Ini</span>
                </h2>
                <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {dateLabel} ·{' '}
                  {activeRoster.sheetTab
                    ? `Tab ${activeRoster.sheetTab}`
                    : `Sheet ${INDO_MONTHS_FULL[(activeRoster.month || witaParts.month) - 1] || monthShort} ${activeRoster.year || witaParts.year}`}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onRefreshSchedule}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-500/25 font-semibold transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${scheduleSyncState === 'syncing' ? 'animate-spin' : ''}`} />
                  <span>Sync</span>
                </button>
                <a
                  href={SCHEDULE_SHEET_EDIT_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-300 font-medium transition-colors"
                >
                  <span>Sheet</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={() => setRosterOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  aria-label="Tutup jadwal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5 max-h-72 overflow-y-auto pr-1">
              {shiftInfo.dayOffset === -1 && lanjutanOnDuty.length > 0 && (
                <div className="px-3 py-2 rounded-xl border bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-2">
                  <span className="font-semibold shrink-0">
                    Dinas {shiftInfo.code} Lanjutan ({shiftInfo.timeLabel})
                  </span>
                  <span className="font-medium text-right truncate">
                    {renderStaffNamesList(
                      lanjutanOnDuty.map((m) => m.name),
                      ', ',
                    )}
                  </span>
                </div>
              )}

              {orderedRules.map((rule) => {
                const matched = todayEntries.filter((e) => e.code === rule.code);
                if (matched.length === 0 && !rule.isOperational) return null;
                const isCurrent = rule.code === shiftInfo.code && shiftInfo.dayOffset === 0;
                return (
                  <div
                    key={rule.code}
                    className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 ${
                      isCurrent
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-200'
                        : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200/70 dark:border-slate-700/70 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <span className="font-semibold shrink-0">{rule.shortLabel || rule.code}</span>
                    <span className="font-medium text-right truncate">
                      {matched.length > 0
                        ? renderStaffNamesList(
                            matched.map((m) => m.name),
                            ', ',
                          )
                        : '-'}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mt-3.5 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
              <input
                type="text"
                value={tabInput}
                onChange={(e) => setTabInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    onApplyCustomSheetTab(tabInput.trim());
                  }
                }}
                placeholder={`Tab Sheet (Auto: ${expectedTabHint})`}
                className="flex-1 min-w-0 font-mono bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 focus:border-sky-500 outline-none"
              />
              <button
                type="button"
                onClick={() => onApplyCustomSheetTab(tabInput.trim())}
                className="px-3 py-1.5 rounded-lg font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-sky-500/15 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors shrink-0"
              >
                Set Tab
              </button>
            </div>

            <p className="mt-2.5 text-[11px] text-slate-500 dark:text-slate-400">
              {scheduleStatusNote || 'Otomatis berganti mengikuti jam dinas WITA.'}
            </p>
          </div>
        </div>
      )}

      {/* Modal Lapor Bug / Saran */}
      <FeedbackModal
        isOpen={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        defaultReporterName={onDutyNames[0] || ''}
        currentPageName={pageLabels[activePage]}
        isDemoMode={isDemoMode}
        onToast={onToast}
      />
      </div>
    </div>
  );
};
