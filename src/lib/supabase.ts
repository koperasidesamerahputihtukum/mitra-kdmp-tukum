import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const rawSupabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const rawPublishableKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';

function isValidSupabaseUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' ||
      (parsed.protocol === 'http:' &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'))
    );
  } catch {
    return false;
  }
}

export const isSupabaseConfigured =
  isValidSupabaseUrl(rawSupabaseUrl) && rawPublishableKey.length > 0;

export const supabaseConfigError = !isSupabaseConfigured
  ? 'Konfigurasi Supabase belum lengkap. Pastikan environment variable VITE_SUPABASE_URL dan VITE_SUPABASE_PUBLISHABLE_KEY sudah diatur.'
  : null;

/**
 * Klien Supabase khusus frontend.
 * Hanya menggunakan publishable key — jangan pernah menaruh service_role key di sini.
 */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(rawSupabaseUrl, rawPublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;
