import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArchivePage } from './components/ArchivePage';
import { AwsLivePage } from './components/AwsLivePage';
import { DemoFloatingButton, DemoTourModal } from './components/DemoModeUI';
import { GtsPage } from './components/GtsPage';
import { LoginScreen } from './components/LoginScreen';
import { PdGeneratorPage } from './components/PdGeneratorPage';
import { QamGeneratorPage } from './components/QamGeneratorPage';
import { WorkspaceShell } from './components/WorkspaceShell';
import {
  ARCHIVE_MAX_ITEMS,
  ARCHIVE_STORAGE_KEY,
  AUTH_SESSION_KEY,
  AWS_HISTORY_STORAGE_KEY,
  DEC_ONWARDS_RULES_STORAGE_KEY,
  DEFAULT_ARCHIVE_WEBHOOK_URL,
  DEFAULT_AWS_API_URL,
  DEFAULT_METAR_SAMPLE,
  FALLBACK_NOV_2026_ROSTER,
  FOD_STAFF_LIST,
  PREV_MONTH_ROSTER_STORAGE_KEY,
  ROSTER_CACHE_STORAGE_KEY,
} from './data/stationData';
import {
  createDemoArchiveSeeds,
  createDemoGtsQueueSeeds,
} from './data/demoSeed';
import type {
  AppPage,
  ArchiveRecord,
  AwsHistoryPoint,
  AwsParsedReadings,
  QamConfig,
  RosterData,
  ShiftRule,
  ToastItem,
  ToastType,
} from './types/qam';
import {
  fetchGtsQueueHealth,
  type GtsQueueHealth,
  type GtsQueueRow,
} from './lib/supabase';
import { fetchAwsStationRaw, parseAwsPayload } from './utils/awsHelpers';
import { buildQamText, parseMetarToQam } from './utils/metarParser';
import {
  fetchSyncedRosterFromGoogleSheet,
  getEffectiveShiftRules,
  getWitaClockParts,
  resolveActiveShiftWindow,
} from './utils/scheduleSync';

function playGentleChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    [659.25, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);
      gain.gain.setValueAtTime(0.001, now + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.16 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.16 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.5);
    });
  } catch {
    // Ignore autoplay restriction errors
  }
}

function getInitialAuth(): boolean {
  try {
    const saved =
      localStorage.getItem(AUTH_SESSION_KEY) || sessionStorage.getItem(AUTH_SESSION_KEY);
    return saved === 'authenticated';
  } catch {
    return false;
  }
}

function normalizeSavedAtIso(rawSavedAt?: string, dateStr?: string, timeStr?: string): string {
  if (rawSavedAt) {
    const trimmed = String(rawSavedAt).trim();
    const cleaned = trimmed.replace(/\s*\([^)]*\)\s*$/, '').trim();
    const parsedCleaned = Date.parse(cleaned);
    if (!Number.isNaN(parsedCleaned)) {
      return new Date(parsedCleaned).toISOString();
    }
    const parsedRaw = Date.parse(trimmed);
    if (!Number.isNaN(parsedRaw)) {
      return new Date(parsedRaw).toISOString();
    }
  }
  const dMatch = String(dateStr || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const tMatch = String(timeStr || '').match(/^(\d{2})\.(\d{2})/);
  if (dMatch && tMatch) {
    const iso = `${dMatch[3]}-${dMatch[2]}-${dMatch[1]}T${tMatch[1]}:${tMatch[2]}:00.000Z`;
    if (!Number.isNaN(Date.parse(iso))) return iso;
  }
  return new Date(0).toISOString();
}

