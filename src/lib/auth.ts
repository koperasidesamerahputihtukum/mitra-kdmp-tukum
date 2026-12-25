import { supabase } from './supabase';
import type { AuthenticatedUser, UserRole } from '../types/app';

export type RoleVerificationResult =
  | { ok: true; user: AuthenticatedUser }
  | { ok: false; message: string };

const ALLOWED_ROLES: readonly UserRole[] = ['admin_kdmp', 'mitra_umkm'];

export const ROLE_LABELS: Record<UserRole, string> = {
  admin_kdmp: 'Admin KDMP',
  mitra_umkm: 'Mitra UMKM',
};

function isValidRole(value: unknown): value is UserRole {
  return (
    typeof value === 'string' &&
    ALLOWED_ROLES.includes(value as UserRole)
  );
}

/**
 * Memastikan sesi tidak tertinggal ketika role tidak valid atau tidak sesuai.
 */
export async function safeSignOut(): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.auth.signOut();
  } catch {
    // Abaikan kegagalan jaringan saat membersihkan sesi lokal
  }
}

/**
 * Memeriksa role pengguna dari tabel user_roles.
 * Mitra dapat masuk saat menunggu persetujuan; status menentukan tampilan akses.
 */
export async function verifyUserRole(
  userId: string,
  email: string,
  expectedRole?: UserRole
): Promise<RoleVerificationResult> {
  if (!supabase) {
    return {
      ok: false,
      message:
        'Koneksi Supabase belum dikonfigurasi. Hubungi pengelola sistem.',
    };
  }

  const { data, error } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    await safeSignOut();
    return {
      ok: false,
      message:
        'Gagal memverifikasi role pengguna dari tabel user_roles. Pastikan tabel dan izin baca (RLS) sudah sesuai.',
    };
  }

  if (!data || !data.role) {
    await safeSignOut();
    return {
      ok: false,
      message:
        'Akun Anda belum memiliki hak akses (role) yang terdaftar. Sesi telah diamankan. Hubungi Admin KDMP Tukum.',
    };
  }

  if (!isValidRole(data.role)) {
    await safeSignOut();
    return {
      ok: false,
      message:
        'Role akun tidak dikenali oleh sistem. Akses ditolak dan sesi telah diamankan.',
    };
  }

  if (expectedRole && data.role !== expectedRole) {
    await safeSignOut();
    return {
      ok: false,
      message: `Akun ini terdaftar sebagai ${ROLE_LABELS[data.role]}, bukan ${ROLE_LABELS[expectedRole]}. Sesi telah diamankan. Silakan pilih identitas yang sesuai.`,
    };
  }

  if (data.role === 'mitra_umkm') {
    const { data: partner, error: partnerError } = await supabase
      .from('umkm_partners')
      .select('status, status_reason')
      .eq('user_id', userId)
      .maybeSingle();

    if (partnerError || !partner) {
      await safeSignOut();
      return { ok: false, message: 'Data mitra tidak ditemukan. Silakan hubungi Admin KDMP Tukum.' };
    }
    if (!['active', 'pending', 'rejected', 'inactive'].includes(partner.status)) {
      await safeSignOut();
      return { ok: false, message: 'Status akun mitra tidak dikenali. Hubungi Admin KDMP.' };
    }
  }

  return {
    ok: true,
    user: {
      id: userId,
      email,
      role: data.role,
      partnerStatus: data.role === 'mitra_umkm' ? (await supabase.from('umkm_partners').select('status').eq('user_id', userId).maybeSingle()).data?.status ?? 'pending' : undefined,
    },
  };
}

export function mapAuthErrorMessage(errorMessage: string): string {
  const normalized = errorMessage.toLowerCase();

  if (
    normalized.includes('invalid login credentials') ||
    normalized.includes('invalid_credentials')
  ) {
    return 'Email atau password tidak sesuai. Silakan periksa kembali.';
  }

  if (normalized.includes('email not confirmed')) {
    return 'Email akun Anda belum terverifikasi. Hubungi Admin KDMP Tukum.';
  }

  if (normalized.includes('too many requests')) {
    return 'Terlalu banyak percobaan login. Silakan tunggu beberapa saat lalu coba lagi.';
  }

  if (
    normalized.includes('failed to fetch') ||
    normalized.includes('network')
  ) {
    return 'Tidak dapat terhubung ke server Supabase. Periksa koneksi internet Anda.';
  }

  return 'Tidak dapat masuk saat ini. Periksa email, password, atau konfigurasi Supabase Anda.';
}
