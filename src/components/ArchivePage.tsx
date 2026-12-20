import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Cloud,
  CloudDownload,
  Download,
  MoreVertical,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ARCHIVE_SHEET_URL_STORAGE_KEY,
  DEFAULT_ARCHIVE_SHEET_URL,
  DEFAULT_ARCHIVE_WEBHOOK_URL,
} from '../data/stationData';
import type { ArchiveRecord, ToastType } from '../types/qam';

const GoogleSheetsLogo: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M14.5 2H6C4.895 2 4 2.895 4 4V20C4 21.105 4.895 22 6 22H18C19.105 22 20 21.105 20 20V7.5L14.5 2Z"
      fill="#0F9D58"
    />
    <path d="M14.5 2V7.5H20L14.5 2Z" fill="#87CEAC" />
    <path
      d="M7.5 11.25H16.5V17.75H7.5V11.25Z"
      stroke="white"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path d="M7.5 14.5H16.5" stroke="white" strokeWidth="1.2" />
    <path d="M12 11.25V17.75" stroke="white" strokeWidth="1.2" />
  </svg>
);

function formatUtcTimestamp(isoOrStr: string, fallbackDate?: string, fallbackTime?: string): string {
  const cleaned = String(isoOrStr || '').trim().replace(/\s*\([^)]*\)\s*$/, '').trim();
  const parsed = Date.parse(cleaned) || Date.parse(String(isoOrStr || ''));
  if (!Number.isNaN(parsed)) {
    const d = new Date(parsed);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const hh = String(d.getUTCHours()).padStart(2, '0');
    const mi = String(d.getUTCMinutes()).padStart(2, '0');
    const ss = String(d.getUTCSeconds()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss} UTC`;
  }
  if (fallbackDate || fallbackTime) {
    return `${fallbackDate || ''} ${fallbackTime || ''}`.trim();
  }
  return '-';
}

function buildWmoHeaderFromArchive(item: ArchiveRecord): string {
  const ttaaii = item.rawType === 'SPECI' ? 'SPID40' : 'SAID40';
  const station = (item.location || 'WATS').toUpperCase();
  const zMatch = item.metarRaw.match(/\b(\d{6})Z\b/);
  if (zMatch) {
    return `${ttaaii} ${station} ${zMatch[1]}`;
  }
  const ddMatch = item.dateStr?.match(/^(\d{2})\//);
  const tmMatch = item.timeStr?.match(/^(\d{2})\.(\d{2})/);
  if (ddMatch && tmMatch) {
    return `${ttaaii} ${station} ${ddMatch[1]}${tmMatch[1]}${tmMatch[2]}`;
  }
  return `${ttaaii} ${station}`;
}

interface ArchivePageProps {
  archiveList: ArchiveRecord[];
  webhookUrl: string;
  onSaveWebhookUrl: (url: string) => void;
  onPullFromSheets: () => Promise<void>;
  isPullingSheets: boolean;
  onDeleteRecord: (id: string) => void;
  onClearAll: () => void;
  onImportRecords: (records: ArchiveRecord[]) => number;
  onLoadToEditor: (metarRaw: string, label: string) => void;
  onToast: (msg: string, type?: ToastType) => void;
}

export const ArchivePage: React.FC<ArchivePageProps> = ({
  archiveList,
  webhookUrl,
  onSaveWebhookUrl,
  onPullFromSheets,
  isPullingSheets,
  onDeleteRecord,
  onClearAll,
  onImportRecords,
  onToast,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [quickDateMode, setQuickDateMode] = useState<'ALL' | 'TODAY' | 'MONTH' | 'CUSTOM'>('ALL');
  const [dateFilterStr, setDateFilterStr] = useState('');
  const [datePickerVal, setDatePickerVal] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'METAR' | 'SPECI'>('ALL');
  const [cloudDrawerOpen, setCloudDrawerOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [webhookInput, setWebhookInput] = useState(webhookUrl);
  const [archiveSheetUrl, setArchiveSheetUrl] = useState<string>(() => {
    try {
      const saved = (localStorage.getItem(ARCHIVE_SHEET_URL_STORAGE_KEY) || DEFAULT_ARCHIVE_SHEET_URL).trim();
      return /^https:\/\/docs\.google\.com\/spreadsheets\//i.test(saved) ? saved : '';
    } catch {
      return DEFAULT_ARCHIVE_SHEET_URL;
    }
  });
  const [sheetUrlInput, setSheetUrlInput] = useState<string>(archiveSheetUrl);
  const [confirmClear, setConfirmClear] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setWebhookInput(webhookUrl);
  }, [webhookUrl]);

  const handleSaveSheetUrl = () => {
    const cleaned = sheetUrlInput.trim();
    if (cleaned && !/^https:\/\/docs\.google\.com\/spreadsheets\//i.test(cleaned)) {
      onToast('Masukkan URL Google Sheets yang valid (docs.google.com/spreadsheets/...).', 'error');
      return;
    }
    setArchiveSheetUrl(cleaned);
    try {
      if (cleaned) localStorage.setItem(ARCHIVE_SHEET_URL_STORAGE_KEY, cleaned);
      else localStorage.removeItem(ARCHIVE_SHEET_URL_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    onToast(
      cleaned ? 'Link Google Sheet Arsip disimpan.' : 'Link Google Sheet Arsip dihapus.',
      cleaned ? 'success' : 'info',
    );
  };

  const copyText = async (text: string, msg: string) => {
    let ok = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        ok = true;
      } catch {
        ok = false;
      }
    }
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    onToast(ok ? msg : 'Gagal menyalin otomatis.', ok ? 'success' : 'error');
  };

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const df = dateFilterStr.trim().toLowerCase();
    return archiveList.filter((item) => {
      if (typeFilter !== 'ALL' && item.rawType !== typeFilter) return false;
      if (df && !String(item.dateStr || '').toLowerCase().includes(df)) return false;
      if (q) {
        const haystack = [
          item.dateStr,
          item.timeStr,
          item.location,
          item.metarRaw,
          item.weather,
          item.qnh,
          item.fodName,
          item.qamText,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [archiveList, searchQuery, dateFilterStr, typeFilter]);

  const hasActiveFilter = Boolean(searchQuery.trim() || dateFilterStr.trim() || typeFilter !== 'ALL');

  const handleQuickDate = (mode: 'ALL' | 'TODAY' | 'MONTH') => {
    setQuickDateMode(mode);
    setDatePickerVal('');
    const now = new Date();
    const dd = String(now.getUTCDate()).padStart(2, '0');
    const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
    const yyyy = now.getUTCFullYear();
    if (mode === 'TODAY') setDateFilterStr(`${dd}/${mm}/${yyyy}`);
    else if (mode === 'MONTH') setDateFilterStr(`/${mm}/${yyyy}`);
    else setDateFilterStr('');
  };

  const handleDatePickerChange = (val: string) => {
    setDatePickerVal(val);
    if (val) {
      const [y, m, d] = val.split('-');
      setDateFilterStr(`${d}/${m}/${y}`);
      setQuickDateMode('CUSTOM');
    } else {
      setDateFilterStr('');
      setQuickDateMode('ALL');
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setDateFilterStr('');
    setDatePickerVal('');
    setQuickDateMode('ALL');
    setTypeFilter('ALL');
  };

  const handleExportCsv = () => {
    if (filteredList.length === 0) {
      onToast('Tidak ada data arsip untuk diunduh.', 'error');
      return;
    }
    const headers = [
      'Waktu Simpan (ISO)',
      'Jenis',
      'Lokasi',
      'Tanggal',
      'Jam UTC',
      'Angin',
      'Visibilitas',
      'Cuaca',
      'Awan',
      'TT/TD',
      'QNH',
      'QFE',
      'Trend',
      'Petugas (FoD)',
      'Sandi METAR',
      'Laporan QAM',
    ];
    const escCsv = (val: unknown) => {
      const str = String(val ?? '');
      const needsFormulaGuard =
        /^[=+\-@\t\r]/.test(str) && !/^[+-]?\d+(?:[.,]\d+)?$/.test(str.trim());
      const safe = needsFormulaGuard ? `'${str}` : str;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const rows = filteredList.map((r) =>
      [
        r.savedAt,
        r.rawType,
        r.location,
        r.dateStr,
        r.timeStr,
        r.wind,
        r.visibility,
        r.weather,
        r.cloud,
        r.ttTd,
        r.qnh,
        r.qfe,
        r.trend,
        r.fodName,
        r.metarRaw,
        r.qamText,
      ]
        .map(escCsv)
        .join(','),
    );

    const csvContent = '\uFEFF' + [headers.map(escCsv).join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Arsip_QAM_WATS_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast(`Berhasil mengunduh ${filteredList.length} arsip ke CSV Excel.`);
  };

  const handleExportJson = () => {
    setMoreMenuOpen(false);
    if (archiveList.length === 0) {
      onToast('Arsip masih kosong.', 'error');
      return;
    }
    const blob = new Blob([JSON.stringify(archiveList, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Backup_Arsip_QAM_WATS_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast('File backup JSON berhasil diunduh.');
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    setMoreMenuOpen(false);
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = JSON.parse(String(reader.result || '[]'));
        if (!Array.isArray(imported)) throw new Error('Format bukan array');
        const added = onImportRecords(imported);
        onToast(`Berhasil mengimpor ${added} data arsip baru.`);
      } catch {
        onToast('File JSON tidak valid.', 'error');
      }
      e.target.value = '';
    };
    reader.readAsText(file);
  };

  const handleCopyAppsScript = () => {
    const scriptLines = [
      'function doPost(e) {',
      '  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();',
      '  if (sheet.getLastRow() === 0) {',
      '    sheet.appendRow(["Waktu Simpan", "Tanggal", "Jam UTC", "Jenis", "Lokasi", "Sandi METAR", "Petugas (FoD)", "Laporan QAM", "SlotKey"]);',
      '  }',
      '  var data = JSON.parse(e.postData.contents);',
      '  sheet.appendRow([new Date(), data.dateStr, data.timeStr, data.rawType, data.location, data.metarRaw, data.fodName, data.qamText, data.slotKey || ""]);',
      '  return ContentService.createTextOutput("OK");',
      '}',
      '',
      'function doGet(e) {',
      '  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();',
      '  var rows = sheet.getDataRange().getValues();',
      '  var out = [];',
      '  for (var i = 1; i < rows.length; i++) {',
      '    var r = rows[i];',
      '    if (!r[5] || !r[7]) continue;',
      '    out.push({',
      '      savedAt: String(r[0] || ""),',
      '      dateStr: String(r[1] || ""),',
      '      timeStr: String(r[2] || ""),',
      '      rawType: String(r[3] || "METAR"),',
      '      location: String(r[4] || "WATS"),',
      '      metarRaw: String(r[5] || ""),',
      '      fodName: String(r[6] || "-"),',
      '      qamText: String(r[7] || ""),',
      '      slotKey: String(r[8] || (r[3] + "-" + r[4] + "-" + r[1] + "-" + r[2]))',
      '    });',
      '  }',
      '  return ContentService.createTextOutput(JSON.stringify(out.reverse().slice(0, 200))).setMimeType(ContentService.MimeType.JSON);',
      '}',
    ].join('\n');
    copyText(scriptLines, 'Kode Apps Script (2-Arah: doPost + doGet) disalin!');
  };

  const handleClearClick = () => {
    if (archiveList.length === 0) {
      onToast('Arsip sudah kosong.', 'error');
      setMoreMenuOpen(false);
      return;
    }
    if (!confirmClear) {
      setConfirmClear(true);
      setTimeout(() => setConfirmClear(false), 3500);
      return;
    }
    setConfirmClear(false);
    setMoreMenuOpen(false);
    onClearAll();
  };

  return (
    <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-visible transition-colors flex flex-col">
      {/* Header Row */}
      <div className="px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
            Arsip Laporan QAM
          </h2>
          {archiveSheetUrl ? (
            <a
              href={archiveSheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500/40 ${
                webhookUrl.trim()
                  ? 'border-emerald-200/90 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 hover:bg-emerald-100/80 dark:hover:bg-emerald-500/20'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 opacity-75 hover:opacity-100'
              }`}
              title="Buka Google Sheet Arsip di tab baru"
              aria-label="Buka Google Sheet Arsip di tab baru"
            >
              <GoogleSheetsLogo className="w-[18px] h-[18px]" />
            </a>
          ) : (
            <button
              type="button"
              onClick={() => {
                setCloudDrawerOpen(true);
                onToast('Atur URL Google Sheet Arsip di panel Cloud Sheets.', 'info');
              }}
              className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500/40 cursor-pointer ${
                webhookUrl.trim()
                  ? 'border-emerald-200/90 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 hover:bg-emerald-100/80 dark:hover:bg-emerald-500/20'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 opacity-70 hover:opacity-100'
              }`}
              title="Atur link Google Sheet Arsip (belum diisi)"
              aria-label="Atur link Google Sheet Arsip"
            >
              <GoogleSheetsLogo className="w-[18px] h-[18px]" />
            </button>
          )}
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {hasActiveFilter
              ? `${filteredList.length} / ${archiveList.length} laporan`
              : `${archiveList.length} laporan`}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-xl text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh CSV</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setMoreMenuOpen((v) => !v)}
              className="h-9 inline-flex items-center gap-1 px-3 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
              title="Menu Cloud Sheets, Backup, Impor & Hapus Arsip"
            >
              <MoreVertical className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Kelola</span>
            </button>

            {moreMenuOpen && (
              <div className="absolute right-0 mt-2 w-52 rounded-xl bg-white dark:bg-slate-900 shadow-xl border border-slate-200 dark:border-slate-700 p-1.5 z-40 text-xs">
                {webhookUrl.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      void onPullFromSheets();
                    }}
                    disabled={isPullingSheets}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left font-medium text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-500/15 disabled:opacity-60 transition-colors cursor-pointer"
                    title="Tarik data arsip dari Google Sheets (doGet)"
                  >
                    <CloudDownload
                      className={`w-3.5 h-3.5 shrink-0 ${isPullingSheets ? 'animate-pulse' : ''}`}
                    />
                    <span>{isPullingSheets ? 'Menarik...' : 'Tarik dari Sheets'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setCloudDrawerOpen((v) => !v);
                    setMoreMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left font-medium transition-colors cursor-pointer ${
                    cloudDrawerOpen
                      ? 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Cloud className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                    <span>Cloud Sheets</span>
                  </span>
                  {cloudDrawerOpen && (
                    <span className="text-[10px] font-semibold text-sky-600 dark:text-sky-400">
                      Terbuka
                    </span>
                  )}
                </button>

                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

                <button
                  type="button"
                  onClick={handleExportJson}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-slate-400" />
                  <span>Backup File (.JSON)</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-slate-400" />
                  <span>Impor File (.JSON)</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json"
                  onChange={handleImportJson}
                  className="hidden"
                />

                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

                <button
                  type="button"
                  onClick={handleClearClick}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{confirmClear ? 'Klik Lagi untuk Hapus Semua' : 'Kosongkan Arsip'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Cloud Sheets Drawer */}
      {cloudDrawerOpen && (
        <div className="px-4 sm:px-6 py-4 bg-sky-50/50 dark:bg-sky-950/20 border-b border-sky-200/70 dark:border-sky-900/50 text-xs">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div>
                <div className="font-semibold text-slate-900 dark:text-white">
                  URL Webhook Apps Script (2-Arah)
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                  Pasang skrip pada <em>Extensions &gt; Apps Script</em> (<em>Deploy &gt; Web app &gt; Anyone</em>), lalu tempel URL di bawah.
                </p>
              </div>
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                <input
                  type="url"
                  value={webhookInput}
                  onChange={(e) => setWebhookInput(e.target.value)}
                  placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                  className="flex-1 min-w-[200px] h-9 font-mono text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl px-3 focus:border-sky-500 outline-none"
                />
                <button
                  type="button"
                  onClick={() => onSaveWebhookUrl(webhookInput.trim())}
                  className="h-9 px-3.5 rounded-xl font-semibold text-white bg-sky-600 hover:bg-sky-500 transition-colors shrink-0 cursor-pointer"
                >
                  Simpan
                </button>
                {webhookInput.trim() !== DEFAULT_ARCHIVE_WEBHOOK_URL && (
                  <button
                    type="button"
                    onClick={() => {
                      setWebhookInput(DEFAULT_ARCHIVE_WEBHOOK_URL);
                      onSaveWebhookUrl(DEFAULT_ARCHIVE_WEBHOOK_URL);
                    }}
                    className="h-9 px-3 rounded-xl font-medium text-sky-700 dark:text-sky-300 bg-sky-100/80 dark:bg-sky-500/15 hover:bg-sky-200/80 dark:hover:bg-sky-500/25 border border-sky-200 dark:border-sky-500/30 transition-colors shrink-0 cursor-pointer"
                  >
                    Reset
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCopyAppsScript}
                  className="h-9 px-3 rounded-xl font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 transition-colors shrink-0 cursor-pointer"
                >
                  Salin Skrip
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <div>
                <div className="font-semibold text-slate-900 dark:text-white">
                  URL Google Sheet Arsip
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                  Tautan spreadsheet untuk dibuka saat logo Google Sheets di header diklik.
                </p>
              </div>
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                <input
                  type="url"
                  value={sheetUrlInput}
                  onChange={(e) => setSheetUrlInput(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/.../edit"
                  className="flex-1 min-w-[200px] h-9 font-mono text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl px-3 focus:border-emerald-500 outline-none"
                />
                <button
                  type="button"
                  onClick={handleSaveSheetUrl}
                  className="h-9 px-3.5 rounded-xl font-semibold text-white bg-emerald-600 hover:bg-emerald-500 transition-colors shrink-0 cursor-pointer"
                >
                  Simpan Link
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Search & Quick Filter Bar (uniform h-9 controls) */}
      <div className="px-4 sm:px-6 py-3 bg-slate-50/70 dark:bg-slate-950/40 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap lg:flex-nowrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari jam, sandi, cuaca (TSRA/RA), atau petugas..."
            className="w-full h-9 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-3 focus:border-sky-500 outline-none transition-colors"
          />
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          {/* Date Filter Chips */}
          <div className="h-9 inline-flex items-center p-0.5 rounded-xl bg-slate-200/70 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
            {(['ALL', 'TODAY', 'MONTH'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => handleQuickDate(mode)}
                className={`h-full px-2.5 rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  quickDateMode === mode
                    ? 'font-semibold bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {mode === 'ALL' ? 'Semua' : mode === 'TODAY' ? 'Hari Ini' : 'Bulan Ini'}
              </button>
            ))}
          </div>

          {/* Type Filter Chips */}
          <div className="h-9 inline-flex items-center p-0.5 rounded-xl bg-slate-200/70 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
            {(['ALL', 'METAR', 'SPECI'] as const).map((tp) => (
              <button
                key={tp}
                type="button"
                onClick={() => setTypeFilter(tp)}
                className={`h-full px-2.5 rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  typeFilter === tp
                    ? 'font-semibold bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tp === 'ALL' ? 'Semua' : tp}
              </button>
            ))}
          </div>

          <input
            type="date"
            value={datePickerVal}
            onChange={(e) => handleDatePickerChange(e.target.value)}
            className="h-9 text-xs font-mono bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 focus:border-sky-500 outline-none"
            title="Pilih tanggal spesifik"
          />

          {hasActiveFilter && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="h-9 px-3 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 border border-rose-200/70 dark:border-rose-500/25 transition-colors cursor-pointer whitespace-nowrap"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Archive Records Table (flush inside card, no double border) */}
      {filteredList.length === 0 ? (
        <div className="py-16 px-6 text-center text-slate-400 dark:text-slate-500 text-xs sm:text-sm">
          {archiveList.length === 0 ? (
            <span>
              Belum ada laporan di arsip. Laporan otomatis tersimpan saat Anda klik{' '}
              <strong className="text-slate-600 dark:text-slate-300">Salin ke WhatsApp</strong>.
            </span>
          ) : (
            <span>Tidak ada arsip yang cocok dengan filter yang dipilih.</span>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto max-h-[calc(100dvh-235px)] min-h-[280px] overflow-y-auto rounded-b-2xl">
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-slate-950/90 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800">
              <tr className="text-[11px] font-mono font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th scope="col" className="px-4 sm:px-6 py-3 w-[180px] whitespace-nowrap">
                  Waktu (UTC)
                </th>
                <th scope="col" className="px-3 py-3 w-[84px] whitespace-nowrap">
                  Tipe
                </th>
                <th scope="col" className="px-3 py-3 w-[112px] whitespace-nowrap">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 min-w-[300px]">
                  Pesan
                </th>
                <th scope="col" className="px-4 sm:px-6 py-3 w-[164px] text-right whitespace-nowrap">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80 text-xs">
              {filteredList.map((item) => {
                const isSpeci = item.rawType === 'SPECI';
                const savedUtcStr = formatUtcTimestamp(
                  item.savedAt,
                  item.dateStr,
                  item.timeStr,
                );
                const [savedDatePart, ...savedRest] = savedUtcStr.split(' ');
                const savedTimePart = savedRest.join(' ');

                return (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition-colors align-middle"
                  >
                    {/* WAKTU */}
                    <td className="px-4 sm:px-6 py-3 font-mono tabular-nums whitespace-nowrap">
                      <div className="text-slate-800 dark:text-slate-100 font-medium">
                        {savedDatePart}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {savedTimePart || `${item.dateStr} · ${item.timeStr}`}
                      </div>
                    </td>

                    {/* TIPE */}
                    <td className="px-3 py-3 font-mono font-bold whitespace-nowrap">
                      <span
                        className={
                          isSpeci
                            ? 'text-indigo-600 dark:text-indigo-400'
                            : 'text-slate-700 dark:text-slate-200'
                        }
                      >
                        {item.rawType}
                      </span>
                    </td>

                    {/* STATUS */}
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold border bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200/90 dark:border-emerald-500/35">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                        <span>{item.syncedCloud ? 'Tersinkron' : 'Tersimpan'}</span>
                      </span>
                    </td>

                    {/* PESAN */}
                    <td className="px-4 py-3 font-mono leading-relaxed">
                      <div className="text-slate-900 dark:text-slate-100 font-semibold text-[11.5px]">
                        {buildWmoHeaderFromArchive(item)}
                      </div>
                      <div className="text-slate-600 dark:text-slate-300 mt-0.5 break-words">
                        {item.metarRaw}
                      </div>
                    </td>

                    {/* AKSI */}
                    <td className="px-4 sm:px-6 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            copyText(
                              item.metarRaw,
                              `Sandi ${item.rawType} ${item.dateStr} ${item.timeStr} berhasil disalin!`,
                            )
                          }
                          title={`Salin sandi ${item.rawType}`}
                          className="h-8 px-2.5 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-mono font-semibold text-slate-700 dark:text-slate-200 hover:border-sky-400 dark:hover:border-sky-500 hover:text-sky-600 dark:hover:text-sky-300 transition-colors cursor-pointer"
                        >
                          {item.rawType}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            copyText(
                              item.qamText,
                              `Laporan QAM ${item.dateStr} ${item.timeStr} berhasil disalin!`,
                            )
                          }
                          title="Salin Laporan QAM"
                          className="h-8 px-2.5 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-mono font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-400 dark:hover:border-emerald-500 hover:text-emerald-600 dark:hover:text-emerald-300 transition-colors cursor-pointer"
                        >
                          QAM
                        </button>

                        <button
                          type="button"
                          onClick={() => onDeleteRecord(item.id)}
                          title="Hapus arsip"
                          aria-label="Hapus arsip"
                          className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-400 dark:text-slate-500 hover:border-rose-300 dark:hover:border-rose-500/40 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
