import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ClipboardPaste,
  Copy,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { FOD_STAFF_LIST, INDO_MONTHS_SHORT } from '../data/stationData';
import type { AwsDerivedMetar, ParsedQam, QamConfig, ToastType } from '../types/qam';
import { renderWhatsAppNodes } from '../utils/metarParser';

interface QamGeneratorPageProps {
  metarInput: string;
  onChangeMetar: (val: string) => void;
  config: QamConfig;
  onUpdateConfig: (patch: Partial<QamConfig>) => void;
  fodSelectValue: string;
  onChangeFodSelect: (val: string) => void;
  customFodName: string;
  onChangeCustomFodName: (val: string) => void;
  autoScheduleFod: boolean;
  onToggleAutoScheduleFod: (checked: boolean) => void;
  parsed: ParsedQam;
  generatedQam: string;
  qamOutput: string;
  onChangeQamOutput: (val: string) => void;
  isManuallyEdited: boolean;
  onResetManualEdit: () => void;
  onSyncTodayUtc: () => void;
  isCurrentArchived: boolean;
  onSaveArchive: (silent?: boolean) => boolean;
  awsDerived: AwsDerivedMetar | null;
  onApplyAwsToMetar: () => void;
  onToast: (msg: string, type?: ToastType) => void;
}

const QUICK_TOKENS: { label: string; token: string; group: 'mod' | 'wx' | 'cld' | 'trend' }[] = [
  { label: '+ COR', token: 'COR', group: 'mod' },
  { label: 'CAVOK', token: 'CAVOK', group: 'mod' },
  { label: '-RA', token: '-RA', group: 'wx' },
  { label: 'RA', token: 'RA', group: 'wx' },
  { label: 'TSRA', token: 'TSRA', group: 'wx' },
  { label: 'VCSH', token: 'VCSH', group: 'wx' },
  { label: 'FEW016CB', token: 'FEW016CB', group: 'cld' },
  { label: 'SCT016', token: 'SCT016', group: 'cld' },
  { label: 'NOSIG', token: 'NOSIG', group: 'trend' },
  { label: 'BECMG', token: 'BECMG', group: 'trend' },
  { label: 'TEMPO', token: 'TEMPO', group: 'trend' },
];

