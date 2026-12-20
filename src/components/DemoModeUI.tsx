import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  ChevronLeft,
  ChevronRight,
  FileText,
  FlaskConical,
  HelpCircle,
  LogOut,
  MessageSquarePlus,
  Send,
  X,
} from 'lucide-react';

interface DemoBannerProps {
  onExitDemo: () => void;
}

export const DemoBanner: React.FC<DemoBannerProps> = ({ onExitDemo }) => {
  return (
    <div
      role="status"
      aria-live="polite"
      className="sticky top-0 z-40 min-h-10 w-full bg-amber-400 dark:bg-amber-500 text-slate-950 border-b border-amber-500/80 dark:border-amber-600 px-3 sm:px-5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs font-semibold shadow-sm"
    >
      <div className="flex items-center gap-2 min-w-0">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        <span className="leading-snug">
          <strong>MODE DEMO AKTIF</strong> — Semua data &amp; aktivitas di sini hanya
          simulasi lokal (tidak dikirim ke BMKGSoft/Supabase dan tidak disimpan permanen).
        </span>
      </div>
      <button
        type="button"
        onClick={onExitDemo}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 text-amber-300 text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <LogOut className="w-3 h-3 shrink-0" />
        <span>Keluar Demo</span>
      </button>
    </div>
  );
};

interface DemoFloatingButtonProps {
  isDemoMode: boolean;
  onClick: () => void;
}

export const DemoFloatingButton: React.FC<DemoFloatingButtonProps> = ({
  isDemoMode,
  onClick,
}) => {
  return (
    <div className="fixed bottom-6 right-6 z-50 group">
      <button
        type="button"
        onClick={onClick}
        aria-label={isDemoMode ? 'Buka panduan Mode Demo' : 'Mode Demo / Panduan'}
        title={isDemoMode ? 'Panduan Mode Demo' : 'Mode Demo / Panduan'}
        className={`w-12 h-12 rounded-full flex items-center justify-center shadow-lg border transition-all duration-200 cursor-pointer focus:outline-none focus:ring-2 ${
          isDemoMode
            ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 border-amber-300 shadow-amber-500/30 focus:ring-amber-400/50'
            : 'bg-white dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-100 border-slate-200 dark:border-slate-700 shadow-slate-900/20 dark:shadow-black/50 focus:ring-sky-500/50'
        }`}
      >
        {isDemoMode ? (
          <FlaskConical className="w-5 h-5" />
        ) : (
          <HelpCircle className="w-5 h-5" />
        )}
      </button>

      <span
        role="tooltip"
        className="pointer-events-none opacity-0 invisible group-hover:opacity-100 group-hover:visible group-focus-within:opacity-100 group-focus-within:visible transition-opacity duration-150 absolute right-full top-1/2 -translate-y-1/2 mr-3 px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-[11px] font-semibold whitespace-nowrap shadow-lg border border-slate-700"
      >
        {isDemoMode ? 'Panduan / Keluar Demo' : 'Mode Demo / Panduan'}
        <span
          aria-hidden="true"
          className="absolute left-full top-1/2 -translate-y-1/2 -ml-px border-4 border-transparent border-l-slate-900 dark:border-l-slate-800"
        />
      </span>
    </div>
  );
};

interface DemoTourModalProps {
  isOpen: boolean;
  isDemoMode: boolean;
  onClose: () => void;
  onExitDemo: () => void;
}

