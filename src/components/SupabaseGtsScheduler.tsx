import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  FlaskConical,
  Loader2,
  RefreshCw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  cancelPendingGtsQueueItem,
  fetchGtsQueue,
  scheduleGtsQueueItem,
  type GtsQueueRow,
} from '../lib/supabase';
import type { ToastType } from '../types/qam';
import {
  formatUtcTimestamp,
  formatWitaTimestamp,
  getNearestWitaSlot,
  parseWitaDateTimeInputToIso,
  toWitaDateTimeInputValue,
} from '../utils/witaTime';

interface SupabaseGtsSchedulerProps {
  onToast: (msg: string, type?: ToastType) => void;
  onQueueChanged?: () => void;
  isDemoMode?: boolean;
  demoRows?: GtsQueueRow[];
  onDemoAddRow?: (sandi: string, isoTarget: string) => void;
  onDemoDeleteRow?: (id: string | number) => boolean;
  onDemoMarkSent?: (id: string | number) => void;
}

const AUTO_REFRESH_INTERVAL_MS = 7000;
const QUEUE_LIMIT = 15;

interface StatusBadgeConfig {
  label: string;
  className: string;
  icon: React.ReactNode;
}

function getStatusBadge(status: string): StatusBadgeConfig {
  switch (status) {
    case 'pending':
      return {
        label: 'Menunggu',
        className:
          'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
        icon: <Clock className="w-3 h-3 shrink-0" />,
      };
    case 'sent':
      return {
        label: 'Terkirim',
        className:
          'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
        icon: <CheckCircle2 className="w-3 h-3 shrink-0" />,
      };
    case 'dry_run_ok':
      return {
        label: 'Uji Coba OK',
        className:
          'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
        icon: <FlaskConical className="w-3 h-3 shrink-0" />,
      };
    case 'failed':
      return {
        label: 'Gagal',
        className:
          'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
        icon: <AlertCircle className="w-3 h-3 shrink-0" />,
      };
    default:
      return {
        label: status || 'Tidak diketahui',
        className:
          'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
        icon: <Clock className="w-3 h-3 shrink-0" />,
      };
  }
}