export const QamGeneratorPage: React.FC<QamGeneratorPageProps> = ({
  metarInput,
  onChangeMetar,
  config,
  onUpdateConfig,
  fodSelectValue,
  onChangeFodSelect,
  customFodName,
  onChangeCustomFodName,
  autoScheduleFod,
  onToggleAutoScheduleFod,
  parsed,
  qamOutput,
  onChangeQamOutput,
  isManuallyEdited,
  onResetManualEdit,
  onSyncTodayUtc,
  isCurrentArchived,
  onSaveArchive,
  awsDerived,
  onToast,
}) => {
  const [outputTab, setOutputTab] = useState<'text' | 'wa'>('text');
  const [copiedJustNow, setCopiedJustNow] = useState(false);
  const metarTextareaRef = useRef<HTMLTextAreaElement>(null);
  const ttDecimalInputRef = useRef<HTMLInputElement | null>(null);
  const tdDecimalInputRef = useRef<HTMLInputElement | null>(null);
  const prevMetarTempKeyRef = useRef<string | null>(null);

  const metarTtDefault =
    parsed.numericTemp !== null
      ? parsed.numericTemp < 0
        ? String(parsed.numericTemp)
        : String(parsed.numericTemp).padStart(2, '0')
      : '';
  const metarTdDefault =
    parsed.numericDewPoint !== null
      ? parsed.numericDewPoint < 0
        ? String(parsed.numericDewPoint)
        : String(parsed.numericDewPoint).padStart(2, '0')
      : '';

  // Automatically clear manual integer overrides when the METAR's TT/TD pair changes
  useEffect(() => {
    const key = `${parsed.numericTemp ?? ''}/${parsed.numericDewPoint ?? ''}`;
    if (prevMetarTempKeyRef.current !== null && prevMetarTempKeyRef.current !== key) {
      if (config.ttManual !== undefined || config.tdManual !== undefined) {
        onUpdateConfig({ ttManual: undefined, tdManual: undefined });
      }
    }
    prevMetarTempKeyRef.current = key;
  }, [parsed.numericTemp, parsed.numericDewPoint, config.ttManual, config.tdManual, onUpdateConfig]);

  const selectedFodNipText = useMemo(() => {
    if (fodSelectValue === 'manual') return 'Input Manual';
    if (fodSelectValue === 'none') return 'Tanpa Signature';
    const idx = parseInt(fodSelectValue, 10);
    const staff = FOD_STAFF_LIST[idx] || FOD_STAFF_LIST[0];
    return `NIP. ${staff.nip}`;
  }, [fodSelectValue]);

  const missingCopyFields = useMemo(() => {
    const missing: string[] = [];
    if (parsed.numericTemp === null || parsed.numericDewPoint === null) {
      missing.push('TT/TD pada sandi METAR');
    }
    if (!config.ttDecimal.trim()) missing.push('desimal TT (Suhu)');
    if (!config.tdDecimal.trim()) missing.push('desimal TD (Dew Point)');
    if (!config.qnhDecimal.trim()) missing.push('angka di belakang koma QNH');
    return missing;
  }, [
    parsed.numericTemp,
    parsed.numericDewPoint,
    config.ttDecimal,
    config.tdDecimal,
    config.qnhDecimal,
  ]);

  const missingCopyMessage = useMemo(() => {
    if (missingCopyFields.length === 0) return '';
    if (missingCopyFields.length === 1) {
      return `Anda belum mengisi ${missingCopyFields[0]}.`;
    }
    if (missingCopyFields.length === 2) {
      return `Anda belum mengisi ${missingCopyFields[0]} dan ${missingCopyFields[1]}.`;
    }
    return `Anda belum mengisi ${missingCopyFields.slice(0, -1).join(', ')}, dan ${
      missingCopyFields[missingCopyFields.length - 1]
    }.`;
  }, [missingCopyFields]);

  const isCopyBlocked = !isCurrentArchived && missingCopyFields.length > 0;

  const handlePasteMetar = async () => {
    if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
      try {
        const clipText = await navigator.clipboard.readText();
        if (clipText && clipText.trim()) {
          onChangeMetar(clipText.trim());
          onToast('Sandi METAR ditempel dari clipboard.');
        } else {
          onToast('Clipboard kosong.', 'error');
        }
        return;
      } catch {
        // Fallback focus
      }
    }
    metarTextareaRef.current?.focus();
    onToast('Silakan tekan Ctrl+V / Tempel di kolom sandi.', 'error');
  };

  const handleInsertWatsTemplate = () => {
    const now = new Date();
    const dd = String(now.getUTCDate()).padStart(2, '0');
    const hh = String(now.getUTCHours()).padStart(2, '0');
    const mm = now.getUTCMinutes() < 30 ? '00' : '30';
    const wind = awsDerived?.wind || '00000KT';
    const ttTd = awsDerived?.ttTd || '27/24';
    const qnh = awsDerived?.qnh || 'Q1010';
    const template = `METAR WATS ${dd}${hh}${mm}Z ${wind} 9999 FEW016 ${ttTd} ${qnh} NOSIG=`;
    onChangeMetar(template);
    onToast(
      awsDerived
        ? `Template WATS (${dd}${hh}${mm}Z) diisi dengan data AWS terkini.`
        : `Template WATS (${dd}${hh}${mm}Z) siap diedit.`,
    );
  };

  const handleToggleQuickToken = (token: string) => {
    let raw = metarInput.trim();
    const hasTrailingEq = raw.endsWith('=');
    if (hasTrailingEq) raw = raw.slice(0, -1).trim();

    if (!raw) {
      handleInsertWatsTemplate();
      return;
    }

    const parts = raw.split(/\s+/).filter(Boolean);

    if (token === 'COR') {
      const idx = parts.indexOf('COR');
      if (idx !== -1) {
        parts.splice(idx, 1);
      } else if (parts[0] === 'METAR' || parts[0] === 'SPECI') {
        parts.splice(1, 0, 'COR');
      } else {
        parts.unshift('COR');
      }
    } else if (['NOSIG', 'BECMG', 'TEMPO'].includes(token)) {
      const existingIdx = parts.indexOf(token);
      if (existingIdx !== -1) {
        parts.splice(existingIdx, 1);
      } else {
        if (token === 'NOSIG') {
          // Remove BECMG/TEMPO if setting NOSIG
          const cleaned = parts.filter((p) => p !== 'BECMG' && p !== 'TEMPO');
          cleaned.push('NOSIG');
          onChangeMetar(`${cleaned.join(' ')}=`);
          return;
        }
        const cleaned = parts.filter((p) => p !== 'NOSIG');
        cleaned.push(token);
        onChangeMetar(`${cleaned.join(' ')}=`);
        return;
      }
    } else {
      const existingIdx = parts.indexOf(token);
      if (existingIdx !== -1) {
        parts.splice(existingIdx, 1);
      } else {
        // Insert before TT/TD, QNH, or TREND if found
        const anchorIdx = parts.findIndex(
          (p) =>
            /^(M?\d{2})\/(M?\d{2})$/.test(p) ||
            /^Q\d{4}$/.test(p) ||
            ['NOSIG', 'BECMG', 'TEMPO'].includes(p),
        );
        if (anchorIdx !== -1) {
          parts.splice(anchorIdx, 0, token);
        } else {
          parts.push(token);
        }
      }
    }

    onChangeMetar(`${parts.join(' ')}=`);
  };

  const handleCopyWhatsapp = async () => {
    if (isCurrentArchived) {
      return;
    }
    if (missingCopyFields.length > 0) {
      onToast(missingCopyMessage, 'warning');
      return;
    }
    const textToCopy = qamOutput;
    if (!textToCopy.trim()) {
      onToast('Tidak ada teks QAM untuk disalin.', 'error');
      return;
    }

    let copied = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(textToCopy);
        copied = true;
      } catch {
        copied = false;
      }
    }

    if (!copied) {
      try {
        const tempTextarea = document.createElement('textarea');
        tempTextarea.value = textToCopy;
        tempTextarea.setAttribute('readonly', '');
        tempTextarea.style.position = 'fixed';
        tempTextarea.style.top = '-9999px';
        tempTextarea.style.left = '-9999px';
        document.body.appendChild(tempTextarea);
        tempTextarea.focus();
        tempTextarea.select();
        copied = document.execCommand('copy');
        document.body.removeChild(tempTextarea);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      onSaveArchive(true);
      onToast('QAM berhasil disalin & tersimpan ke Arsip!');
      setCopiedJustNow(true);
      setTimeout(() => setCopiedJustNow(false), 1800);
    } else {
      onToast('Gagal menyalin otomatis. Pilih teks lalu tekan Ctrl+C.', 'error');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT COLUMN (6 cols): METAR Input & Essential Settings */}
      <div className="lg:col-span-6 flex flex-col gap-5">
        {/* METAR / SPECI Input Card */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 transition-colors">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Sandi METAR / SPECI
              </h2>
              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                ·
              </span>
              <span
                className={`text-xs font-mono font-semibold ${
                  !parsed.valid
                    ? 'text-amber-600 dark:text-amber-400'
                    : parsed.rawType === 'SPECI'
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {!parsed.valid ? 'Menunggu Sandi' : `${parsed.rawType} / ${parsed.location}`}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePasteMetar}
                className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-sky-500/15 hover:text-sky-700 dark:hover:text-sky-300 transition-colors whitespace-nowrap"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span></span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeMetar('');
                  metarTextareaRef.current?.focus();
                }}
                className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400 transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span></span>
              </button>
            </div>
          </div>

          <label htmlFor="metarInput" className="sr-only">
            Sandi METAR atau SPECI
          </label>
          <textarea
            ref={metarTextareaRef}
            id="metarInput"
            rows={3}
            spellCheck={false}
            value={metarInput}
            onChange={(e) => onChangeMetar(e.target.value)}
            placeholder="Tempel sandi METAR di sini"
            className="w-full font-mono text-sm bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 rounded-xl border border-slate-300 dark:border-slate-700 focus:border-sky-500 focus:ring-4 focus:ring-sky-500/15 p-3.5 outline-none transition-all resize-y leading-relaxed"
          />

          {/* Quick Token Builder */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
              Sisip cepat:
            </span>
            {QUICK_TOKENS.map((qt) => {
              const isPresent = metarInput.toUpperCase().split(/\s+/).includes(qt.token);
              return (
                <button
                  key={qt.token}
                  type="button"
                  onClick={() => handleToggleQuickToken(qt.token)}
                  className={`px-2 py-1 rounded-md font-mono text-[11px] font-medium border transition-colors ${
                    isPresent
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-sky-400 dark:hover:border-sky-500'
                  }`}
                >
                  {qt.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Essential Parameters & FoD Card */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 transition-colors">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Parameter &amp; Petugas
            </h2>
            <button
              type="button"
              onClick={onSyncTodayUtc}
              className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-200/80 dark:border-sky-400/25 hover:bg-sky-100 dark:hover:bg-sky-500/25 transition-colors"
              title="Sinkronkan Bulan & Tahun ke UTC hari ini"
            >
              Hari Ini (UTC)
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
            {/* Bulan (MM) */}
            <div className="sm:col-span-4">
              <label
                htmlFor="inputMonth"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Bulan (MM)
              </label>
              <select
                id="inputMonth"
                value={config.month}
                onChange={(e) => onUpdateConfig({ month: e.target.value })}
                className="w-full text-sm font-mono font-medium bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 focus:border-sky-500 outline-none transition-colors"
              >
                {INDO_MONTHS_SHORT.map((mName, idx) => {
                  const val = String(idx + 1).padStart(2, '0');
                  return (
                    <option key={val} value={val}>
                      {val} - {mName}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Tahun (YYYY) */}
            <div className="sm:col-span-4">
              <label
                htmlFor="inputYear"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Tahun (YYYY)
              </label>
              <input
                type="number"
                id="inputYear"
                value={config.year}
                onChange={(e) => onUpdateConfig({ year: e.target.value })}
                min={2000}
                max={2100}
                className="w-full text-sm font-mono tabular-nums font-medium bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 focus:border-sky-500 outline-none transition-colors"
              />
            </div>

            {/* Koreksi QFE */}
            <div className="sm:col-span-4">
              <label
                htmlFor="qfeOffset"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Koreksi QFE (QNH − X)
              </label>
              <div className="relative">
                <input
                  type="text"
                  inputMode="decimal"
                  id="qfeOffset"
                  value={config.qfeOffset}
                  onChange={(e) => {
                    const cleaned = e.target.value
                      .replace(',', '.')
                      .replace(/[^\d.-]/g, '')
                      .replace(/(?!^)-/g, '');
                    const parts = cleaned.split('.');
                    const normalized =
                      parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : cleaned;
                    onUpdateConfig({ qfeOffset: normalized });
                  }}
                  placeholder="1"
                  className="w-full text-sm font-mono tabular-nums font-medium bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl pl-3 pr-11 py-2 focus:border-sky-500 outline-none transition-colors"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400">
                  hPa
                </span>
              </div>
            </div>

            {/* Custom Desimal Suhu & Tekanan (TT, TD, QNH) */}
            <div className="sm:col-span-12">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Angka di Belakang Koma
                </span>
                {(config.ttDecimal || config.tdDecimal || config.qnhDecimal || config.ttManual || config.tdManual) && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateConfig({
                        ttManual: undefined,
                        tdManual: undefined,
                        ttDecimal: '',
                        tdDecimal: '',
                        qnhDecimal: '',
                      })
                    }
                    className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    Reset Desimal
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {/* TT Integer + Decimal */}
                <div>
                  <label
                    htmlFor="ttDecimal"
                    className="block text-[11px] font-mono font-medium text-slate-500 dark:text-slate-400 mb-1"
                  >
                    TT (Suhu)
                  </label>
                  <div
                    className={`flex items-center bg-slate-50 dark:bg-slate-950 border rounded-xl px-2 py-1.5 focus-within:border-sky-500 transition-colors ${
                      !config.ttDecimal.trim()
                        ? 'border-amber-400 dark:border-amber-500/70'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    <input
                      type="text"
                      inputMode="numeric"
                      aria-label="Nilai bulat suhu TT (default dari METAR)"
                      title="Default dari METAR. Klik untuk ubah manual (mis. 24 untuk 24.6°C)."
                      maxLength={3}
                      value={config.ttManual ?? metarTtDefault}
                      onFocus={(e) => e.currentTarget.select()}
                      onKeyDown={(e) => {
                        if (e.key === '.' || e.key === ',') {
                          e.preventDefault();
                          ttDecimalInputRef.current?.focus();
                        }
                      }}
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (raw.includes('.') || raw.includes(',')) {
                          const [intPart, decPart] = raw.replace(',', '.').split('.');
                          const cleanInt = (intPart || '').replace(/[^\d-]/g, '').slice(0, 3);
                          const cleanDec = (decPart || '').replace(/[^\d]/g, '').slice(0, 2);
                          onUpdateConfig({
                            ttManual: cleanInt,
                            ...(cleanDec ? { ttDecimal: cleanDec } : {}),
                          });
                          ttDecimalInputRef.current?.focus();
                          return;
                        }
                        const clean = raw.replace(/[^\d-]/g, '').slice(0, 3);
                        onUpdateConfig({ ttManual: clean });
                      }}
                      onBlur={() => {
                        if (config.ttManual !== undefined && config.ttManual.trim() === '') {
                          onUpdateConfig({ ttManual: undefined });
                        }
                      }}
                      placeholder={metarTtDefault || '--'}
                      className={`w-8 shrink-0 text-right font-mono tabular-nums text-sm font-semibold rounded-md px-1 outline-none transition-colors ${
                        config.ttManual !== undefined &&
                        config.ttManual !== '' &&
                        config.ttManual !== metarTtDefault
                          ? 'bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300'
                          : 'bg-slate-200/60 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200'
                      }`}
                    />
                    <span className="text-sm font-mono font-bold text-slate-400 select-none shrink-0 px-0.5">
                      .
                    </span>
                    <input
                      ref={ttDecimalInputRef}
                      type="text"
                      inputMode="numeric"
                      id="ttDecimal"
                      maxLength={2}
                      value={config.ttDecimal}
                      onChange={(e) =>
                        onUpdateConfig({
                          ttDecimal: e.target.value.replace(/[^\d]/g, '').slice(0, 2),
                        })
                      }
                      placeholder="-"
                      className="w-full min-w-0 bg-transparent text-sm font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 outline-none pl-0.5"
                    />
                    <span className="text-[11px] font-mono text-slate-400 select-none shrink-0">
                      °C
                    </span>
                  </div>
                </div>

                {/* TD Integer + Decimal */}
                <div>
                  <label
                    htmlFor="tdDecimal"
                    className="block text-[11px] font-mono font-medium text-slate-500 dark:text-slate-400 mb-1"
                  >
                    TD (Dew Point)
                  </label>
                  <div
                    className={`flex items-center bg-slate-50 dark:bg-slate-950 border rounded-xl px-2 py-1.5 focus-within:border-sky-500 transition-colors ${
                      !config.tdDecimal.trim()
                        ? 'border-amber-400 dark:border-amber-500/70'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    <input
                      type="text"
                      inputMode="numeric"
                      aria-label="Nilai bulat titik embun TD (default dari METAR)"
                      title="Default dari METAR. Klik untuk ubah manual (mis. 25 untuk 25.6°C)."
                      maxLength={3}
                      value={config.tdManual ?? metarTdDefault}
                      onFocus={(e) => e.currentTarget.select()}
                      onKeyDown={(e) => {
                        if (e.key === '.' || e.key === ',') {
                          e.preventDefault();
                          tdDecimalInputRef.current?.focus();
                        }
                      }}
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (raw.includes('.') || raw.includes(',')) {
                          const [intPart, decPart] = raw.replace(',', '.').split('.');
                          const cleanInt = (intPart || '').replace(/[^\d-]/g, '').slice(0, 3);
                          const cleanDec = (decPart || '').replace(/[^\d]/g, '').slice(0, 2);
                          onUpdateConfig({
                            tdManual: cleanInt,
                            ...(cleanDec ? { tdDecimal: cleanDec } : {}),
                          });
                          tdDecimalInputRef.current?.focus();
                          return;
                        }
                        const clean = raw.replace(/[^\d-]/g, '').slice(0, 3);
                        onUpdateConfig({ tdManual: clean });
                      }}
                      onBlur={() => {
                        if (config.tdManual !== undefined && config.tdManual.trim() === '') {
                          onUpdateConfig({ tdManual: undefined });
                        }
                      }}
                      placeholder={metarTdDefault || '--'}
                      className={`w-8 shrink-0 text-right font-mono tabular-nums text-sm font-semibold rounded-md px-1 outline-none transition-colors ${
                        config.tdManual !== undefined &&
                        config.tdManual !== '' &&
                        config.tdManual !== metarTdDefault
                          ? 'bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300'
                          : 'bg-slate-200/60 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200'
                      }`}
                    />
                    <span className="text-sm font-mono font-bold text-slate-400 select-none shrink-0 px-0.5">
                      .
                    </span>
                    <input
                      ref={tdDecimalInputRef}
                      type="text"
                      inputMode="numeric"
                      id="tdDecimal"
                      maxLength={2}
                      value={config.tdDecimal}
                      onChange={(e) =>
                        onUpdateConfig({
                          tdDecimal: e.target.value.replace(/[^\d]/g, '').slice(0, 2),
                        })
                      }
                      placeholder="-"
                      className="w-full min-w-0 bg-transparent text-sm font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 outline-none pl-0.5"
                    />
                    <span className="text-[11px] font-mono text-slate-400 select-none shrink-0">
                      °C
                    </span>
                  </div>
                </div>

                {/* QNH Decimal */}
                <div>
                  <label
                    htmlFor="qnhDecimal"
                    className="block text-[11px] font-mono font-medium text-slate-500 dark:text-slate-400 mb-1"
                  >
                    QNH
                  </label>
                  <div
                    className={`flex items-center bg-slate-50 dark:bg-slate-950 border rounded-xl px-2.5 py-1.5 focus-within:border-sky-500 transition-colors ${
                      !config.qnhDecimal.trim()
                        ? 'border-amber-400 dark:border-amber-500/70'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    <span className="text-xs font-mono tabular-nums text-slate-400 select-none shrink-0">
                      {parsed.numericQnh !== null ? `${parsed.numericQnh}.` : '.'}
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      id="qnhDecimal"
                      maxLength={2}
                      value={config.qnhDecimal}
                      onChange={(e) =>
                        onUpdateConfig({
                          qnhDecimal: e.target.value.replace(/[^\d]/g, '').slice(0, 2),
                        })
                      }
                      placeholder="-"
                      className="w-full min-w-0 bg-transparent text-sm font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 outline-none pl-0.5"
                    />
                    <span className="text-[11px] font-mono text-slate-400 select-none shrink-0">
                      hPa
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Custom Supp Info */}
            <div className="sm:col-span-12">
              <label
                htmlFor="customSuppInfo"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Tambahan Supp. Info <span className="text-slate-400 font-normal">(Opsional)</span>
              </label>
              <input
                type="text"
                id="customSuppInfo"
                value={config.customSuppInfo}
                onChange={(e) => onUpdateConfig({ customSuppInfo: e.target.value })}
                placeholder="Misal: CB TO E"
                className="w-full text-sm font-mono bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 focus:border-sky-500 outline-none transition-colors"
              />
            </div>

            {/* FoD Selector */}
            <div className="sm:col-span-12">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-2.5">
                  <label
                    htmlFor="selectFod"
                    className="text-xs font-medium text-slate-600 dark:text-slate-400"
                  >
                    FoD / Petugas
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={autoScheduleFod}
                      onChange={(e) => onToggleAutoScheduleFod(e.target.checked)}
                      className="w-3.5 h-3.5 rounded text-emerald-600 border-emerald-300 focus:ring-emerald-500"
                    />
                    <span>Auto Jadwal</span>
                  </label>
                </div>
                <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                  {selectedFodNipText}
                </span>
              </div>

              <select
                id="selectFod"
                value={fodSelectValue}
                onChange={(e) => onChangeFodSelect(e.target.value)}
                className="w-full text-sm font-medium bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 focus:border-sky-500 outline-none transition-colors"
              >
                {FOD_STAFF_LIST.map((staff, idx) => (
                  <option key={staff.key} value={String(idx)}>
                    {staff.name}
                  </option>
                ))}
                <option value="manual">Input Manual...</option>
                <option value="none">Tanpa FoD (Kosong)</option>
              </select>

              {fodSelectValue === 'manual' && (
                <div className="mt-2">
                  <input
                    type="text"
                    value={customFodName}
                    onChange={(e) => onChangeCustomFodName(e.target.value)}
                    placeholder="Ketik nama petugas manual, misal: Nama, S.Tr.Met"
                    className="w-full text-sm bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 focus:border-sky-500 outline-none transition-colors"
                  />
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* RIGHT COLUMN (6 cols): Laporan QAM & Preview WhatsApp */}
      <div className="lg:col-span-6 flex flex-col gap-5 lg:sticky lg:top-20">
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 transition-colors">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Laporan QAM</h2>
              {isManuallyEdited && (
                <>
                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
                    Diedit Manual
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onResetManualEdit();
                      onToast('Teks dikembalikan ke hasil otomatis.');
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline ml-1"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </>
              )}
            </div>

            {/* Segmented Tab: Teks QAM | Preview WA */}
            <div
              className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80"
              role="tablist"
            >
              <button
                type="button"
                role="tab"
                aria-selected={outputTab === 'text'}
                onClick={() => setOutputTab('text')}
                className={`px-3 py-1 rounded-lg text-xs transition-all whitespace-nowrap ${
                  outputTab === 'text'
                    ? 'font-semibold bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                    : 'font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Teks QAM
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={outputTab === 'wa'}
                onClick={() => setOutputTab('wa')}
                className={`px-3 py-1 rounded-lg text-xs transition-all whitespace-nowrap ${
                  outputTab === 'wa'
                    ? 'font-semibold bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                    : 'font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Preview WA
              </button>
            </div>
          </div>

          {outputTab === 'text' ? (
            <div>
              <label htmlFor="qamOutput" className="sr-only">
                Hasil Laporan QAM
              </label>
              <textarea
                id="qamOutput"
                rows={18}
                spellCheck={false}
                value={qamOutput}
                onChange={(e) => onChangeQamOutput(e.target.value)}
                className="w-full font-mono text-xs sm:text-[13px] leading-[1.48] bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-emerald-300 rounded-xl border border-slate-300 dark:border-slate-800 p-4 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15 outline-none resize-y shadow-inner"
              />
            </div>
          ) : (
            <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
              <div className="bg-[#075e54] dark:bg-[#1f2c34] text-white px-3.5 py-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-[#075e54] dark:text-emerald-300 font-bold text-[11px] flex items-center justify-center shrink-0">
                    WATS
                  </div>
                  <div>
                    <div className="text-xs font-semibold leading-tight">BMKG Weather-AirNav</div>
                    <div className="text-[10.5px] text-emerald-100/80 dark:text-slate-400">
                      Pratinjau Tampilan WhatsApp
                    </div>
                  </div>
                </div>
                <span className="text-[11px] font-mono text-emerald-100/90">Live</span>
              </div>

              <div className="wa-wallpaper p-4 max-h-[420px] overflow-y-auto">
                <div className="max-w-full ml-auto mr-1.5 wa-bubble-out rounded-xl rounded-tr-none px-3.5 pt-2.5 pb-2 font-wa text-[13px] leading-[1.38] break-words">
                  <div
                    className="whitespace-pre-wrap"
                    dangerouslySetInnerHTML={{ __html: renderWhatsAppNodes(qamOutput) }}
                  />
                  <div className="flex items-center justify-end gap-1 mt-1 select-none">
                    <span className="text-[10px] opacity-70 font-mono tabular-nums">
                      {parsed.previewClock || '11:00'}
                    </span>
                    <svg
                      className="w-4 h-3.5 text-sky-500 dark:text-sky-400"
                      viewBox="0 0 16 15"
                      fill="currentColor"
                    >
                      <path d="M15.01 3.316l-.478-.372a.365.365 0 0 0-.51.063L8.666 9.879a.32.32 0 0 1-.484.033l-.358-.325a.319.319 0 0 0-.484.032l-.378.483a.418.418 0 0 0 .036.541l1.32 1.266c.143.14.361.125.484-.033l6.272-8.048a.366.366 0 0 0-.064-.512zm-4.1 0l-.478-.372a.365.365 0 0 0-.51.063L4.566 9.879a.32.32 0 0 1-.484.033L1.891 7.769a.366.366 0 0 0-.515.006l-.423.433a.364.364 0 0 0 .006.514l3.258 3.185c.143.14.361.125.484-.033l6.272-8.048a.365.365 0 0 0-.063-.51z" />
                    </svg>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Action Toolbar */}
          <div className="mt-4">
            {isCopyBlocked && (
              <div
                role="status"
                className="mb-3 flex items-start gap-2 rounded-xl border border-amber-300/80 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span>{missingCopyMessage}</span>
              </div>
            )}
            <div
              className="relative group"
              title={
                isCurrentArchived
                  ? 'Data sudah disalin dan diarsip'
                  : isCopyBlocked
                    ? missingCopyMessage
                    : undefined
              }
            >
              {(isCurrentArchived || isCopyBlocked) && (
                <div
                  role="tooltip"
                  className="pointer-events-none opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs font-medium max-w-xs text-center shadow-lg border border-slate-700 z-20"
                >
                  {isCurrentArchived ? 'Data sudah disalin dan diarsip' : missingCopyMessage}
                </div>
              )}
              <button
                type="button"
                onClick={handleCopyWhatsapp}
                disabled={isCurrentArchived}
                aria-disabled={isCurrentArchived || isCopyBlocked}
                title={
                  isCurrentArchived
                    ? 'Data sudah disalin dan diarsip'
                    : isCopyBlocked
                      ? missingCopyMessage
                      : undefined
                }
                className={`w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm shadow-sm transition-all ${
                  isCurrentArchived
                    ? 'bg-rose-600 text-white cursor-not-allowed opacity-90 shadow-rose-600/20'
                    : isCopyBlocked
                      ? 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-300 dark:border-slate-700 cursor-not-allowed shadow-none'
                      : copiedJustNow
                        ? 'bg-slate-900 dark:bg-slate-700 text-white hover:bg-slate-800 active:scale-[0.99]'
                        : 'bg-emerald-600 text-white hover:bg-emerald-500 active:scale-[0.99] shadow-emerald-600/20'
                }`}
              >
                {copiedJustNow && !isCurrentArchived ? (
                  <Check className="w-4 h-4 shrink-0" />
                ) : (
                  <Copy className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {copiedJustNow && !isCurrentArchived ? 'Tersalin!' : 'Salin ke WhatsApp'}
                </span>
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