const TOUR_STEPS = [
  {
    title: '1. Auto-GTS (Simulasi Pengiriman)',
    icon: <Send className="w-5 h-5 text-sky-500 dark:text-sky-400" />,
    description:
      'Coba jadwalkan sandi di tab Antrean Kirim. Modal konfirmasi tetap muncul, dan setelah diklik "Ya, Jadwalkan", sandi masuk dengan status Menunggu. Anda bisa menekan "Simulasikan Terkirim" kapan saja atau menunggu otomatis terkirim dalam 10 detik.',
    tip: 'Aman dicoba: tidak ada data yang dikirim ke Supabase maupun BMKGSoft.',
  },
  {
    title: '2. Generator QAM/PD & Arsip Laporan',
    icon: <FileText className="w-5 h-5 text-emerald-500 dark:text-emerald-400" />,
    description:
      'Buat laporan QAM dari METAR atau Peringatan Dini dari peta Sabu Raijua, lalu simpan ke arsip. Semua record baru langsung muncul di menu Arsip Laporan versi demo (sudah berisi 2 contoh realistis).',
    tip: 'Catatan demo terisolasi penuh dan tidak tersimpan ke Google Sheets atau localStorage asli.',
  },
  {
    title: '3. Indikator Peringatan Header',
    icon: <BellRing className="w-5 h-5 text-amber-500 dark:text-amber-400" />,
    description:
      'Saat ini header menampilkan badge "GTS Gagal: 1" sebagai contoh peringatan otomatis dari antrean simulasi. Klik badge tersebut untuk langsung diarahkan ke tab Antrean Kirim di halaman Auto-GTS.',
    tip: 'Di mode asli, indikator ini memantau tabel gts_queue secara otomatis tiap 18 detik.',
  },
  {
    title: '4. Lapor Bug / Saran',
    icon: <MessageSquarePlus className="w-5 h-5 text-rose-500 dark:text-rose-400" />,
    description:
      'Tombol "Lapor Bug / Saran" berada di bagian bawah sidebar (atau ikon di header saat sidebar disembunyikan). Coba isi deskripsi dan lampirkan foto untuk melihat pratinjau thumbnail.',
    tip: 'Saat dikirim di Mode Demo, foto & laporan tidak diunggah ke server—hanya simulasi.',
  },
] as const;

export const DemoTourModal: React.FC<DemoTourModalProps> = ({
  isOpen,
  isDemoMode,
  onClose,
  onExitDemo,
}) => {
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setStepIdx(0);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const step = TOUR_STEPS[stepIdx];
  const isLast = stepIdx === TOUR_STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-tour-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-amber-400/50 dark:border-amber-500/40 p-5 sm:p-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-300/80 dark:border-amber-500/30 shrink-0">
              <FlaskConical className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="demo-tour-title"
                className="text-sm sm:text-base font-bold text-slate-900 dark:text-white"
              >
                Panduan Mode Demo (Sandbox)
              </h2>
              <p className="text-[11px] font-mono text-amber-700 dark:text-amber-300">
                Langkah {stepIdx + 1} dari {TOUR_STEPS.length}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Tutup panduan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Content */}
        <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center shrink-0">
              {step.icon}
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {step.title}
            </h3>
          </div>
          <p className="text-xs sm:text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">
            {step.description}
          </p>
          <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25 rounded-lg px-2.5 py-1.5">
            {step.tip}
          </p>
        </div>

        {/* Step Dots */}
        <div className="mt-4 flex items-center justify-center gap-1.5">
          {TOUR_STEPS.map((item, idx) => (
            <button
              key={item.title}
              type="button"
              onClick={() => setStepIdx(idx)}
              aria-label={`Langkah ${idx + 1}`}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === stepIdx
                  ? 'w-6 bg-amber-500'
                  : 'w-2 bg-slate-300 dark:bg-slate-700 hover:bg-slate-400 dark:hover:bg-slate-600'
              }`}
            />
          ))}
        </div>

        {/* Actions */}
        <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {stepIdx > 0 ? (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="h-9 inline-flex items-center gap-1 px-3 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Kembali</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-3 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Lewati &amp; Coba Langsung
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isLast ? (
              <button
                type="button"
                onClick={onClose}
                className="h-9 inline-flex items-center gap-1.5 px-4 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors cursor-pointer"
              >
                <span>Mulai Coba Demo</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1))}
                className="h-9 inline-flex items-center gap-1 px-4 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white transition-colors cursor-pointer"
              >
                <span>Lanjut</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {isDemoMode && (
          <div className="mt-3 text-center">
            <button
              type="button"
              onClick={onExitDemo}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
            >
              <LogOut className="w-3 h-3" />
              <span>Keluar dari Mode Demo &amp; kembali ke data asli</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