export const SupabaseGtsScheduler: React.FC<SupabaseGtsSchedulerProps> = ({
  onToast,
  onQueueChanged,
  isDemoMode = false,
  demoRows,
  onDemoAddRow,
  onDemoDeleteRow,
  onDemoMarkSent,
}) => {
  // Composer state
  const [sandiText, setSandiText] = useState<string>('');
  const [scheduledWitaInput, setScheduledWitaInput] = useState<string>(() => {
    const next00 = getNearestWitaSlot(0);
    const next30 = getNearestWitaSlot(30);
    const nearest = next00.getTime() <= next30.getTime() ? next00 : next30;
    return toWitaDateTimeInputValue(nearest);
  });
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [formFeedback, setFormFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Queue state
  const [rows, setRows] = useState<GtsQueueRow[]>([]);
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | number | null>(
    null,
  );
  const [deletingId, setDeletingId] = useState<string | number | null>(null);
  const [pendingSubmit, setPendingSubmit] = useState<{
    sandi: string;
    isoTarget: string;
  } | null>(null);

  const inFlightRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadQueue = useCallback(
    async (showSpinner = false) => {
      if (isDemoMode) {
        setIsInitialLoading(false);
        setIsRefreshing(false);
        setLoadError(null);
        return;
      }
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      if (showSpinner) {
        setIsRefreshing(true);
      }

      try {
        const data = await fetchGtsQueue(QUEUE_LIMIT);
        if (!mountedRef.current) return;
        setRows(data);
        setLoadError(null);
      } catch (err) {
        if (!mountedRef.current) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Gagal mengambil data antrean dari Supabase.';
        setLoadError(msg);
      } finally {
        inFlightRef.current = false;
        if (mountedRef.current) {
          setIsInitialLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [isDemoMode],
  );

  // Initial fetch + auto-refresh every 7 seconds (skipped in Demo Mode)
  useEffect(() => {
    if (isDemoMode) {
      setIsInitialLoading(false);
      setLoadError(null);
      return;
    }
    void loadQueue(false);
    const intervalId = window.setInterval(() => {
      void loadQueue(false);
    }, AUTO_REFRESH_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [isDemoMode, loadQueue]);

  const effectiveRows = useMemo(
    () => (isDemoMode ? demoRows ?? [] : rows),
    [isDemoMode, demoRows, rows],
  );

  // Clear pending delete confirmation if the row is no longer pending
  useEffect(() => {
    if (confirmDeleteId === null) return;
    const match = effectiveRows.find((r) => String(r.id) === String(confirmDeleteId));
    if (!match || match.status !== 'pending') {
      setConfirmDeleteId(null);
    }
  }, [effectiveRows, confirmDeleteId]);

  // Allow closing confirmation modal with Escape key
  useEffect(() => {
    if (!pendingSubmit) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPendingSubmit(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pendingSubmit]);

  const parsedScheduledIso = useMemo(
    () => parseWitaDateTimeInputToIso(scheduledWitaInput),
    [scheduledWitaInput],
  );

  const handleSelectQuickSlot = (minuteTarget: 0 | 30) => {
    const slot = getNearestWitaSlot(minuteTarget);
    const value = toWitaDateTimeInputValue(slot);
    setScheduledWitaInput(value);
    setFormFeedback(null);
    const label = minuteTarget === 0 ? ':00' : ':30';
    onToast(
      `Waktu target diatur ke slot ${label} terdekat (${formatWitaTimestamp(slot.toISOString())}).`,
      'info',
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormFeedback(null);

    const trimmed = sandiText.trim();
    if (!trimmed) {
      setFormFeedback({
        type: 'error',
        message: 'Tempel sandi METAR, SYNOP, atau SPECI terlebih dahulu.',
      });
      return;
    }

    const isoTarget = parseWitaDateTimeInputToIso(scheduledWitaInput);
    if (!isoTarget) {
      setFormFeedback({
        type: 'error',
        message: 'Pilih tanggal dan waktu target kirim WITA yang valid.',
      });
      return;
    }

    setPendingSubmit({ sandi: trimmed, isoTarget });
  };

  const handleConfirmSchedule = async () => {
    if (!pendingSubmit || isSubmitting) return;
    const { sandi, isoTarget } = pendingSubmit;
    setPendingSubmit(null);

    if (isDemoMode) {
      onDemoAddRow?.(sandi, isoTarget);
      setSandiText('');
      const successMsg = `Simulasi: jadwal ditambahkan untuk ${formatWitaTimestamp(isoTarget)} (otomatis terkirim dalam 10 dtk).`;
      setFormFeedback({ type: 'success', message: successMsg });
      onToast(successMsg, 'success');
      return;
    }

    setIsSubmitting(true);
    try {
      await scheduleGtsQueueItem(sandi, isoTarget);
      if (!mountedRef.current) return;
      setSandiText('');
      const successMsg = `Jadwal berhasil ditambahkan untuk ${formatWitaTimestamp(isoTarget)}.`;
      setFormFeedback({ type: 'success', message: successMsg });
      onToast(successMsg, 'success');
      await loadQueue(true);
      onQueueChanged?.();
    } catch (err) {
      if (!mountedRef.current) return;
      const errMsg =
        err instanceof Error
          ? err.message
          : 'Gagal menjadwalkan kirim ke Supabase.';
      setFormFeedback({ type: 'error', message: errMsg });
      onToast(errMsg, 'error');
    } finally {
      if (mountedRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  const handleConfirmDelete = async (row: GtsQueueRow) => {
    if (row.status !== 'pending') return;

    if (isDemoMode) {
      setConfirmDeleteId(null);
      const removed = onDemoDeleteRow ? onDemoDeleteRow(row.id) : false;
      if (removed) {
        onToast('Simulasi: jadwal demo dibatalkan & dihapus.', 'success');
      }
      return;
    }

    setDeletingId(row.id);

    try {
      const deleted = await cancelPendingGtsQueueItem(row.id);
      if (!mountedRef.current) return;
      setConfirmDeleteId(null);

      if (deleted) {
        setRows((prev) => prev.filter((item) => String(item.id) !== String(row.id)));
        onToast('Jadwal berhasil dibatalkan dan dihapus.', 'success');
        onQueueChanged?.();
      } else {
        onToast(
          'Jadwal tidak dapat dihapus karena statusnya sudah berubah.',
          'warning',
        );
        await loadQueue(true);
        onQueueChanged?.();
      }
    } catch (err) {
      if (!mountedRef.current) return;
      const msg =
        err instanceof Error ? err.message : 'Gagal membatalkan jadwal.';
      onToast(msg, 'error');
    } finally {
      if (mountedRef.current) {
        setDeletingId(null);
      }
    }
  };

  const pendingCount = useMemo(
    () => effectiveRows.filter((r) => r.status === 'pending').length,
    [effectiveRows],
  );

  return (
    <div className="space-y-4">
      {/* Form Input Jadwal */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 transition-colors">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3.5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <span>Form Input Jadwal</span>
          </h3>
          <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
            Tempel sandi lengkap dengan header, lalu tentukan waktu kirim (WITA).
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="supabase-gts-sandi"
                className="text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Sandi Meteorologi
              </label>
              <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                {sandiText.trim().length} karakter
              </span>
            </div>
            <textarea
              id="supabase-gts-sandi"
              rows={4}
              spellCheck={false}
              value={sandiText}
              onChange={(e) => {
                setSandiText(e.target.value);
                if (formFeedback) setFormFeedback(null);
              }}
              placeholder="Tempel sandi lengkap dengan HEADER di sini..."
              className="w-full min-h-[104px] font-mono text-xs sm:text-sm bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-sky-500 resize-y leading-relaxed transition-colors"
            />
          </div>

          <div className="flex flex-col md:flex-row md:flex-wrap xl:flex-nowrap md:items-end gap-2.5 sm:gap-3">
            <div className="w-full md:w-[276px] shrink-0 space-y-1.5">
              <div className="flex items-center justify-between gap-2 whitespace-nowrap">
                <label
                  htmlFor="supabase-gts-time"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Waktu Target Kirim (WITA)
                </label>
                {parsedScheduledIso && (
                  <span className="text-[11px] font-mono text-sky-700 dark:text-sky-300 tabular-nums">
                    {formatUtcTimestamp(parsedScheduledIso)}
                  </span>
                )}
              </div>
              <input
                id="supabase-gts-time"
                type="datetime-local"
                value={scheduledWitaInput}
                onChange={(e) => {
                  setScheduledWitaInput(e.target.value);
                  if (formFeedback) setFormFeedback(null);
                }}
                required
                className="w-full h-10 font-mono text-xs sm:text-sm bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 [color-scheme:light] dark:[color-scheme:dark] [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-75 [&::-webkit-calendar-picker-indicator]:hover:opacity-100 border border-slate-300 dark:border-slate-700 rounded-xl px-3 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-sky-500 transition-colors"
              />
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 flex-1 min-w-0">
              <button
                type="button"
                onClick={() => handleSelectQuickSlot(0)}
                className="h-10 flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-sky-500/15 text-slate-700 dark:text-slate-200 hover:text-sky-700 dark:hover:text-sky-300 border border-slate-200 dark:border-slate-700 hover:border-sky-300 dark:hover:border-sky-500/40 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>:00 terdekat</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectQuickSlot(30)}
                className="h-10 flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-sky-500/15 text-slate-700 dark:text-slate-200 hover:text-sky-700 dark:hover:text-sky-300 border border-slate-200 dark:border-slate-700 hover:border-sky-300 dark:hover:border-sky-500/40 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>:30 terdekat</span>
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !sandiText.trim() || !parsedScheduledIso}
                className="h-10 w-full sm:w-auto sm:ml-auto sm:min-w-[168px] inline-flex items-center justify-center gap-2 bg-sky-600 hover:bg-sky-500 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 dark:disabled:text-slate-500 disabled:cursor-not-allowed text-white font-semibold px-5 rounded-xl text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>Menjadwalkan...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5 shrink-0" />
                    <span>Jadwalkan Kirim</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {formFeedback && (
            <div
              role="status"
              aria-live="polite"
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium flex items-start gap-2 ${
                formFeedback.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200'
              }`}
            >
              {formFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              )}
              <span>{formFeedback.message}</span>
            </div>
          )}
        </form>
      </section>

      {/* Tabel Riwayat & Antrean */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden transition-colors">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Riwayat &amp; Antrean GTS
            </h3>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {effectiveRows.length} terbaru
            </span>
            {pendingCount > 0 && (
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 tabular-nums">
                {pendingCount} Menunggu
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
              {isDemoMode
                ? 'Simulasi lokal · Auto-terkirim 10 dtk'
                : 'Auto-refresh tiap 7 dtk'}
            </span>
            {!isDemoMode && (
              <button
                type="button"
                onClick={() => void loadQueue(true)}
                disabled={isRefreshing}
                className="h-8 inline-flex items-center gap-1.5 text-xs font-semibold px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
                />
                <span>Refresh</span>
              </button>
            )}
          </div>
        </div>

        {loadError && (
          <div className="mx-4 sm:mx-5 mt-3.5 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            <span>{loadError}</span>
          </div>
        )}

        {isInitialLoading ? (
          <div className="py-10 px-5 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400 text-sm">
            <Loader2 className="w-5 h-5 animate-spin text-sky-600 dark:text-sky-400" />
            <span>Memuat antrean GTS...</span>
          </div>
        ) : effectiveRows.length === 0 ? (
          <div className="py-10 px-5 text-center">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Belum ada antrean pengiriman di gts_queue
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Gunakan form di atas untuk menjadwalkan sandi METAR, SYNOP, atau SPECI.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/90 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                    <th className="py-2.5 px-4 sm:px-5 w-[178px] whitespace-nowrap">Jadwal (WITA)</th>
                    <th className="py-2.5 px-4">Sandi</th>
                    <th className="py-2.5 px-3 w-[116px] whitespace-nowrap">Status</th>
                    <th className="py-2.5 px-3 w-[160px] whitespace-nowrap">Terkirim (WITA)</th>
                    <th className="py-2.5 px-4 sm:px-5 w-[156px] text-right whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80 text-xs">
                  {effectiveRows.map((row) => {
                    const badge = getStatusBadge(row.status);
                    const isPending = row.status === 'pending';
                    const isConfirming =
                      confirmDeleteId !== null &&
                      String(confirmDeleteId) === String(row.id);
                    const isDeleting =
                      deletingId !== null && String(deletingId) === String(row.id);

                    return (
                      <tr
                        key={String(row.id)}
                        className="align-top hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors"
                      >
                        <td className="py-3 px-4 sm:px-5 whitespace-nowrap">
                          <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                            {formatWitaTimestamp(row.scheduled_at)}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                            {formatUtcTimestamp(row.scheduled_at)}
                          </div>
                        </td>
                        <td className="py-3 px-4 min-w-[260px]">
                          <pre className="font-mono text-[11.5px] text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 whitespace-pre-wrap break-words leading-relaxed">
                            {row.sandi}
                          </pre>
                          {row.error_msg && (
                            <div className="mt-1.5 text-[11px] text-rose-700 dark:text-rose-300 bg-rose-50/80 dark:bg-rose-500/10 border border-rose-200/80 dark:border-rose-500/25 rounded-lg px-2.5 py-1.5 break-words">
                              <span className="font-semibold">Error: </span>
                              <span>{row.error_msg}</span>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md border ${badge.className}`}
                          >
                            {badge.icon}
                            <span>{badge.label}</span>
                          </span>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap font-mono text-[11.5px] text-slate-600 dark:text-slate-400 tabular-nums">
                          {row.sent_at
                            ? formatWitaTimestamp(row.sent_at, {
                                includeSeconds: true,
                              })
                            : '—'}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap text-right">
                          {isPending ? (
                            isConfirming ? (
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => void handleConfirmDelete(row)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-60"
                                >
                                  {isDeleting ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Trash2 className="w-3 h-3" />
                                  )}
                                  <span>Ya, Hapus</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="inline-flex items-center justify-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                                  aria-label="Batal hapus"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                {isDemoMode && onDemoMarkSent && (
                                  <button
                                    type="button"
                                    onClick={() => onDemoMarkSent(row.id)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 text-[11px] font-semibold transition-colors cursor-pointer"
                                  >
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>Simulasikan Terkirim</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(row.id)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30 text-[11px] font-semibold transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Hapus/Batal</span>
                                </button>
                              </div>
                            )
                          ) : (
                            <span className="text-slate-400 dark:text-slate-600 text-[11px]">
                              —
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-800">
              {effectiveRows.map((row) => {
                const badge = getStatusBadge(row.status);
                const isPending = row.status === 'pending';
                const isConfirming =
                  confirmDeleteId !== null &&
                  String(confirmDeleteId) === String(row.id);
                const isDeleting =
                  deletingId !== null && String(deletingId) === String(row.id);

                return (
                  <div key={String(row.id)} className="p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatWitaTimestamp(row.scheduled_at)}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatUtcTimestamp(row.scheduled_at)}
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md border ${badge.className}`}
                      >
                        {badge.icon}
                        <span>{badge.label}</span>
                      </span>
                    </div>

                    <pre className="font-mono text-xs text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 whitespace-pre-wrap break-all leading-relaxed">
                      {row.sandi}
                    </pre>

                    {row.error_msg && (
                      <div className="text-[11px] text-rose-700 dark:text-rose-300 bg-rose-50/80 dark:bg-rose-500/10 border border-rose-200/80 dark:border-rose-500/25 rounded-lg px-2.5 py-1.5 break-words">
                        <span className="font-semibold">Error: </span>
                        <span>{row.error_msg}</span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {row.sent_at
                          ? `Terkirim: ${formatWitaTimestamp(row.sent_at, { includeSeconds: true })}`
                          : 'Belum terkirim'}
                      </span>

                      {isPending && (
                        isConfirming ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => void handleConfirmDelete(row)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-60"
                            >
                              {isDeleting ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Trash2 className="w-3 h-3" />
                              )}
                              <span>Ya, Hapus</span>
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-medium cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex flex-wrap items-center gap-1.5">
                            {isDemoMode && onDemoMarkSent && (
                              <button
                                type="button"
                                onClick={() => onDemoMarkSent(row.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 text-[11px] font-semibold cursor-pointer"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Simulasikan Terkirim</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(row.id)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30 text-[11px] font-semibold cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Hapus/Batal</span>
                            </button>
                          </div>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Modal Konfirmasi Pengiriman Sandi */}
      {pendingSubmit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gts-confirm-modal-title"
        >
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
            onClick={() => setPendingSubmit(null)}
          />
          <div className="relative z-10 w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3 pb-3.5 mb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-200/80 dark:border-sky-500/30 shrink-0">
                  <Send className="w-4 h-4" />
                </div>
                <h2
                  id="gts-confirm-modal-title"
                  className="text-sm sm:text-base font-bold text-slate-900 dark:text-white"
                >
                  Konfirmasi Pengiriman Sandi
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPendingSubmit(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                aria-label="Tutup dialog konfirmasi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3.5">
              <p className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">
                Anda akan mengirim sandi:
              </p>

              <pre className="w-full max-h-56 overflow-y-auto font-mono text-xs sm:text-sm leading-relaxed text-slate-900 dark:text-emerald-300 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl p-3.5 whitespace-pre-wrap break-all shadow-inner">
                {pendingSubmit.sandi}
              </pre>

              <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-sky-50/80 dark:bg-sky-500/10 border border-sky-200/80 dark:border-sky-500/25 text-xs text-slate-700 dark:text-slate-200">
                <CalendarClock className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                <span>
                  Pada{' '}
                  <strong className="font-mono text-slate-900 dark:text-white tabular-nums">
                    {formatWitaTimestamp(pendingSubmit.isoTarget)}
                  </strong>{' '}
                  <span className="font-mono text-sky-700 dark:text-sky-300 tabular-nums">
                    ({formatUtcTimestamp(pendingSubmit.isoTarget)})
                  </span>
                </span>
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPendingSubmit(null)}
                className="h-10 px-4 rounded-xl text-xs sm:text-sm font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
              >
                Periksa Kembali
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmSchedule()}
                className="h-10 inline-flex items-center justify-center gap-2 px-5 rounded-xl text-xs sm:text-sm font-semibold bg-sky-600 hover:bg-sky-500 text-white shadow-sm shadow-sky-600/20 transition-colors cursor-pointer"
              >
                <Send className="w-3.5 h-3.5 shrink-0" />
                <span>Ya, Jadwalkan</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
