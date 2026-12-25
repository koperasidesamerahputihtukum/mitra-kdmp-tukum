import { supabase } from './supabase';
import type {
  PartnerFormValues,
  PartnerStatus,
  UmkmPartner,
} from '../types/mitra';

export type PartnerResult<T> =
  | { ok: true; data: T }
  | { ok: false; message: string };

export const PARTNER_STATUS_LABELS: Record<PartnerStatus, string> = {
  pending: 'Pending',
  active: 'Aktif',
  rejected: 'Ditolak',
  inactive: 'Nonaktif',
};

function normalizeOptional(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

function mapPartnerError(
  error: { code?: string; message?: string },
  action: string
): string {
  const code = error.code ?? '';
  const message = (error.message ?? '').toLowerCase();

  if (
    code === '42501' ||
    message.includes('permission denied') ||
    message.includes('row-level security')
  ) {
    return `Tidak memiliki izin untuk ${action}. Pastikan kebijakan RLS tabel umkm_partners untuk role admin_kdmp sudah diperbarui.`;
  }

  if (code === '23505' || message.includes('duplicate key')) {
    return 'Data dengan email tersebut sudah terdaftar di sistem.';
  }

  if (code === '23514' || message.includes('check constraint')) {
    return 'Nilai status atau data tidak sesuai aturan tabel umkm_partners.';
  }

  if (code === 'PGRST205' || message.includes('could not find the table')) {
    return 'Tabel umkm_partners tidak ditemukan di skema public Supabase.';
  }

  if (message.includes('failed to fetch') || message.includes('network')) {
    return 'Gagal terhubung ke server Supabase. Periksa koneksi internet Anda.';
  }

  return `Gagal ${action}. Silakan coba lagi atau periksa konfigurasi database.`;
}

const PARTNER_SELECT_COLUMNS =
  'id, user_id, business_name, owner_name, email, phone, address, business_type, status, rejection_reason, status_reason, created_at, updated_at';

export async function fetchPartners(): Promise<PartnerResult<UmkmPartner[]>> {
  if (!supabase) {
    return {
      ok: false,
      message:
        'Konfigurasi Supabase belum tersedia. Periksa VITE_SUPABASE_URL dan VITE_SUPABASE_PUBLISHABLE_KEY.',
    };
  }

  const { data, error } = await supabase
    .from('umkm_partners')
    .select(PARTNER_SELECT_COLUMNS)
    .order('created_at', { ascending: false });

  if (error) {
    return {
      ok: false,
      message: mapPartnerError(error, 'memuat daftar mitra UMKM'),
    };
  }

  return {
    ok: true,
    data: (data ?? []) as UmkmPartner[],
  };
}

/**
 * Menambahkan mitra baru ke umkm_partners.
 * user_id dibiarkan NULL dan tidak membuat akun Auth otomatis.
 */
export async function createPartner(
  values: PartnerFormValues
): Promise<PartnerResult<UmkmPartner>> {
  if (!supabase) {
    return {
      ok: false,
      message: 'Konfigurasi Supabase belum tersedia.',
    };
  }

  const payload = {
    user_id: null,
    business_name: values.business_name.trim(),
    owner_name: values.owner_name.trim(),
    email: values.email.trim().toLowerCase(),
    phone: normalizeOptional(values.phone),
    address: normalizeOptional(values.address),
    business_type: normalizeOptional(values.business_type),
    status: 'pending' as PartnerStatus,
    rejection_reason: null,
  };

  const { data, error } = await supabase
    .from('umkm_partners')
    .insert(payload)
    .select(PARTNER_SELECT_COLUMNS)
    .single();

  if (error) {
    return {
      ok: false,
      message: mapPartnerError(error, 'menambahkan data mitra'),
    };
  }

  return {
    ok: true,
    data: data as UmkmPartner,
  };
}

export async function updatePartner(
  id: string,
  values: PartnerFormValues
): Promise<PartnerResult<UmkmPartner>> {
  if (!supabase) {
    return {
      ok: false,
      message: 'Konfigurasi Supabase belum tersedia.',
    };
  }

  const payload = {
    business_name: values.business_name.trim(),
    owner_name: values.owner_name.trim(),
    email: values.email.trim().toLowerCase(),
    phone: normalizeOptional(values.phone),
    address: normalizeOptional(values.address),
    business_type: normalizeOptional(values.business_type),
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('umkm_partners')
    .update(payload)
    .eq('id', id)
    .select(PARTNER_SELECT_COLUMNS)
    .single();

  if (error) {
    return {
      ok: false,
      message: mapPartnerError(error, 'memperbarui data mitra'),
    };
  }

  return {
    ok: true,
    data: data as UmkmPartner,
  };
}

export async function updatePartnerStatus(
  id: string,
  status: PartnerStatus,
  rejectionReason?: string
): Promise<PartnerResult<UmkmPartner>> {
  if (!supabase) {
    return {
      ok: false,
      message: 'Konfigurasi Supabase belum tersedia.',
    };
  }

  const trimmedReason = rejectionReason?.trim() ?? '';
  if (status === 'rejected' && !trimmedReason) {
    return {
      ok: false,
      message: 'Alasan penolakan wajib diisi ketika menolak mitra.',
    };
  }

  if (status === 'inactive' && !trimmedReason) {
    return {
      ok: false,
      message: 'Alasan penonaktifan wajib diisi.',
    };
  }

  const payload = {
    status,
    rejection_reason: status === 'rejected' ? trimmedReason : null,
    status_reason: status === 'inactive' ? trimmedReason : null,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('umkm_partners')
    .update(payload)
    .eq('id', id)
    .select(PARTNER_SELECT_COLUMNS)
    .single();

  if (error) {
    return {
      ok: false,
      message: mapPartnerError(error, 'mengubah status mitra'),
    };
  }

  return {
    ok: true,
    data: data as UmkmPartner,
  };
}
