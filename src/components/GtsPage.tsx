import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookOpenText,
  CheckCircle2,
  ChevronDown,
  Database,
  Eraser,
  FileCheck2,
  Send,
  ShieldCheck,
} from 'lucide-react';
import type { GtsQueueRow } from '../lib/supabase';
import type {
  GtsSandiType,
  ToastType,
} from '../types/qam';
import {
  decodeGtsSandi,
  type DecodedSandiResult,
} from '../utils/gtsDecoder';
import {
  analyzeGtsSandi,
  applyAutoHeaderToText,
  getTargetUTCDate,
  SANDI_CONFIG,
  type WmoHeaderMode,
} from '../utils/gtsScheduler';
import { SupabaseGtsScheduler } from './SupabaseGtsScheduler';

interface GtsPageProps {
  onToast: (msg: string, type?: ToastType) => void;
  requestedTab?: { mode: 'local' | 'supabase'; nonce: number } | null;
  onQueueChanged?: () => void;
  isDemoMode?: boolean;
  demoRows?: GtsQueueRow[];
  onDemoAddRow?: (sandi: string, isoTarget: string) => void;
  onDemoDeleteRow?: (id: string | number) => boolean;
  onDemoMarkSent?: (id: string | number) => void;
}

export const GtsPage: React.FC<GtsPageProps> = ({
  onToast,
  requestedTab,
  onQueueChanged,
  isDemoMode = false,
  demoRows,
  onDemoAddRow,
  onDemoDeleteRow,
  onDemoMarkSent,
}) => {
  // Active tab: Periksa dan Verifikasi Sandi (default) vs Antrean Kirim (Supabase)
  const [activeMode, setActiveMode] = useState<'supabase' | 'local'>(() =>
    requestedTab ? requestedTab.mode : 'local',
  );

  useEffect(() => {
    if (requestedTab) {
      setActiveMode(requestedTab.mode);
    }
  }, [requestedTab]);

  // Real-time clock state (1s tick)
  const [nowDate, setNowDate] = useState<Date>(() => new Date());

  // Composer state
  const [selectedType, setSelectedType] = useState<GtsSandiType>('SYNOP');
  const [wmoHeaderMode, setWmoHeaderMode] = useState<WmoHeaderMode>('NORMAL');
  const [autoHeaderEnabled, setAutoHeaderEnabled] = useState<boolean>(true);
  const [useTomorrowUTC, setUseTomorrowUTC] = useState<boolean>(false);
  const [sandiText, setSandiText] = useState<string>('');
  const [hasExplicitCheck, setHasExplicitCheck] = useState<boolean>(false);
  const [decodedResult, setDecodedResult] = useState<DecodedSandiResult | null>(null);

  // 1-second real-time UTC clock
  useEffect(() => {
    const tick = () => setNowDate(new Date());
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Clocks formatting
  const utcH = String(nowDate.getUTCHours()).padStart(2, '0');
  const utcM = String(nowDate.getUTCMinutes()).padStart(2, '0');
  const utcS = String(nowDate.getUTCSeconds()).padStart(2, '0');
  const currentUTCStr = `${utcH}:${utcM}:${utcS} UTC`;

  const locH = String(nowDate.getHours()).padStart(2, '0');
  const locM = String(nowDate.getMinutes()).padStart(2, '0');
  const locS = String(nowDate.getSeconds()).padStart(2, '0');
  const currentLocalStr = `Waktu Lokal: ${locH}:${locM}:${locS}`;

  // Auto-header preview & date label
  const targetUTCDate = useMemo(
    () => getTargetUTCDate(useTomorrowUTC),
    [useTomorrowUTC],
  );
  const targetUtcDayStr = String(targetUTCDate.getUTCDate()).padStart(2, '0');

  const sandiAnalysis = useMemo(
    () =>
      analyzeGtsSandi(
        sandiText,
        selectedType,
        utcH,
        utcM,
        autoHeaderEnabled,
        false,
      ),
    [sandiText, selectedType, utcH, utcM, autoHeaderEnabled],
  );

  const handleSelectWmoHeaderMode = (nextMode: WmoHeaderMode) => {
    setWmoHeaderMode(nextMode);
    if (sandiText.trim()) {
      setSandiText(
        applyAutoHeaderToText(
          sandiText,
          selectedType,
          utcH,
          utcM,
          useTomorrowUTC,
          nextMode,
        ),
      );
      setHasExplicitCheck(false);
      setDecodedResult(null);
    }
  };

  // Handlers
  const handleInsertHeader = () => {
    const nextText = applyAutoHeaderToText(
      sandiText,
      selectedType,
      utcH,
      utcM,
      useTomorrowUTC,
      wmoHeaderMode,
    );
    setSandiText(nextText);
    setHasExplicitCheck(false);
    setDecodedResult(null);
    const modeSuffix = wmoHeaderMode !== 'NORMAL' ? ` ${wmoHeaderMode}` : '';
    onToast(
      `Header ${selectedType}${modeSuffix} (${utcH}:${utcM} UTC) disisipkan ke kolom sandi.`,
      'info',
    );
  };

  const handleClearSandi = () => {
    setSandiText('');
    setHasExplicitCheck(false);
    setDecodedResult(null);
  };

  const handleCheckSandi = () => {
    const rawSandi = sandiText.trim();
    if (!rawSandi) {
      setHasExplicitCheck(false);
      setDecodedResult(null);
      onToast('Kolom Sandi GTS masih kosong!', 'error');
      return;
    }

    const result = analyzeGtsSandi(
      rawSandi,
      selectedType,
      utcH,
      utcM,
      autoHeaderEnabled,
      false,
    );
    const decoded = decodeGtsSandi(rawSandi, selectedType);
    setDecodedResult(decoded);
    setHasExplicitCheck(true);

    if (result.status === 'ok') {
      onToast(
        `Sandi valid! Terdeteksi sebagai ${result.detectedLabel} dan sudah sesuai format.`,
        'success',
      );
    } else if (result.status === 'warning') {
      onToast(
        `Perlu diperiksa: ditemukan ${result.issues.length} catatan pada sandi ${selectedType}.`,
        'warning',
      );
    } else {
      onToast(
        `Sandi belum sesuai: ditemukan ${result.issues.length} kesalahan format.`,
        'error',
      );
    }
  };

  return (
    <div className="space-y-4">
      {/* Compact Unified Header Strip: Title | Mode Tabs | Live UTC Clock */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 px-4 sm:px-5 py-3.5 transition-colors">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-col md:flex-row md:items-center gap-2.5 md:gap-3.5 min-w-0">
            <div className="flex items-center justify-between md:justify-start gap-3 min-w-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="bg-sky-600 text-white p-2 rounded-xl shrink-0">
                  <Send className="w-4 h-4" />
                </div>
                <h2 className="text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-white truncate">
                  BMKG GTS Auto-Scheduler
                </h2>
              </div>

              {/* Compact UTC Clock on mobile right side */}
              <div
                className="md:hidden inline-flex items-center gap-2 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 shrink-0"
                title={currentLocalStr}
              >
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                  {currentUTCStr}
                </span>
              </div>
            </div>

            {/* Mode Switcher Tabs — directly beside title */}
            <div
              role="tablist"
              aria-label="Mode Auto-GTS"
              className="h-9 inline-flex self-start md:self-auto items-center p-0.5 gap-0.5 bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 shrink-0"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeMode === 'local'}
                onClick={() => setActiveMode('local')}
                className={`h-full inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                  activeMode === 'local'
                    ? 'bg-white dark:bg-sky-600 text-sky-700 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Verifikasi Sandi</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeMode === 'supabase'}
                onClick={() => setActiveMode('supabase')}
                className={`h-full inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                  activeMode === 'supabase'
                    ? 'bg-white dark:bg-sky-600 text-sky-700 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Database className="w-3.5 h-3.5 shrink-0" />
                <span>Antrean Kirim</span>
              </button>
            </div>
          </div>

          {/* Compact Live UTC Clock on desktop/tablet right side */}
          <div
            className="hidden md:inline-flex items-center gap-2.5 h-9 bg-slate-50 dark:bg-slate-950 px-3 rounded-xl border border-slate-200 dark:border-slate-800 shrink-0"
            title={`${currentLocalStr} · Jam Real-Time Aktif`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400 tracking-wide tabular-nums whitespace-nowrap">
              {currentUTCStr}
            </span>
          </div>
        </div>
      </section>

      {activeMode === 'supabase' ? (
        <SupabaseGtsScheduler
          onToast={onToast}
          onQueueChanged={onQueueChanged}
          isDemoMode={isDemoMode}
          demoRows={demoRows}
          onDemoAddRow={onDemoAddRow}
          onDemoDeleteRow={onDemoDeleteRow}
          onDemoMarkSent={onDemoMarkSent}
        />
      ) : (
        <div className="space-y-4">
          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 transition-colors">
            <h3 className="text-sm font-bold text-slate-800 dark:text-white mb-4 flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <span>Buat Sandi</span>
            </h3>

            {/* 1. Balanced single-row controls: Jenis Sandi | Status Header WMO | Auto-Header */}
            <div className="mb-4">
              <div className="flex flex-col lg:flex-row lg:items-end gap-3">
                <div className="w-full lg:w-[144px] shrink-0">
                  <label
                    htmlFor="gts-sandi-type"
                    className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Jenis Sandi
                  </label>
                  <div className="relative">
                    <select
                      id="gts-sandi-type"
                      value={selectedType}
                      onChange={(e) => {
                        setSelectedType(e.target.value as GtsSandiType);
                        setHasExplicitCheck(false);
                        setDecodedResult(null);
                      }}
                      className="w-full h-10 appearance-none bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl pl-3.5 pr-9 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 hover:border-slate-300 dark:hover:border-slate-600 transition-colors cursor-pointer"
                    >
                      {(['SYNOP', 'METAR', 'TAF', 'WXREV'] as const).map((typeKey) => (
                        <option key={typeKey} value={typeKey}>
                          {typeKey}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 dark:text-slate-500"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                <div className="w-full lg:w-[184px] shrink-0">
                  <label
                    htmlFor="gts-header-mode"
                    className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    <span
                      aria-hidden="true"
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        wmoHeaderMode === 'AAA'
                          ? 'bg-amber-500'
                          : wmoHeaderMode === 'CCA'
                            ? 'bg-rose-500'
                            : wmoHeaderMode === 'RRA'
                              ? 'bg-indigo-500'
                              : 'bg-sky-500'
                      }`}
                    />
                    <span>Status Header</span>
                  </label>
                  <div className="relative">
                    <select
                      id="gts-header-mode"
                      value={wmoHeaderMode}
                      onChange={(e) =>
                        handleSelectWmoHeaderMode(e.target.value as WmoHeaderMode)
                      }
                      className="w-full h-10 appearance-none bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl pl-3.5 pr-9 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 hover:border-slate-300 dark:hover:border-slate-600 transition-colors cursor-pointer"
                    >
                      <option value="NORMAL">Normal</option>
                      <option value="RRA">Terlambat (RRA)</option>
                      <option value="AAA">Amandemen (AAA)</option>
                      <option value="CCA">Koreksi (CCA)</option>
                    </select>
                    <ChevronDown
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 dark:text-slate-500"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                {/* 3. Auto-Header WMO Options (aligned inline) */}
                <div className="flex-1 min-w-0 bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/60 rounded-xl px-3.5 py-1.5 min-h-[40px] flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5">
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none whitespace-nowrap shrink-0">
                    <input
                      type="checkbox"
                      checked={autoHeaderEnabled}
                      onChange={(e) => setAutoHeaderEnabled(e.target.checked)}
                      className="w-3.5 h-3.5 text-sky-600 rounded border-slate-300 dark:border-slate-600 focus:ring-sky-500"
                    />
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Auto-Header
                    </span>
                  </label>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setUseTomorrowUTC((v) => !v)}
                      title="Ubah tanggal UTC antara Hari Ini atau Besok"
                      className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer tabular-nums whitespace-nowrap"
                    >
                      Tgl UTC: {targetUtcDayStr} ({useTomorrowUTC ? 'Besok' : 'Hari Ini'})
                    </button>
                    <button
                      type="button"
                      onClick={handleInsertHeader}
                      className="text-[11px] font-semibold px-3 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white transition cursor-pointer whitespace-nowrap"
                    >
                      + Sisipkan Header
                    </button>
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
                {SANDI_CONFIG[selectedType].headerHint}
                {wmoHeaderMode !== 'NORMAL' ? ` · Indikator: ${wmoHeaderMode}` : ''}
              </p>
            </div>

            {/* 4. Sandi Textarea */}
            <div className="mb-3.5">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="gts-sandi-input"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Sandi GTS
                </label>

                {!sandiAnalysis.isEmpty && (
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
                      sandiAnalysis.status === 'error'
                        ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'
                        : sandiAnalysis.status === 'warning'
                          ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
                          : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                    }`}
                  >
                    {sandiAnalysis.status === 'error' ? (
                      <AlertCircle className="w-3 h-3 shrink-0" />
                    ) : sandiAnalysis.status === 'warning' ? (
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                    )}
                    <span>{sandiAnalysis.badgeText}</span>
                  </span>
                )}
              </div>

              <textarea
                id="gts-sandi-input"
                rows={3}
                spellCheck={false}
                value={sandiText}
                onChange={(e) => {
                  setSandiText(e.target.value);
                  if (hasExplicitCheck) setHasExplicitCheck(false);
                  if (decodedResult) setDecodedResult(null);
                }}
                placeholder={SANDI_CONFIG[selectedType].placeholder}
                className={`w-full min-h-[88px] font-mono text-xs sm:text-sm leading-relaxed bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border rounded-xl p-3 focus:outline-none focus:ring-2 resize-y transition-colors ${
                  sandiAnalysis.isEmpty
                    ? 'border-slate-300 dark:border-slate-700 focus:ring-sky-500 focus:border-sky-500'
                    : sandiAnalysis.status === 'error'
                      ? 'border-rose-400 dark:border-rose-500/70 focus:ring-rose-500 focus:border-rose-500'
                      : sandiAnalysis.status === 'warning'
                        ? 'border-amber-400 dark:border-amber-500/70 focus:ring-amber-500 focus:border-amber-500'
                        : 'border-emerald-400 dark:border-emerald-500/60 focus:ring-emerald-500 focus:border-emerald-500'
                }`}
              />

              {!sandiAnalysis.isEmpty && sandiAnalysis.issues.length > 0 && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`mt-2 rounded-xl border px-3 py-2 text-[11.5px] leading-relaxed ${
                    sandiAnalysis.status === 'error'
                      ? 'bg-rose-50/90 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200'
                      : 'bg-amber-50/90 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30 text-amber-900 dark:text-amber-200'
                  }`}
                >
                  <div className="space-y-1.5">
                    <ul className="space-y-0.5 list-disc list-inside">
                      {sandiAnalysis.issues.map((issue, idx) => (
                        <li key={idx} className="font-medium">
                          {issue}
                        </li>
                      ))}
                    </ul>
                    {sandiAnalysis.suggestions.length > 0 && (
                      <div className="pt-1 border-t border-current/15 text-[11px] opacity-95">
                        <span className="font-semibold">Masukan: </span>
                        {sandiAnalysis.suggestions.join(' ')}
                      </div>
                    )}
                    {(sandiAnalysis.suggestedSwitchType ||
                      sandiAnalysis.missingEquals) && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {sandiAnalysis.suggestedSwitchType && (
                          <button
                            type="button"
                            onClick={() => {
                              const target = sandiAnalysis.suggestedSwitchType!;
                              setSelectedType(target);
                              setHasExplicitCheck(false);
                              setDecodedResult(null);
                              onToast(
                                `Jenis sandi dipindahkan ke ${target}.`,
                                'info',
                              );
                            }}
                            className="px-2 py-0.5 rounded-md font-semibold text-[11px] bg-white dark:bg-slate-900 border border-current/25 hover:opacity-90 transition cursor-pointer"
                          >
                            Pindah ke {sandiAnalysis.suggestedSwitchType}
                          </button>
                        )}
                        {sandiAnalysis.missingEquals && (
                          <button
                            type="button"
                            onClick={() => {
                              setSandiText((prev) => `${prev.trimEnd()}=`);
                              setHasExplicitCheck(false);
                              setDecodedResult(null);
                            }}
                            className="px-2 py-0.5 rounded-md font-semibold text-[11px] bg-white dark:bg-slate-900 border border-current/25 hover:opacity-90 transition cursor-pointer"
                          >
                            + Tambah =
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* 5. Proportional Right-Aligned Action Row */}
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={handleClearSandi}
                disabled={!sandiText}
                className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer"
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>Bersihkan</span>
              </button>

              <button
                type="button"
                onClick={handleCheckSandi}
                className="w-auto px-6 h-10 inline-flex items-center justify-center gap-2 bg-sky-600 hover:bg-sky-500 active:scale-[0.99] text-white font-semibold rounded-xl text-xs sm:text-sm transition cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Cek Sandi</span>
              </button>
            </div>
          </section>

          {/* 6. Hasil Terjemahan & Pembacaan Sandi Card */}
          {hasExplicitCheck && decodedResult && !sandiAnalysis.isEmpty && (
            <section
              aria-live="polite"
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 transition-colors space-y-4"
            >
              {/* Card Header */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <h3 className="text-sm font-bold text-slate-800 dark:text-white flex items-center gap-2">
                  <BookOpenText className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  <span>Hasil Terjemahan &amp; Pembacaan Sandi</span>
                </h3>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-500/30">
                  {decodedResult.title}
                </span>
              </div>

              {/* Compact Validation Status Strip */}
              <div
                role="status"
                className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed flex items-start gap-2 ${
                  sandiAnalysis.status === 'error'
                    ? 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/35 text-rose-800 dark:text-rose-200'
                    : sandiAnalysis.status === 'warning'
                      ? 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/35 text-amber-900 dark:text-amber-200'
                      : 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/35 text-emerald-800 dark:text-emerald-200'
                }`}
              >
                {sandiAnalysis.status === 'error' ? (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                ) : sandiAnalysis.status === 'warning' ? (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                )}
                <span className="font-semibold">
                  {sandiAnalysis.status === 'ok'
                    ? `Format valid: Sandi ${sandiAnalysis.detectedLabel} sudah sesuai standar.`
                    : sandiAnalysis.status === 'warning'
                      ? `Format dikenali dengan ${sandiAnalysis.issues.length} catatan yang perlu diperhatikan.`
                      : `Format belum sesuai: ditemukan ${sandiAnalysis.issues.length} kesalahan.`}
                </span>
              </div>

              {/* Natural Indonesian Narrative */}
              <div className="bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Narasi Cuaca
                </div>
                {decodedResult.narrativeParagraphs.map((para, idx) => (
                  <p
                    key={idx}
                    className="text-xs sm:text-[13px] leading-relaxed text-slate-700 dark:text-slate-200"
                  >
                    {para}
                  </p>
                ))}
                {decodedResult.narrativeItems && decodedResult.narrativeItems.length > 0 && (
                  <ul className="list-disc list-outside pl-4 space-y-1.5 pt-1 border-t border-slate-200/80 dark:border-slate-800 text-xs sm:text-[13px] leading-relaxed text-slate-700 dark:text-slate-200">
                    {decodedResult.narrativeItems.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Structured Element Breakdown per Section */}
              {decodedResult.sections.map((section, sIdx) => (
                <div key={sIdx} className="space-y-2.5">
                  <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800 pb-1.5">
                    {section.title}
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {section.elements.map((el, eIdx) => (
                      <div
                        key={eIdx}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 p-3 flex flex-col gap-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            {el.label}
                          </span>
                          {el.raw && (
                            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
                              {el.raw}
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-medium text-slate-900 dark:text-slate-100 leading-snug break-words">
                          {el.value}
                        </div>
                        {el.note && (
                          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 leading-snug pt-0.5">
                            {el.note}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              {/* Graceful Unknown Tokens Note */}
              {decodedResult.unknownTokens.length > 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 px-3.5 py-2.5 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Catatan (kode belum dikenali):{' '}
                  </span>
                  <span className="font-mono">
                    {decodedResult.unknownTokens.join(', ')}
                  </span>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
};
