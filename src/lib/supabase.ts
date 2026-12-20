import { createClient } from '@supabase/supabase-js';

export type GtsQueueStatus = 'pending' | 'sent' | 'dry_run_ok' | 'failed';

export interface GtsQueueRow {
  id: string | number;
  sandi: string;
  scheduled_at: string;
  status: GtsQueueStatus | string;
  sent_at: string | null;
  error_msg: string | null;
}

const DEFAULT_SUPABASE_URL = 'https://fcdxwqixwnersaxsksnu.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZjZHh3cWl4d25lcnNheHNrc251Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc2MDQ0ODQsImV4cCI6MjExMzE4MDQ4NH0.Uk7RUzUSWl2ZB8cP0drM8avcU_jjTBb7zwBhjczDxUc';

const envUrl =
  typeof import.meta.env.VITE_SUPABASE_URL === 'string'
    ? import.meta.env.VITE_SUPABASE_URL.trim()
    : '';
const envAnonKey =
  typeof import.meta.env.VITE_SUPABASE_ANON_KEY === 'string'
    ? import.meta.env.VITE_SUPABASE_ANON_KEY.trim()
    : '';

const SUPABASE_URL = envUrl || DEFAULT_SUPABASE_URL;
const SUPABASE_ANON_KEY = envAnonKey || DEFAULT_SUPABASE_ANON_KEY;

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});

const GTS_QUEUE_COLUMNS = 'id, sandi, scheduled_at, status, sent_at, error_msg';
const MAX_SANDI_LENGTH = 10000;

export async function fetchGtsQueue(limit = 15): Promise<GtsQueueRow[]> {
  const safeLimit = Math.min(Math.max(Math.trunc(limit), 1), 50);

  const { data, error } = await supabase
    .from('gts_queue')
    .select(GTS_QUEUE_COLUMNS)
    .order('scheduled_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(safeLimit);

  if (error) {
    throw new Error(error.message || 'Gagal memuat antrean GTS dari server.');
  }

  return (data ?? []) as GtsQueueRow[];
}

export async function scheduleGtsQueueItem(
  sandiRaw: string,
  scheduledAtIso: string,
): Promise<GtsQueueRow> {
  const sandi = sandiRaw.trim();
  if (!sandi) {
    throw new Error('Isi sandi tidak boleh kosong.');
  }
  if (sandi.length > MAX_SANDI_LENGTH) {
    throw new Error(`Panjang sandi melebihi batas maksimum (${MAX_SANDI_LENGTH} karakter).`);
  }

  const parsedTime = Date.parse(scheduledAtIso);
  if (Number.isNaN(parsedTime)) {
    throw new Error('Waktu target kirim tidak valid.');
  }

  const normalizedIso = new Date(parsedTime).toISOString();

  const { data, error } = await supabase
    .from('gts_queue')
    .insert({
      sandi,
      scheduled_at: normalizedIso,
      status: 'pending',
    })
    .select(GTS_QUEUE_COLUMNS)
    .single();

  if (error) {
    throw new Error(error.message || 'Gagal menjadwalkan pengiriman sandi.');
  }

  return data as GtsQueueRow;
}

export async function cancelPendingGtsQueueItem(id: string | number): Promise<boolean> {
  if (id === null || id === undefined || String(id).trim() === '') {
    throw new Error('ID jadwal tidak valid.');
  }

  const { data, error } = await supabase
    .from('gts_queue')
    .delete()
    .eq('id', id)
    .eq('status', 'pending')
    .select('id');

  if (error) {
    throw new Error(error.message || 'Gagal membatalkan jadwal.');
  }

  return Array.isArray(data) && data.length > 0;
}

export interface GtsQueueHealth {
  failedCount: number;
  overdueCount: number;
  upcomingPendingCount: number;
  lastCheckedAt: number | null;
}

const FAILED_WINDOW_MS = 24 * 60 * 60 * 1000;
const OVERDUE_THRESHOLD_MS = 2 * 60 * 1000;

export async function fetchGtsQueueHealth(): Promise<GtsQueueHealth> {
  const { data, error } = await supabase
    .from('gts_queue')
    .select('id, scheduled_at, status, sent_at')
    .in('status', ['pending', 'failed'])
    .order('scheduled_at', { ascending: false })
    .limit(100);

  if (error) {
    throw new Error(error.message || 'Gagal memeriksa status antrean GTS.');
  }

  const nowMs = Date.now();
  const failedCutoffMs = nowMs - FAILED_WINDOW_MS;
  const overdueCutoffMs = nowMs - OVERDUE_THRESHOLD_MS;

  let failedCount = 0;
  let overdueCount = 0;
  let upcomingPendingCount = 0;

  for (const row of (data ?? []) as Pick<
    GtsQueueRow,
    'id' | 'scheduled_at' | 'status' | 'sent_at'
  >[]) {
    if (row.status === 'failed') {
      const refIso = row.sent_at || row.scheduled_at;
      const refMs = Date.parse(refIso);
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
}

export type FeedbackCategory = 'Bug' | 'Masalah' | 'Saran';

export interface FeedbackReportInput {
  reporter_name: string | null;
  category: FeedbackCategory;
  page_name: string;
  description: string;
  image_file: File | null;
}

export const FEEDBACK_MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const FEEDBACK_ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/bmp',
]);
const FEEDBACK_BUCKET_NAME = 'feedback-images';

function sanitizeFileName(rawName: string): string {
  const trimmed = rawName.trim().toLowerCase();
  const safe = trimmed.replace(/[^a-z0-9._-]+/g, '-').replace(/-+/g, '-');
  return safe || 'lampiran.png';
}

export async function submitFeedbackReport(
  input: FeedbackReportInput,
): Promise<void> {
  const description = input.description.trim();
  if (!description) {
    throw new Error('Deskripsi laporan wajib diisi.');
  }

  let imageUrl: string | null = null;

  if (input.image_file) {
    const file = input.image_file;
    if (!FEEDBACK_ALLOWED_IMAGE_TYPES.has(file.type)) {
      throw new Error('Format gambar harus PNG, JPG, WebP, GIF, atau BMP (SVG tidak diizinkan).');
    }
    if (file.size > FEEDBACK_MAX_IMAGE_BYTES) {
      throw new Error('Ukuran gambar maksimal 5 MB.');
    }

    const filePath = `${Date.now()}-${sanitizeFileName(file.name)}`;
    const { error: uploadError } = await supabase.storage
      .from(FEEDBACK_BUCKET_NAME)
      .upload(filePath, file, {
        contentType: file.type,
        cacheControl: '3600',
        upsert: false,
      });

    if (uploadError) {
      throw new Error(
        uploadError.message || 'Gagal mengunggah gambar ke penyimpanan.',
      );
    }

    const { data: publicUrlData } = supabase.storage
      .from(FEEDBACK_BUCKET_NAME)
      .getPublicUrl(filePath);

    imageUrl = publicUrlData?.publicUrl || null;
  }

  const { error: insertError } = await supabase.from('feedback_reports').insert({
    reporter_name: input.reporter_name?.trim() || null,
    category: input.category,
    page_name: input.page_name.trim() || '-',
    description,
    image_url: imageUrl,
    status: 'baru',
  });

  if (insertError) {
    throw new Error(
      insertError.message || 'Gagal mengirim laporan ke server.',
    );
  }
}