function sortArchiveDesc(list: ArchiveRecord[]): ArchiveRecord[] {
  return [...list].sort((a, b) => {
    const ta = Date.parse(a.savedAt) || 0;
    const tb = Date.parse(b.savedAt) || 0;
    return tb - ta;
  });
}

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(getInitialAuth);
  const [activePage, setActivePage] = useState<AppPage>('qam');
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Clocks
  const [nowDate, setNowDate] = useState<Date>(() => new Date());

  // Reminder Alarm
  const [reminderEnabled, setReminderEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('qam-obs-reminder');
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });
  const lastChimedWindowRef = useRef<string>('');

  // METAR & QAM Config
  const [metarInput, setMetarInput] = useState<string>(DEFAULT_METAR_SAMPLE);
  const [fodSelectValue, setFodSelectValue] = useState<string>(() => {
    try {
      return localStorage.getItem('qam-fod-idx') || '0';
    } catch {
      return '0';
    }
  });
  const [customFodName, setCustomFodName] = useState<string>(() => {
    try {
      return localStorage.getItem('qam-fod-custom') || '';
    } catch {
      return '';
    }
  });
  const [autoScheduleFod, setAutoScheduleFod] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('qam-fod-auto-schedule');
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });

  const [config, setConfig] = useState<QamConfig>(() => {
    const now = new Date();
    const utcMonth = String(now.getUTCMonth() + 1).padStart(2, '0');
    const utcYear = String(now.getUTCFullYear());
    let includeNip = false;
    try {
      includeNip = localStorage.getItem('qam-fod-nip') === 'true';
    } catch {}
    return {
      headerInstansi: 'BMKG TARDAMU',
      month: utcMonth,
      year: utcYear,
      qfeOffset: '1',
      qfeManual: '',
      ttDecimal: '',
      tdDecimal: '',
      qnhDecimal: '',
      customSuppInfo: '',
      fodName: FOD_STAFF_LIST[0].name,
      fodNip: FOD_STAFF_LIST[0].nip,
      includeNip,
      waBold: true,
      waMonospaceWrap: false,
      speciAsMet: false,
      cbFormat: 'typeFirst',
      cavokMode: 'cavok',
    };
  });

  const [manualQamText, setManualQamText] = useState<string | null>(null);

  // Schedule & Roster
  const [activeRoster, setActiveRoster] = useState<RosterData>(() => {
    try {
      const cached = localStorage.getItem(ROSTER_CACHE_STORAGE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as RosterData;
        if (parsed && Array.isArray(parsed.staffShifts)) return parsed;
      }
    } catch {}
    return FALLBACK_NOV_2026_ROSTER;
  });
  const [prevMonthRoster, setPrevMonthRoster] = useState<RosterData | null>(() => {
    try {
      const cached = localStorage.getItem(PREV_MONTH_ROSTER_STORAGE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as RosterData;
        if (parsed && Array.isArray(parsed.staffShifts)) return parsed;
      }
    } catch {}
    return null;
  });
  const [decOnwardsRules, setDecOnwardsRules] = useState<ShiftRule[] | null>(() => {
    try {
      const saved = localStorage.getItem(DEC_ONWARDS_RULES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as ShiftRule[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return null;
  });
  const [customSheetTab, setCustomSheetTab] = useState<string>(() => {
    try {
      return localStorage.getItem('qam-custom-sheet-tab') || '';
    } catch {
      return '';
    }
  });
  const [scheduleSyncState, setScheduleSyncState] = useState<'syncing' | 'ok' | 'cached'>('cached');
  const [scheduleStatusNote, setScheduleStatusNote] = useState<string>(
    'Otomatis berganti mengikuti jam dinas WITA',
  );

  // Archive State
  const [archiveList, setArchiveList] = useState<ArchiveRecord[]>(() => {
    try {
      const raw = localStorage.getItem(ARCHIVE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });
  const [webhookUrl, setWebhookUrl] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('qam-archive-webhook-url')?.trim();
      const resolved = saved || DEFAULT_ARCHIVE_WEBHOOK_URL;
      if (!saved) {
        localStorage.setItem('qam-archive-webhook-url', resolved);
      }
      return resolved;
    } catch {
      return DEFAULT_ARCHIVE_WEBHOOK_URL;
    }
  });
  const [isPullingSheets, setIsPullingSheets] = useState(false);
  const archiveListRef = useRef<ArchiveRecord[]>(archiveList);
  archiveListRef.current = archiveList;
  const isPullingRef = useRef(false);
  const lastAutoPullAtRef = useRef(0);

  // AWS Live State (auto-migrate legacy Tanjung Pandan ID 5000000037 -> Tardamu Sabu 5000000068)
  const [awsApiUrl, setAwsApiUrl] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('qam-aws-api-url')?.trim();
      if (!saved || saved.endsWith('/5000000037')) {
        localStorage.setItem('qam-aws-api-url', DEFAULT_AWS_API_URL);
        if (saved && saved.endsWith('/5000000037')) {
          localStorage.removeItem('qam-aws-last-payload-v1');
          localStorage.removeItem(AWS_HISTORY_STORAGE_KEY);
        }
        return DEFAULT_AWS_API_URL;
      }
      return saved;
    } catch {
      return DEFAULT_AWS_API_URL;
    }
  });
  const [awsCustomProxy, setAwsCustomProxy] = useState<string>(() => {
    try {
      return localStorage.getItem('qam-aws-custom-proxy') || '';
    } catch {
      return '';
    }
  });
  const [awsWindUnit, setAwsWindUnit] = useState<'ms' | 'kt'>(() => {
    try {
      const val = localStorage.getItem('qam-aws-wind-unit');
      return val === 'kt' ? 'kt' : 'ms';
    } catch {
      return 'ms';
    }
  });
  const [awsAutoRefresh, setAwsAutoRefresh] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('qam-aws-auto-refresh');
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });
  const [awsRawPayload, setAwsRawPayload] = useState<unknown>(() => {
    try {
      const cached = localStorage.getItem('qam-aws-last-payload-v1');
      if (cached) {
        const payload = JSON.parse(cached).payload ?? null;
        if (payload && typeof payload === 'object' && (payload as Record<string, unknown>).idaws === '5000000037') {
          localStorage.removeItem('qam-aws-last-payload-v1');
          return null;
        }
        return payload;
      }
    } catch {}
    return null;
  });
  const [awsViaLabel, setAwsViaLabel] = useState<string>('Cache Terakhir');
  const [awsStatus, setAwsStatus] = useState<'idle' | 'loading' | 'online' | 'offline'>('idle');
  const [awsHistory, setAwsHistory] = useState<AwsHistoryPoint[]>(() => {
    try {
      const stationMarker = localStorage.getItem('qam-aws-station-id');
      if (stationMarker !== '5000000068') {
        localStorage.removeItem(AWS_HISTORY_STORAGE_KEY);
        localStorage.setItem('qam-aws-station-id', '5000000068');
        return [];
      }
      const raw = localStorage.getItem(AWS_HISTORY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });
  const isRefreshingAwsRef = useRef(false);

  // Global Auto-GTS Queue Health Monitoring (Supabase gts_queue)
  const [gtsHealth, setGtsHealth] = useState<GtsQueueHealth>({
    failedCount: 0,
    overdueCount: 0,
    upcomingPendingCount: 0,
    lastCheckedAt: null,
  });
  const [gtsRequestedTab, setGtsRequestedTab] = useState<{
    mode: 'local' | 'supabase';
    nonce: number;
  } | null>(null);
  const gtsHealthInFlightRef = useRef(false);
  const lastGtsCheckAtRef = useRef(0);

  // Isolated Demo / Tutorial Sandbox State
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const [demoTourOpen, setDemoTourOpen] = useState<boolean>(false);
  const [demoArchiveList, setDemoArchiveList] = useState<ArchiveRecord[]>([]);
  const [demoGtsQueue, setDemoGtsQueue] = useState<GtsQueueRow[]>([]);
  const demoTimersRef = useRef<Map<string, number>>(new Map());
  const isDemoModeRef = useRef<boolean>(false);
  isDemoModeRef.current = isDemoMode;

  const clearAllDemoTimers = useCallback(() => {
    demoTimersRef.current.forEach((timerId) => {
      window.clearTimeout(timerId);
    });
    demoTimersRef.current.clear();
  }, []);

  useEffect(() => {
    return () => {
      clearAllDemoTimers();
    };
  }, [clearAllDemoTimers]);

  const effectiveArchiveList = isDemoMode ? demoArchiveList : archiveList;

  const effectiveGtsHealth = useMemo<GtsQueueHealth>(() => {
    if (!isDemoMode) return gtsHealth;
    const nowMs = Date.now();
    const failedCutoffMs = nowMs - 24 * 60 * 60 * 1000;
    const overdueCutoffMs = nowMs - 2 * 60 * 1000;
    let failedCount = 0;
    let overdueCount = 0;
    let upcomingPendingCount = 0;

    for (const row of demoGtsQueue) {
      if (row.status === 'failed') {
        const refMs = Date.parse(row.sent_at || row.scheduled_at);
        if (!Number.isNaN(refMs) && refMs >= failedCutoffMs) {
          failedCount += 1;
        }
      } else if (row.status === 'pending') {
        const scheduledMs = Date.parse(row.scheduled_at);
        if (!Number.isNaN(scheduledMs) && scheduledMs < overdueCutoffMs) {
          overdueCount += 1;
        } else {
          upcomingPendingCount += 1;
        }
      }
    }

    return {
      failedCount,
      overdueCount,
      upcomingPendingCount,
      lastCheckedAt: nowMs,
    };
  }, [isDemoMode, gtsHealth, demoGtsQueue]);

  const refreshGtsHealth = useCallback(async () => {
    if (isDemoModeRef.current) return;
    if (gtsHealthInFlightRef.current) return;
    gtsHealthInFlightRef.current = true;
    try {
      const next = await fetchGtsQueueHealth();
      setGtsHealth(next);
      lastGtsCheckAtRef.current = Date.now();
    } catch {
      // Keep last known health state silently during background polling
    } finally {
      gtsHealthInFlightRef.current = false;
    }
  }, []);


  const showToast = useCallback((message: string, type: ToastType = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2600);
  }, []);

  const toggleTheme = useCallback(() => {
    const isDark = document.documentElement.classList.toggle('dark');
    try {
      localStorage.setItem('qam-theme', isDark ? 'dark' : 'light');
    } catch {}
  }, []);

  // Clock tick
  useEffect(() => {
    const timer = setInterval(() => setNowDate(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Derived WITA & UTC clock strings
  const witaParts = useMemo(() => getWitaClockParts(nowDate), [nowDate]);
  const witaClockStr = `${String(witaParts.hours).padStart(2, '0')}:${String(
    witaParts.minutes,
  ).padStart(2, '0')}:${String(witaParts.seconds).padStart(2, '0')} WITA`;
  const witaHm = `${String(witaParts.hours).padStart(2, '0')}:${String(witaParts.minutes).padStart(
    2,
    '0',
  )}`;

  const utcH = String(nowDate.getUTCHours()).padStart(2, '0');
  const utcM = String(nowDate.getUTCMinutes()).padStart(2, '0');
  const utcS = String(nowDate.getUTCSeconds()).padStart(2, '0');
  const utcClockStr = `${utcH}:${utcM}:${utcS} UTC`;
  const utcHm = `${utcH}:${utcM}`;

  // Current UTC observation slot & archive check
  const currentSlotUtc = useMemo(() => {
    const dd = String(nowDate.getUTCDate()).padStart(2, '0');
    const mm = String(nowDate.getUTCMonth() + 1).padStart(2, '0');
    const yyyy = String(nowDate.getUTCFullYear());
    const min = nowDate.getUTCMinutes();
    const slotMin = min < 30 ? '00' : '30';
    return {
      label: `${utcH}.${slotMin} UTC`,
      dateStr: `${dd}/${mm}/${yyyy}`,
    };
  }, [nowDate, utcH]);

  const currentSlotArchived = useMemo(
    () =>
      effectiveArchiveList.some(
        (r) => r.dateStr === currentSlotUtc.dateStr && r.timeStr === currentSlotUtc.label,
      ),
    [effectiveArchiveList, currentSlotUtc],
  );

  // Reminder countdown (5 mins before :00 or :30 UTC)
  const reminderCountdown = useMemo(() => {
    if (!reminderEnabled) return null;
    const min = nowDate.getUTCMinutes();
    const sec = nowDate.getUTCSeconds();
    let targetLabel = '';
    let remTotalSec = 0;

    if (min >= 25 && min < 30) {
      targetLabel = `${utcH}:30Z`;
      remTotalSec = (29 - min) * 60 + (60 - sec);
    } else if (min >= 55 && min <= 59) {
      const nextH = String((nowDate.getUTCHours() + 1) % 24).padStart(2, '0');
      targetLabel = `${nextH}:00Z`;
      remTotalSec = (59 - min) * 60 + (60 - sec);
    } else {
      return null;
    }

    const mm = String(Math.floor(remTotalSec / 60)).padStart(2, '0');
    const ss = String(remTotalSec % 60).padStart(2, '0');
    return `${targetLabel} dlm ${mm}:${ss}`;
  }, [reminderEnabled, nowDate, utcH]);

  useEffect(() => {
    if (!isAuthenticated || !reminderEnabled || !reminderCountdown) return;
    const windowKey = `${nowDate.getUTCDate()}-${nowDate.getUTCHours()}-${
      nowDate.getUTCMinutes() < 30 ? '30' : '00'
    }`;
    if (lastChimedWindowRef.current !== windowKey) {
      lastChimedWindowRef.current = windowKey;
      playGentleChime();
    }
  }, [isAuthenticated, reminderEnabled, reminderCountdown, nowDate]);

  // Active shift & on-duty observer resolution
  const { shiftInfo, onDutyEntries } = useMemo(() => {
    const effRules = getEffectiveShiftRules(activeRoster, witaParts, decOnwardsRules);
    const info = resolveActiveShiftWindow(witaParts.totalMinutes, effRules);

    const getEntriesForDay = (roster: RosterData | null, dayNum: number) => {
      if (!roster || !Array.isArray(roster.staffShifts) || dayNum < 1) return [];
      return roster.staffShifts
        .map((e) => {
          const staff = FOD_STAFF_LIST[e.staffIndex];
          if (!staff) return null;
          return {
            staffIndex: e.staffIndex,
            name: staff.name,
            nip: staff.nip,
            code: (e.shifts?.[dayNum] || '-').toUpperCase(),
          };
        })
        .filter(
          (x): x is { staffIndex: number; name: string; nip: string; code: string } =>
            Boolean(x),
        );
    };

    const todayEntries = getEntriesForDay(activeRoster, witaParts.day);
    let lookup = todayEntries;
    if (info.dayOffset === -1) {
      if (witaParts.day > 1) {
        lookup = getEntriesForDay(activeRoster, witaParts.day - 1);
      } else if (prevMonthRoster) {
        const prevLast = new Date(Date.UTC(witaParts.year, witaParts.month - 1, 0)).getUTCDate();
        lookup = getEntriesForDay(prevMonthRoster, prevLast);
      }
    } else if (info.dayOffset === 1) {
      const tmr = getEntriesForDay(activeRoster, witaParts.day + 1);
      if (tmr.length > 0) lookup = tmr;
    }

    let matched = lookup.filter((x) => x.code === info.code);
    if (matched.length === 0 && lookup !== todayEntries) {
      matched = todayEntries.filter((x) => x.code === info.code);
    }

    return { shiftInfo: info, onDutyEntries: matched };
  }, [activeRoster, prevMonthRoster, witaParts, decOnwardsRules]);

  // Auto-select FoD when autoScheduleFod is enabled
  useEffect(() => {
    if (!autoScheduleFod || onDutyEntries.length === 0) return;
    const primaryIdx = String(onDutyEntries[0].staffIndex);
    if (fodSelectValue !== primaryIdx) {
      setFodSelectValue(primaryIdx);
    }
  }, [autoScheduleFod, onDutyEntries, fodSelectValue]);

  // Resolved FoD config
  const effectiveConfig = useMemo<QamConfig>(() => {
    let fodName = '';
    let fodNip = '';
    if (fodSelectValue === 'manual') {
      fodName = customFodName.trim();
    } else if (fodSelectValue !== 'none') {
      const idx = parseInt(fodSelectValue, 10);
      const staff = FOD_STAFF_LIST[idx] || FOD_STAFF_LIST[0];
      fodName = staff.name;
      fodNip = staff.nip;
    }
    return {
      ...config,
      fodName,
      fodNip,
    };
  }, [config, fodSelectValue, customFodName]);

  const parsedQam = useMemo(
    () => parseMetarToQam(metarInput, effectiveConfig),
    [metarInput, effectiveConfig],
  );
  const generatedQam = useMemo(
    () => buildQamText(parsedQam, effectiveConfig),
    [parsedQam, effectiveConfig],
  );
  const qamOutput = manualQamText !== null ? manualQamText : generatedQam;
  const isManuallyEdited = manualQamText !== null && manualQamText !== generatedQam;

  const isCurrentQamArchived = useMemo(() => {
    const normalizedMetar = metarInput.trim().toUpperCase().replace(/\s+/g, ' ');
    const trimmedQam = qamOutput.trim();
    if (!normalizedMetar || !trimmedQam || !parsedQam.valid) return false;
    const slotKey = `${parsedQam.rawType}-${parsedQam.location}-${parsedQam.dateStr}-${parsedQam.timeStr}`;
    return effectiveArchiveList.some(
      (item) =>
        item.slotKey === slotKey &&
        item.metarRaw.trim().toUpperCase().replace(/\s+/g, ' ') === normalizedMetar &&
        item.qamText.trim() === trimmedQam,
    );
  }, [effectiveArchiveList, metarInput, parsedQam, qamOutput]);

  // Schedule sync handler
  const syncSchedule = useCallback(
    async (manual = false, tabOverride?: string) => {
      setScheduleSyncState('syncing');
      try {
        const tabToUse = tabOverride !== undefined ? tabOverride : customSheetTab;
        const { roster, newDecRules, statusNote } = await fetchSyncedRosterFromGoogleSheet(
          tabToUse,
          activeRoster,
          decOnwardsRules,
        );
        if (newDecRules) {
          setDecOnwardsRules(newDecRules);
        }
        if (roster) {
          if (roster.month !== activeRoster.month || roster.year !== activeRoster.year) {
            setPrevMonthRoster(activeRoster);
            try {
              localStorage.setItem(PREV_MONTH_ROSTER_STORAGE_KEY, JSON.stringify(activeRoster));
            } catch {}
          }
          setActiveRoster(roster);
          try {
            localStorage.setItem(ROSTER_CACHE_STORAGE_KEY, JSON.stringify(roster));
          } catch {}
          setScheduleSyncState('ok');

          const effRules = getEffectiveShiftRules(roster, getWitaClockParts(new Date()), newDecRules);
          const opSummary = effRules
            .filter((r) => r.isOperational)
            .map((r) => `${r.code}(${r.timeLabel})`)
            .join(' · ');
          setScheduleStatusNote(
            statusNote ? `${statusNote}${opSummary ? ` — ${opSummary}` : ''}` : `Jam Dinas WITA: ${opSummary}`,
          );
          if (manual) {
            showToast(`Jadwal & durasi dinas tersinkron (${roster.sheetTab || 'Tab Utama'}).`);
          }
        } else {
          setScheduleSyncState('cached');
          if (manual) {
            showToast('Google Sheet tidak merespons, menggunakan cache terakhir.', 'error');
          }
        }
      } catch {
        setScheduleSyncState('cached');
      }
    },
    [customSheetTab, activeRoster, decOnwardsRules, showToast],
  );

  useEffect(() => {
    if (!isAuthenticated) return;
    syncSchedule(false);
    const timer = setInterval(() => syncSchedule(false), 5 * 60 * 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  // Parse AWS readings & update sparkline history
  const awsReadings = useMemo<AwsParsedReadings | null>(() => {
    if (!awsRawPayload) return null;
    const offset = parseFloat(config.qfeOffset);
    return parseAwsPayload(awsRawPayload, awsWindUnit, offset);
  }, [awsRawPayload, awsWindUnit, config.qfeOffset]);

  const recordAwsHistoryPoint = useCallback((readings: AwsParsedReadings) => {
    const ts = readings.observedTimestampMs || Date.now();
    const d = new Date(ts);
    const label = `${String(d.getUTCHours()).padStart(2, '0')}:${String(
      d.getUTCMinutes(),
    ).padStart(2, '0')}`;

    setAwsHistory((prev) => {
      const cutoff24h = Date.now() - 24 * 60 * 60 * 1000;
      if (ts < cutoff24h) return prev;
      const existingIdx = prev.findIndex((pt) => Math.abs(pt.ts - ts) < 45000);
      if (existingIdx !== -1) {
        const existing = prev[existingIdx];
        const needsGustBackfill =
          existing.windGustKt === undefined && readings.windGustKt !== null;
        const needsDirBackfill =
          existing.windDir === undefined && readings.windDir !== null;
        const needsRhBackfill =
          existing.rhPct === undefined && readings.rhPct !== null;
        const needsTdBackfill =
          existing.dewPointC === undefined && readings.dewPointC !== null;
        const needsSolarBackfill =
          existing.solarWm2 === undefined && readings.solarWm2 !== null;
        if (
          needsGustBackfill ||
          needsDirBackfill ||
          needsRhBackfill ||
          needsTdBackfill ||
          needsSolarBackfill
        ) {
          const updated = prev.map((pt, idx) =>
            idx === existingIdx
              ? {
                  ...pt,
                  ...(needsGustBackfill ? { windGustKt: readings.windGustKt } : {}),
                  ...(needsDirBackfill ? { windDir: readings.windDir } : {}),
                  ...(needsRhBackfill ? { rhPct: readings.rhPct } : {}),
                  ...(needsTdBackfill ? { dewPointC: readings.dewPointC } : {}),
                  ...(needsSolarBackfill ? { solarWm2: readings.solarWm2 } : {}),
                }
              : pt,
          );
          try {
            localStorage.setItem(AWS_HISTORY_STORAGE_KEY, JSON.stringify(updated));
          } catch {}
          return updated;
        }
        return prev;
      }
      const next: AwsHistoryPoint[] = [
        ...prev.filter((pt) => pt.ts >= cutoff24h),
        {
          ts,
          label,
          pressureHpa: readings.pressureHpa,
          qnhEstHpa: readings.qnhEstHpa,
          tempC: readings.tempC,
          windKt: readings.windKt,
          windDir: readings.windDir,
          windGustKt: readings.windGustKt,
          rainMm: readings.rainMm,
          rhPct: readings.rhPct,
          dewPointC: readings.dewPointC,
          solarWm2: readings.solarWm2,
        },
      ]
        .sort((a, b) => a.ts - b.ts)
        .slice(-1440);
      try {
        localStorage.setItem(AWS_HISTORY_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const refreshAwsData = useCallback(
    async (silent = false, overrideApi?: string, overrideProxy?: string) => {
      if (isRefreshingAwsRef.current && silent) return;
      isRefreshingAwsRef.current = true;
      setAwsStatus('loading');
      try {
        const result = await fetchAwsStationRaw(
          overrideApi ?? awsApiUrl,
          overrideProxy ?? awsCustomProxy,
          'http://localhost:3000',
        );
        setAwsRawPayload(result.payload);
        setAwsViaLabel(result.via);
        setAwsStatus('online');
        try {
          localStorage.setItem(
            'qam-aws-last-payload-v1',
            JSON.stringify({ savedAt: Date.now(), payload: result.payload }),
          );
        } catch {}
        const parsed = parseAwsPayload(result.payload, awsWindUnit, parseFloat(config.qfeOffset));
        if (parsed) recordAwsHistoryPoint(parsed);
        if (!silent) showToast(`Data AWS Tardamu berhasil diperbarui (${result.via}).`);
      } catch (err) {
        setAwsStatus('offline');
        if (!silent) {
          const msg =
            err instanceof Error && err.message
              ? err.message
              : 'API AWS belum merespons dari semua proxy. Cek pengaturan API atau Script Proxy.';
          showToast(msg, 'error');
        }
      } finally {
        isRefreshingAwsRef.current = false;
      }
    },
    [awsApiUrl, awsCustomProxy, awsWindUnit, config.qfeOffset, recordAwsHistoryPoint, showToast],
  );

  // Fetch AWS immediately on login and poll continuously (15s on AWS Live page, 60s in background)
  useEffect(() => {
    if (!isAuthenticated) return;
    void refreshAwsData(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    if (activePage === 'aws') {
      void refreshAwsData(true);
    }
    if (!awsAutoRefresh) return;
    const intervalMs = activePage === 'aws' ? 15 * 1000 : 60 * 1000;
    const timer = setInterval(() => void refreshAwsData(true), intervalMs);
    return () => clearInterval(timer);
  }, [isAuthenticated, activePage, awsAutoRefresh, refreshAwsData]);

  // Global Auto-GTS queue health poll every 18 seconds across all pages (paused in Demo Mode)
  useEffect(() => {
    if (!isAuthenticated || isDemoMode) return;
    void refreshGtsHealth();

    const intervalId = window.setInterval(() => {
      void refreshGtsHealth();
    }, 18 * 1000);

    const handleFocus = () => {
      if (Date.now() - lastGtsCheckAtRef.current >= 10 * 1000) {
        void refreshGtsHealth();
      }
    };
    window.addEventListener('focus', handleFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
    };
  }, [isAuthenticated, isDemoMode, refreshGtsHealth]);

  const handleOpenGtsQueue = useCallback(() => {
    setGtsRequestedTab({ mode: 'supabase', nonce: Date.now() });
    setActivePage('gts');
  }, []);

  const handleEnterDemo = useCallback(() => {
    if (isDemoModeRef.current) {
      setDemoTourOpen(true);
      return;
    }
    clearAllDemoTimers();
    setDemoArchiveList(createDemoArchiveSeeds());
    setDemoGtsQueue(createDemoGtsQueueSeeds());
    setIsDemoMode(true);
    setDemoTourOpen(true);
    showToast('Mode Demo aktif — semua data hanya simulasi lokal.', 'info');
  }, [clearAllDemoTimers, showToast]);

  const handleExitDemo = useCallback(() => {
    clearAllDemoTimers();
    setIsDemoMode(false);
    setDemoTourOpen(false);
    setDemoArchiveList([]);
    setDemoGtsQueue([]);
    showToast('Keluar dari Mode Demo. Kembali ke data asli.', 'info');
    window.setTimeout(() => {
      void refreshGtsHealth();
    }, 100);
  }, [clearAllDemoTimers, refreshGtsHealth, showToast]);

  const handleDemoMarkGtsSent = useCallback(
    (id: string | number) => {
      const key = String(id);
      const existingTimer = demoTimersRef.current.get(key);
      if (existingTimer !== undefined) {
        window.clearTimeout(existingTimer);
        demoTimersRef.current.delete(key);
      }
      let didUpdate = false;
      setDemoGtsQueue((prev) =>
        prev.map((row) => {
          if (String(row.id) === key && row.status === 'pending') {
            didUpdate = true;
            return {
              ...row,
              status: 'sent',
              sent_at: new Date().toISOString(),
            };
          }
          return row;
        }),
      );
      if (didUpdate) {
        showToast('Simulasi: sandi GTS berhasil terkirim (sent).', 'success');
      }
    },
    [showToast],
  );

  const handleDemoAddGtsRow = useCallback(
    (sandi: string, isoTarget: string) => {
      const id = `demo-gts-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const newRow: GtsQueueRow = {
        id,
        sandi,
        scheduled_at: isoTarget,
        status: 'pending',
        sent_at: null,
        error_msg: null,
      };
      setDemoGtsQueue((prev) => [newRow, ...prev]);

      // Automatically transition simulated pending row to sent after 10 seconds
      const timerId = window.setTimeout(() => {
        demoTimersRef.current.delete(id);
        if (!isDemoModeRef.current) return;
        handleDemoMarkGtsSent(id);
      }, 10 * 1000);
      demoTimersRef.current.set(id, timerId);
    },
    [handleDemoMarkGtsSent],
  );

  const handleDemoDeleteGtsRow = useCallback((id: string | number): boolean => {
    const key = String(id);
    const existingTimer = demoTimersRef.current.get(key);
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
      demoTimersRef.current.delete(key);
    }
    setDemoGtsQueue((prev) =>
      prev.filter((row) => !(String(row.id) === key && row.status === 'pending')),
    );
    return true;
  }, []);

  // Apply AWS values to METAR editor
  const handleApplyAwsToMetar = useCallback(() => {
    const derived = awsReadings?.metarDerived;
    if (!derived || (!derived.wind && !derived.ttTd && !derived.qnh)) {
      showToast('Data AWS belum tersedia untuk diterapkan.', 'error');
      return;
    }

    let current = metarInput.trim().toUpperCase();
    const now = new Date();
    const dd = String(now.getUTCDate()).padStart(2, '0');
    const hh = String(now.getUTCHours()).padStart(2, '0');
    const mm = now.getUTCMinutes() < 30 ? '00' : '30';

    if (!current) {
      current = `METAR WATS ${dd}${hh}${mm}Z ${derived.wind || '00000KT'} 9999 FEW016 ${
        derived.ttTd || '28/25'
      } ${derived.qnh || 'Q1010'} NOSIG=`;
    } else {
      if (derived.wind) {
        current = current.replace(/\b(VRB|\d{3})\d{2,3}(G\d{2,3})?(KT|MPS)\b/, derived.wind);
      }
      if (derived.ttTd) {
        current = current.replace(/\bM?\d{2}\/M?\d{2}\b/, derived.ttTd);
      }
      if (derived.qnh) {
        current = current.replace(/\bQ\d{4}\b/, derived.qnh);
      }
    }

    setMetarInput(current);
    setManualQamText(null);
    setActivePage('qam');
    showToast('Parameter Angin, TT/TD, dan QNH dari AWS diterapkan ke sandi METAR.');
  }, [awsReadings, metarInput, showToast]);

  // Archive helpers (fully isolated in Demo Mode — never touches localStorage or Google Sheets)
  const persistArchive = useCallback((nextList: ArchiveRecord[]) => {
    const sliced = sortArchiveDesc(nextList).slice(0, ARCHIVE_MAX_ITEMS);
    if (isDemoModeRef.current) {
      setDemoArchiveList(sliced);
      return;
    }
    archiveListRef.current = sliced;
    setArchiveList(sliced);
    try {
      localStorage.setItem(ARCHIVE_STORAGE_KEY, JSON.stringify(sliced));
    } catch {}
  }, []);

  const syncRecordToCloudWebhook = useCallback(
    async (record: ArchiveRecord, targetUrlOverride?: string) => {
      if (isDemoModeRef.current) return false;
      const url = (targetUrlOverride ?? webhookUrl).trim() || DEFAULT_ARCHIVE_WEBHOOK_URL;
      try {
        await fetch(url, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(record),
        });
        setArchiveList((prev) => {
          const updated = prev.map((r) => (r.id === record.id ? { ...r, syncedCloud: true } : r));
          archiveListRef.current = updated;
          try {
            localStorage.setItem(ARCHIVE_STORAGE_KEY, JSON.stringify(updated));
          } catch {}
          return updated;
        });
        return true;
      } catch {
        // Silent failure; stays local with syncedCloud: false for retry
        return false;
      }
    },
    [webhookUrl],
  );

  const handleSaveArchive = useCallback(
    (silent = false): boolean => {
      const metarRaw = metarInput.trim();
      if (!metarRaw || !parsedQam.valid) {
        if (!silent) {
          showToast('Masukkan sandi METAR/SPECI yang valid sebelum menyimpan arsip.', 'error');
        }
        return false;
      }

      const sourceList = isDemoModeRef.current ? demoArchiveList : archiveList;
      const slotKey = `${parsedQam.rawType}-${parsedQam.location}-${parsedQam.dateStr}-${parsedQam.timeStr}`;
      const existing = sourceList.find((x) => x.slotKey === slotKey);
      const newRecord: ArchiveRecord = {
        id: existing ? existing.id : `${isDemoModeRef.current ? 'demo-' : ''}${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        slotKey,
        savedAt: new Date().toISOString(),
        rawType: parsedQam.rawType,
        location: parsedQam.location,
        dateStr: parsedQam.dateStr,
        timeStr: parsedQam.timeStr,
        wind: parsedQam.wind,
        visibility: parsedQam.visibility,
        weather: parsedQam.weather,
        cloud: parsedQam.cloud,
        ttTd: parsedQam.ttTd,
        qnh: parsedQam.qnh,
        qfe: parsedQam.qfe,
        trend: parsedQam.trend,
        fodName: effectiveConfig.fodName || '-',
        metarRaw: metarRaw.toUpperCase().replace(/\s+/g, ' '),
        qamText: qamOutput.trim(),
        syncedCloud: false,
      };

      const filtered = sourceList.filter((x) => x.slotKey !== slotKey);
      persistArchive([newRecord, ...filtered]);
      if (!isDemoModeRef.current) {
        void syncRecordToCloudWebhook(newRecord);
      }

      if (!silent) {
        showToast(
          isDemoModeRef.current
            ? `Simulasi: QAM tersimpan di Arsip Laporan demo (${parsedQam.dateStr} · ${parsedQam.timeStr}).`
            : existing
              ? `Arsip ${parsedQam.dateStr} ${parsedQam.timeStr} diperbarui & disimpan ke Cloud.`
              : `Tersimpan di Arsip & Cloud (${parsedQam.dateStr} · ${parsedQam.timeStr}).`,
        );
      }
      return true;
    },
    [
      metarInput,
      parsedQam,
      demoArchiveList,
      archiveList,
      effectiveConfig.fodName,
      qamOutput,
      persistArchive,
      syncRecordToCloudWebhook,
      showToast,
    ],
  );

  const handleArchivePd = useCallback(
    (payload: {
      text: string;
      dateIso: string;
      terbitTime: string;
      isUpdate: boolean;
      fodName: string;
    }) => {
      const trimmedText = payload.text.trim();
      if (!trimmedText) {
        showToast('Teks Peringatan Dini masih kosong.', 'error');
        return;
      }

      const dMatch = payload.dateIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const dateStr = dMatch
        ? `${dMatch[3]}/${dMatch[2]}/${dMatch[1]}`
        : payload.dateIso;
      const timeFormatted = `${payload.terbitTime.replace(':', '.')} WITA`;
      const rawType = payload.isUpdate ? 'PD-UPD' : 'PD';
      const sourceList = isDemoModeRef.current ? demoArchiveList : archiveList;
      const slotKey = `${rawType}-WATS-${dateStr}-${timeFormatted}`;

      const newRecord: ArchiveRecord = {
        id: `${isDemoModeRef.current ? 'demo-' : ''}pd-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        slotKey,
        savedAt: new Date().toISOString(),
        rawType,
        location: 'WATS',
        dateStr,
        timeStr: timeFormatted,
        wind: '-',
        visibility: '-',
        weather: payload.isUpdate ? 'UPDATE Peringatan Dini' : 'Peringatan Dini',
        cloud: '-',
        ttTd: '-',
        qnh: '-',
        qfe: '-',
        trend: '-',
        fodName: payload.fodName || '-',
        metarRaw: `${rawType} SABU RAIJUA ${dateStr} ${payload.terbitTime} WITA`,
        qamText: trimmedText,
        syncedCloud: false,
      };

      const existingIdx = sourceList.findIndex((item) => item.slotKey === slotKey);
      if (existingIdx >= 0) {
        const updated = [...sourceList];
        updated[existingIdx] = {
          ...updated[existingIdx],
          ...newRecord,
          id: updated[existingIdx].id,
        };
        persistArchive(updated);
      } else {
        persistArchive([newRecord, ...sourceList]);
      }

      showToast(
        isDemoModeRef.current
          ? `Simulasi: ${rawType} disalin & tersimpan di Arsip Laporan demo.`
          : `${rawType} berhasil disalin & tersimpan di Arsip Laporan!`,
        'success',
      );
    },
    [demoArchiveList, archiveList, persistArchive, showToast],
  );

  const handlePullFromSheets = useCallback(
    async (silent = false, overrideUrl?: string) => {
      if (isDemoModeRef.current) {
        if (!silent) {
          showToast(
            'Mode Demo: sinkronisasi Google Sheets disimulasikan (tidak menarik data asli).',
            'info',
          );
        }
        return;
      }
      const url = (overrideUrl ?? webhookUrl).trim() || DEFAULT_ARCHIVE_WEBHOOK_URL;
      if (!url || isPullingRef.current) return;
      isPullingRef.current = true;
      setIsPullingSheets(true);

      try {
        const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}_t=${Date.now()}`, {
          cache: 'no-store',
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const rows = (await res.json()) as Partial<ArchiveRecord>[];
        if (!Array.isArray(rows)) throw new Error('Format JSON tidak sesuai');

        // Deduplicate cloud rows by slotKey (doGet returns newest-first)
        const cloudBySlot = new Map<string, ArchiveRecord>();
        for (const r of rows) {
          if (!r || !r.metarRaw || !r.qamText) continue;
          const rawType = String(r.rawType || 'METAR').trim() || 'METAR';
          const location = String(r.location || 'WATS').trim() || 'WATS';
          const dateStr = String(r.dateStr || '-').trim() || '-';
          const timeStr = String(r.timeStr || '-').trim() || '-';
          const slotKey = String(
            r.slotKey || `${rawType}-${location}-${dateStr}-${timeStr}`,
          ).trim();

          if (cloudBySlot.has(slotKey)) continue;

          const dMatch = dateStr.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
          const reparsed = parseMetarToQam(String(r.metarRaw), {
            headerInstansi: 'BMKG TARDAMU',
            month: dMatch ? dMatch[2] : '01',
            year: dMatch ? dMatch[3] : String(new Date().getUTCFullYear()),
            qfeOffset: '1',
            qfeManual: '',
            ttDecimal: '',
            tdDecimal: '',
            qnhDecimal: '',
            customSuppInfo: '',
            fodName: String(r.fodName || '-'),
            fodNip: '',
            includeNip: false,
            waBold: true,
            waMonospaceWrap: false,
            speciAsMet: false,
            cbFormat: 'typeFirst',
            cavokMode: 'cavok',
          });

          cloudBySlot.set(slotKey, {
            id: `cloud-${slotKey}`,
            slotKey,
            savedAt: normalizeSavedAtIso(r.savedAt, dateStr, timeStr),
            rawType,
            location,
            dateStr,
            timeStr,
            wind: r.wind || (reparsed.valid ? reparsed.wind : '-'),
            visibility: r.visibility || (reparsed.valid ? reparsed.visibility : '-'),
            weather: r.weather || (reparsed.valid ? reparsed.weather : '-'),
            cloud: r.cloud || (reparsed.valid ? reparsed.cloud : '-'),
            ttTd: r.ttTd || (reparsed.valid ? reparsed.ttTd : '-'),
            qnh: r.qnh || (reparsed.valid ? reparsed.qnh : '-'),
            qfe: r.qfe || (reparsed.valid ? reparsed.qfe : '-'),
            trend: r.trend || (reparsed.valid ? reparsed.trend : '-'),
            fodName: String(r.fodName || '-'),
            metarRaw: String(r.metarRaw).trim(),
            qamText: String(r.qamText).trim(),
            syncedCloud: true,
          });
        }

        const mergeWith = (baseList: ArchiveRecord[]) => {
          const mergedMap = new Map<string, ArchiveRecord>();
          for (const item of baseList) {
            mergedMap.set(item.slotKey, item);
          }

          let added = 0;
          for (const [slotKey, cloudItem] of cloudBySlot.entries()) {
            const localItem = mergedMap.get(slotKey);
            if (!localItem) {
              mergedMap.set(slotKey, cloudItem);
              added++;
            } else {
              const localTs = Date.parse(localItem.savedAt) || 0;
              const cloudTs = Date.parse(cloudItem.savedAt) || 0;
              if (!localItem.syncedCloud && localTs > cloudTs + 2000) {
                mergedMap.set(slotKey, localItem);
              } else {
                const sameRaw = localItem.metarRaw === cloudItem.metarRaw;
                mergedMap.set(slotKey, {
                  ...cloudItem,
                  id: localItem.id,
                  wind: sameRaw && localItem.wind && localItem.wind !== '-' ? localItem.wind : cloudItem.wind,
                  visibility:
                    sameRaw && localItem.visibility && localItem.visibility !== '-'
                      ? localItem.visibility
                      : cloudItem.visibility,
                  weather:
                    sameRaw && localItem.weather && localItem.weather !== '-'
                      ? localItem.weather
                      : cloudItem.weather,
                  cloud:
                    sameRaw && localItem.cloud && localItem.cloud !== '-'
                      ? localItem.cloud
                      : cloudItem.cloud,
                  ttTd: sameRaw && localItem.ttTd && localItem.ttTd !== '-' ? localItem.ttTd : cloudItem.ttTd,
                  qnh: sameRaw && localItem.qnh && localItem.qnh !== '-' ? localItem.qnh : cloudItem.qnh,
                  qfe: sameRaw && localItem.qfe && localItem.qfe !== '-' ? localItem.qfe : cloudItem.qfe,
                  trend:
                    sameRaw && localItem.trend && localItem.trend !== '-'
                      ? localItem.trend
                      : cloudItem.trend,
                  syncedCloud: true,
                });
              }
            }
          }

          const merged = sortArchiveDesc(Array.from(mergedMap.values())).slice(
            0,
            ARCHIVE_MAX_ITEMS,
          );
          return { merged, added };
        };

        const snapshotResult = mergeWith(archiveListRef.current);
        const unsyncedToPush = snapshotResult.merged
          .filter((item) => !item.syncedCloud)
          .slice(0, 15);

        setArchiveList((latest) => {
          const { merged } = mergeWith(latest);
          archiveListRef.current = merged;
          try {
            localStorage.setItem(ARCHIVE_STORAGE_KEY, JSON.stringify(merged));
          } catch {}
          return merged;
        });

        lastAutoPullAtRef.current = Date.now();

        // Retry pushing any local records that have not yet been synced to Google Sheets
        if (unsyncedToPush.length > 0) {
          for (const pending of unsyncedToPush) {
            await syncRecordToCloudWebhook(pending, url);
          }
        }

        if (!silent) {
          showToast(
            snapshotResult.added > 0
              ? `Sinkronisasi selesai: ${snapshotResult.added} arsip baru ditarik (total ${snapshotResult.merged.length} arsip).`
              : `Arsip sudah sinkron dengan Cloud (${snapshotResult.merged.length} arsip).`,
          );
        }
      } catch {
        if (!silent) {
          showToast(
            'Gagal menarik data dari Google Sheets. Periksa koneksi atau URL Apps Script.',
            'error',
          );
        }
      } finally {
        isPullingRef.current = false;
        setIsPullingSheets(false);
      }
    },
    [webhookUrl, showToast, syncRecordToCloudWebhook],
  );

  // Auto-sync archive from Google Sheets on startup/login, archive tab open, focus, & every 60s (paused in Demo Mode)
  useEffect(() => {
    if (!isAuthenticated || isDemoMode) return;
    void handlePullFromSheets(true);

    const intervalId = window.setInterval(() => {
      void handlePullFromSheets(true);
    }, 60 * 1000);

    const handleWindowFocus = () => {
      if (Date.now() - lastAutoPullAtRef.current >= 15 * 1000) {
        void handlePullFromSheets(true);
      }
    };
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [isAuthenticated, isDemoMode, handlePullFromSheets]);

  useEffect(() => {
    if (!isAuthenticated || isDemoMode || activePage !== 'archive') return;
    if (Date.now() - lastAutoPullAtRef.current >= 5 * 1000) {
      void handlePullFromSheets(true);
    }
  }, [isAuthenticated, isDemoMode, activePage, handlePullFromSheets]);

  const handleLoginSuccess = (remember: boolean) => {
    try {
      if (remember) localStorage.setItem(AUTH_SESSION_KEY, 'authenticated');
      else sessionStorage.setItem(AUTH_SESSION_KEY, 'authenticated');
    } catch {}
    setIsAuthenticated(true);
    showToast('Selamat bertugas di Stamet Tardamu (WATS).');
  };

  const handleLogout = () => {
    clearAllDemoTimers();
    setIsDemoMode(false);
    setDemoTourOpen(false);
    setDemoArchiveList([]);
    setDemoGtsQueue([]);
    try {
      localStorage.removeItem(AUTH_SESSION_KEY);
      sessionStorage.removeItem(AUTH_SESSION_KEY);
    } catch {}
    setIsAuthenticated(false);
    showToast('Anda telah keluar dari sesi.');
  };

  return (
    <>
      {/* Toast Notification Stack (positioned cleanly above Demo floating button) */}
      <div className="fixed bottom-22 right-5 z-50 pointer-events-none flex flex-col gap-2">
        {toasts.map((t) => {
          const containerTone =
            t.type === 'success'
              ? 'bg-slate-900 text-white border-emerald-500/50'
              : t.type === 'warning'
                ? 'bg-amber-950 text-amber-100 border-amber-500/50'
                : t.type === 'info'
                  ? 'bg-sky-950 text-sky-100 border-sky-500/50'
                  : 'bg-rose-950 text-rose-100 border-rose-500/50';
          const dotTone =
            t.type === 'success'
              ? 'bg-emerald-400'
              : t.type === 'warning'
                ? 'bg-amber-400'
                : t.type === 'info'
                  ? 'bg-sky-400'
                  : 'bg-rose-400';
          return (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-center gap-2.5 px-4 py-2.5 rounded-xl border shadow-lg text-xs sm:text-sm font-medium ${containerTone}`}
            >
              <span className={`w-2 h-2 rounded-full shrink-0 ${dotTone}`} />
              <span>{t.message}</span>
            </div>
          );
        })}
      </div>

      {!isAuthenticated ? (
        <LoginScreen
          witaHm={witaHm}
          utcHm={utcHm}
          onToggleTheme={toggleTheme}
          onLoginSuccess={handleLoginSuccess}
        />
      ) : (
        <WorkspaceShell
          activePage={activePage}
          onSelectPage={setActivePage}
          archiveCount={effectiveArchiveList.length}
          awsStatus={awsStatus}
          gtsHealth={effectiveGtsHealth}
          onOpenGtsQueue={handleOpenGtsQueue}
          isDemoMode={isDemoMode}
          onExitDemo={handleExitDemo}
          witaClockStr={witaClockStr}
          utcClockStr={utcClockStr}
          witaParts={witaParts}
          shiftInfo={shiftInfo}
          onDutyNames={onDutyEntries.map((x) => x.name)}
          activeRoster={activeRoster}
          prevMonthRoster={prevMonthRoster}
          decOnwardsRules={decOnwardsRules}
          scheduleSyncState={scheduleSyncState}
          scheduleStatusNote={scheduleStatusNote}
          customSheetTab={customSheetTab}
          onApplyCustomSheetTab={(tab) => {
            setCustomSheetTab(tab);
            try {
              localStorage.setItem('qam-custom-sheet-tab', tab);
            } catch {}
            syncSchedule(true, tab);
          }}
          onRefreshSchedule={() => syncSchedule(true)}
          currentSlotLabel={currentSlotUtc.label}
          currentSlotArchived={currentSlotArchived}
          reminderEnabled={reminderEnabled}
          onToggleReminder={() => {
            const next = !reminderEnabled;
            setReminderEnabled(next);
            try {
              localStorage.setItem('qam-obs-reminder', String(next));
            } catch {}
            showToast(
              next
                ? 'Pengingat alarm :00/:30 UTC diaktifkan.'
                : 'Pengingat alarm :00/:30 UTC dimatikan.',
            );
          }}
          reminderCountdown={reminderCountdown}
          onToggleTheme={toggleTheme}
          onLogout={handleLogout}
          onToast={showToast}
        >
          {activePage === 'qam' && (
            <QamGeneratorPage
              metarInput={metarInput}
              onChangeMetar={(val) => {
                setMetarInput(val);
                setManualQamText(null);
              }}
              config={config}
              onUpdateConfig={(patch) => {
                setConfig((prev) => {
                  const next = { ...prev, ...patch };
                  if (patch.includeNip !== undefined) {
                    try {
                      localStorage.setItem('qam-fod-nip', String(patch.includeNip));
                    } catch {}
                  }
                  return next;
                });
                setManualQamText(null);
              }}
              fodSelectValue={fodSelectValue}
              onChangeFodSelect={(val) => {
                if (autoScheduleFod) {
                  setAutoScheduleFod(false);
                  try {
                    localStorage.setItem('qam-fod-auto-schedule', 'false');
                  } catch {}
                }
                setFodSelectValue(val);
                setManualQamText(null);
                try {
                  localStorage.setItem('qam-fod-idx', val);
                } catch {}
              }}
              customFodName={customFodName}
              onChangeCustomFodName={(val) => {
                setCustomFodName(val);
                setManualQamText(null);
                try {
                  localStorage.setItem('qam-fod-custom', val);
                } catch {}
              }}
              autoScheduleFod={autoScheduleFod}
              onToggleAutoScheduleFod={(checked) => {
                setAutoScheduleFod(checked);
                try {
                  localStorage.setItem('qam-fod-auto-schedule', String(checked));
                } catch {}
                if (checked) {
                  showToast('Petugas mengikuti jadwal dinas otomatis.');
                }
              }}
              parsed={parsedQam}
              generatedQam={generatedQam}
              qamOutput={qamOutput}
              onChangeQamOutput={(val) => setManualQamText(val)}
              isManuallyEdited={isManuallyEdited}
              onResetManualEdit={() => setManualQamText(null)}
              onSyncTodayUtc={() => {
                const now = new Date();
                const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
                const yyyy = String(now.getUTCFullYear());
                setConfig((prev) => ({ ...prev, month: mm, year: yyyy }));
                setManualQamText(null);
                showToast(`Tanggal disinkronkan ke ${mm}/${yyyy} (UTC).`);
              }}
              isCurrentArchived={isCurrentQamArchived}
              onSaveArchive={handleSaveArchive}
              awsDerived={awsReadings?.metarDerived || null}
              onApplyAwsToMetar={handleApplyAwsToMetar}
              onToast={showToast}
            />
          )}

          {activePage === 'pd' && (
            <PdGeneratorPage
              activeOnDutyStaffIndex={
                onDutyEntries.length > 0 ? onDutyEntries[0].staffIndex : null
              }
              archiveList={effectiveArchiveList}
              onToast={showToast}
              onArchivePd={handleArchivePd}
            />
          )}

          {activePage === 'archive' && (
            <ArchivePage
              archiveList={effectiveArchiveList}
              webhookUrl={webhookUrl}
              onSaveWebhookUrl={(url) => {
                if (isDemoMode) {
                  showToast('Mode Demo: perubahan URL webhook dinonaktifkan.', 'warning');
                  return;
                }
                const resolvedUrl = url.trim() || DEFAULT_ARCHIVE_WEBHOOK_URL;
                setWebhookUrl(resolvedUrl);
                try {
                  localStorage.setItem('qam-archive-webhook-url', resolvedUrl);
                } catch {}
                showToast(
                  url.trim()
                    ? 'URL Cloud Google Sheets permanen disimpan.'
                    : 'URL dikembalikan ke Apps Script permanen.',
                );
                void handlePullFromSheets(false, resolvedUrl);
              }}
              onPullFromSheets={() => handlePullFromSheets(false)}
              isPullingSheets={isPullingSheets}
              onDeleteRecord={(id) => {
                const target = effectiveArchiveList.find((x) => x.id === id);
                persistArchive(effectiveArchiveList.filter((x) => x.id !== id));
                showToast(
                  isDemoMode
                    ? 'Simulasi: record dihapus dari Arsip Laporan demo.'
                    : target?.syncedCloud
                      ? 'Data dihapus dari tampilan lokal (arsip permanen tetap di Google Sheets).'
                      : 'Data dihapus dari arsip.',
                );
              }}
              onClearAll={() => {
                persistArchive([]);
                showToast(
                  isDemoMode
                    ? 'Simulasi: semua data arsip demo dibersihkan.'
                    : 'Cache arsip lokal dibersihkan. Klik Tarik dari Sheets untuk memuat ulang data permanen.',
                );
              }}
              onImportRecords={(imported) => {
                const existingKeys = new Set(effectiveArchiveList.map((x) => x.slotKey));
                const addedList: ArchiveRecord[] = [];
                for (const item of imported) {
                  if (item && item.metarRaw && item.qamText && !existingKeys.has(item.slotKey)) {
                    existingKeys.add(item.slotKey);
                    addedList.push({
                      ...item,
                      syncedCloud: isDemoMode ? false : Boolean(item.syncedCloud),
                    });
                  }
                }
                if (addedList.length > 0) {
                  persistArchive([...addedList, ...effectiveArchiveList]);
                }
                return addedList.length;
              }}
              onLoadToEditor={(metarRaw, label) => {
                setMetarInput(metarRaw);
                setManualQamText(null);
                setActivePage('qam');
                showToast(`Sandi ${label} dimuat ke Generator QAM.`);
              }}
              onToast={showToast}
            />
          )}

          {activePage === 'aws' && (
            <AwsLivePage
              awsReadings={awsReadings}
              awsStatus={awsStatus}
              awsViaLabel={awsViaLabel}
              awsHistory={awsHistory}
              autoRefresh={awsAutoRefresh}
              onToggleAutoRefresh={(val) => {
                setAwsAutoRefresh(val);
                try {
                  localStorage.setItem('qam-aws-auto-refresh', String(val));
                } catch {}
              }}
              windUnit={awsWindUnit}
              onChangeWindUnit={(val) => {
                setAwsWindUnit(val);
                try {
                  localStorage.setItem('qam-aws-wind-unit', val);
                } catch {}
              }}
              apiUrl={awsApiUrl}
              customProxy={awsCustomProxy}
              onSaveConfig={(newApi, newProxy) => {
                const resolvedApi = newApi || DEFAULT_AWS_API_URL;
                setAwsApiUrl(resolvedApi);
                setAwsCustomProxy(newProxy);
                try {
                  localStorage.setItem('qam-aws-api-url', resolvedApi);
                  localStorage.setItem('qam-aws-custom-proxy', newProxy);
                } catch {}
                refreshAwsData(false, resolvedApi, newProxy);
              }}
              onRefresh={() => refreshAwsData(false)}
              onToast={showToast}
            />
          )}

          {activePage === 'gts' && (
            <GtsPage
              onToast={showToast}
              requestedTab={gtsRequestedTab}
              onQueueChanged={() => void refreshGtsHealth()}
              isDemoMode={isDemoMode}
              demoRows={demoGtsQueue}
              onDemoAddRow={handleDemoAddGtsRow}
              onDemoDeleteRow={handleDemoDeleteGtsRow}
              onDemoMarkSent={handleDemoMarkGtsSent}
            />
          )}
        </WorkspaceShell>
      )}

      {isAuthenticated && (
        <>
          <DemoFloatingButton isDemoMode={isDemoMode} onClick={handleEnterDemo} />
          <DemoTourModal
            isOpen={demoTourOpen}
            isDemoMode={isDemoMode}
            onClose={() => setDemoTourOpen(false)}
            onExitDemo={handleExitDemo}
          />
        </>
      )}
    </>
  );
}
