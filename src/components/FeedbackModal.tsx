import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bug,
  ImagePlus,
  Loader2,
  MessageSquarePlus,
  Send,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  FEEDBACK_ALLOWED_IMAGE_TYPES,
  FEEDBACK_MAX_IMAGE_BYTES,
  submitFeedbackReport,
  type FeedbackCategory,
} from '../lib/supabase';
import type { ToastType } from '../types/qam';

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultReporterName: string;
  currentPageName: string;
  isDemoMode?: boolean;
  onToast: (msg: string, type?: ToastType) => void;
}

const CATEGORY_OPTIONS: {
  value: FeedbackCategory;
  label: string;
  icon: React.ReactNode;
  activeClass: string;
}[] = [
  {
    value: 'Bug',
    label: 'Bug',
    icon: <Bug className="w-3.5 h-3.5 shrink-0" />,
    activeClass:
      'bg-rose-600 text-white border-rose-600 shadow-xs shadow-rose-600/20',
  },
  {
    value: 'Masalah',
    label: 'Masalah',
    icon: <Wrench className="w-3.5 h-3.5 shrink-0" />,
    activeClass:
      'bg-amber-500 text-slate-950 border-amber-500 shadow-xs shadow-amber-500/20',
  },
  {
    value: 'Saran',
    label: 'Saran',
    icon: <MessageSquarePlus className="w-3.5 h-3.5 shrink-0" />,
    activeClass:
      'bg-sky-600 text-white border-sky-600 shadow-xs shadow-sky-600/20',
  },
];

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({
  isOpen,
  onClose,
  defaultReporterName,
  currentPageName,
  isDemoMode = false,
  onToast,
}) => {
  const [reporterName, setReporterName] = useState<string>(defaultReporterName);
  const [category, setCategory] = useState<FeedbackCategory>('Bug');
  const [pageName, setPageName] = useState<string>(currentPageName);
  const [description, setDescription] = useState<string>('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Reset and pre-fill fields whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    setReporterName(defaultReporterName);
    setPageName(currentPageName);
    setCategory('Bug');
    setDescription('');
    setImageFile(null);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setErrorMsg(null);
    setIsSubmitting(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [isOpen, defaultReporterName, currentPageName]);

  // Cleanup object URL on unmount or change
  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  // Allow Escape key to close when not submitting
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!FEEDBACK_ALLOWED_IMAGE_TYPES.has(file.type)) {
      setErrorMsg('Format gambar harus PNG, JPG, WebP, GIF, atau BMP (SVG tidak diizinkan).');
      e.target.value = '';
      return;
    }

    if (file.size > FEEDBACK_MAX_IMAGE_BYTES) {
      setErrorMsg(
        `Ukuran gambar terlalu besar (${formatFileSize(file.size)}). Maksimal 5 MB.`,
      );
      e.target.value = '';
      return;
    }

    setErrorMsg(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setImageFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleRemoveImage = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setImageFile(null);
    setPreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const trimmedDesc = description.trim();
    if (!trimmedDesc) {
      setErrorMsg('Deskripsi laporan wajib diisi.');
      return;
    }

    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      if (isDemoMode) {
        await new Promise((resolve) => window.setTimeout(resolve, 400));
        onToast(
          'Simulasi: Laporan berhasil dikirim (Mode Demo — tidak disimpan ke Supabase).',
          'success',
        );
        handleRemoveImage();
        onClose();
        return;
      }

      await submitFeedbackReport({
        reporter_name: reporterName.trim() || null,
        category,
        page_name: pageName.trim() || currentPageName,
        description: trimmedDesc,
        image_file: imageFile,
      });

      onToast('Laporan berhasil dikirim. Terima kasih atas masukannya!', 'success');
      handleRemoveImage();
      onClose();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal mengirim laporan. Silakan coba lagi.';
      setErrorMsg(msg);
      onToast(msg, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
        onClick={() => {
          if (!isSubmitting) onClose();
        }}
      />

      <div className="relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 p-5 sm:p-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3.5 mb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-200/80 dark:border-sky-500/30 shrink-0">
              <MessageSquarePlus className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="feedback-modal-title"
                className="text-sm sm:text-base font-bold text-slate-900 dark:text-white"
              >
                Lapor Bug / Saran
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isDemoMode
                  ? 'Mode Demo: pengiriman hanya simulasi, tidak diunggah ke server.'
                  : 'Bantu kami memperbaiki dan mengembangkan aplikasi TAMS.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
            aria-label="Tutup form laporan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {/* Nama Pelapor & Halaman Terkait */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="feedback-reporter"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Nama Pelapor{' '}
                <span className="font-normal text-slate-400">(opsional)</span>
              </label>
              <input
                id="feedback-reporter"
                type="text"
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                disabled={isSubmitting}
                placeholder="Nama petugas"
                className="w-full h-10 text-xs sm:text-sm bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl px-3 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-sky-500 transition-colors disabled:opacity-60"
              />
            </div>

            <div>
              <label
                htmlFor="feedback-page"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Halaman Terkait
              </label>
              <input
                id="feedback-page"
                type="text"
                value={pageName}
                onChange={(e) => setPageName(e.target.value)}
                disabled={isSubmitting}
                className="w-full h-10 text-xs sm:text-sm bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl px-3 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-sky-500 transition-colors disabled:opacity-60"
              />
            </div>
          </div>

          {/* Kategori Radio Segmented Buttons */}
          <fieldset disabled={isSubmitting}>
            <legend className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Kategori
            </legend>
            <div className="grid grid-cols-3 gap-2">
              {CATEGORY_OPTIONS.map((opt) => {
                const selected = category === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={`h-9 inline-flex items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer select-none ${
                      selected
                        ? opt.activeClass
                        : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <input
                      type="radio"
                      name="feedback-category"
                      value={opt.value}
                      checked={selected}
                      onChange={() => setCategory(opt.value)}
                      className="sr-only"
                    />
                    {opt.icon}
                    <span>{opt.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {/* Deskripsi */}
          <div>
            <label
              htmlFor="feedback-description"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              Deskripsi <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="feedback-description"
              rows={4}
              required
              disabled={isSubmitting}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="Jelaskan kendala, bug, atau saran perbaikan secara singkat..."
              className="w-full text-xs sm:text-sm bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-sky-500 resize-y leading-relaxed transition-colors disabled:opacity-60"
            />
          </div>

          {/* Lampiran Foto Opsional */}
          <div>
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Lampiran Foto{' '}
              <span className="font-normal text-slate-400">
                (opsional, maks. 5 MB)
              </span>
            </span>

            <input
              ref={fileInputRef}
              id="feedback-image-input"
              type="file"
              accept="image/*"
              disabled={isSubmitting}
              onChange={handleFileChange}
              className="sr-only"
            />

            {previewUrl && imageFile ? (
              <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <img
                  src={previewUrl}
                  alt="Pratinjau lampiran"
                  className="w-16 h-16 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                    {imageFile.name}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                    {formatFileSize(imageFile.size)}
                  </div>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={handleRemoveImage}
                    className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Hapus foto</span>
                  </button>
                </div>
              </div>
            ) : (
              <label
                htmlFor="feedback-image-input"
                className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:border-sky-400 dark:hover:border-sky-500/60 text-xs font-medium text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
              >
                <ImagePlus className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                <span>Pilih screenshot atau foto dari perangkat</span>
              </label>
            )}
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Actions */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="h-10 px-4 rounded-xl text-xs sm:text-sm font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !description.trim()}
              className="h-10 inline-flex items-center justify-center gap-2 px-5 rounded-xl text-xs sm:text-sm font-semibold bg-sky-600 hover:bg-sky-500 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed text-white shadow-sm shadow-sky-600/20 transition-colors cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>Mengirim...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5 shrink-0" />
                  <span>Kirim Laporan</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
