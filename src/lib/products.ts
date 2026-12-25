import { supabase } from './supabase';
import type { UmkmPartner } from '../types/mitra';
import type { ProductFormValues, ProductRecord } from '../types/product';

export type ProductResult<T> =
  | { ok: true; data: T }
  | { ok: false; message: string };

const PRODUCT_COLUMNS =
  'id, partner_id, product_name, category, description, base_price, margin_type, margin_value, consumer_price, status, created_at, updated_at';

function mapError(error: { code?: string; message?: string; details?: string | null; hint?: string | null }, action: string): string {
  // Tampilkan detail asli dari Supabase agar penyebab kegagalan dapat diperiksa,
  // bukan menggantinya dengan pesan umum yang menyembunyikan error database.
  const parts = [
    error.code ? `Kode: ${error.code}` : null,
    error.message ?? null,
    error.details ?? null,
    error.hint ? `Petunjuk: ${error.hint}` : null,
  ].filter(Boolean);
  return `Gagal ${action}. ${parts.join(' — ') || 'Supabase tidak memberikan detail error.'}`;
}

export async function fetchProducts(): Promise<ProductResult<ProductRecord[]>> {
  if (!supabase) return { ok: false, message: 'Konfigurasi Supabase belum tersedia.' };
  const { data, error } = await supabase
    .from('products')
    .select(PRODUCT_COLUMNS)
    .order('created_at', { ascending: false });
  if (error) return { ok: false, message: mapError(error, 'memuat produk') };
  return { ok: true, data: (data ?? []) as ProductRecord[] };
}

export async function fetchActiveProductPartners(): Promise<ProductResult<UmkmPartner[]>> {
  if (!supabase) return { ok: false, message: 'Konfigurasi Supabase belum tersedia.' };
  const { data, error } = await supabase
    .from('umkm_partners')
    .select('id, user_id, business_name, owner_name, email, phone, address, business_type, status, rejection_reason, created_at, updated_at')
    .eq('status', 'active')
    .order('business_name', { ascending: true });
  if (error) return { ok: false, message: mapError(error, 'memuat mitra aktif') };
  return { ok: true, data: (data ?? []) as UmkmPartner[] };
}

function toPayload(values: ProductFormValues) {
  const basePrice = Number(values.base_price);
  const marginValue = Number(values.margin_value);
  return {
    partner_id: values.partner_id,
    product_name: values.product_name.trim(),
    category: values.category.trim() || null,
    description: values.description.trim() || null,
    base_price: basePrice,
    margin_type: values.margin_type,
    margin_value: marginValue,
    // consumer_price adalah generated column di Supabase; jangan dikirim saat INSERT/UPDATE.
    updated_at: new Date().toISOString(),
  };
}

export async function saveProduct(values: ProductFormValues, productId?: string): Promise<ProductResult<ProductRecord>> {
  if (!supabase) return { ok: false, message: 'Konfigurasi Supabase belum tersedia.' };
  const payload = toPayload(values);
  const result = productId
    ? await supabase.from('products').update(payload).eq('id', productId).select(PRODUCT_COLUMNS).single()
    : await supabase.from('products').insert({ ...payload, status: 'approved' }).select(PRODUCT_COLUMNS).single();
  if (result.error) return { ok: false, message: mapError(result.error, productId ? 'memperbarui produk' : 'menambahkan produk') };
  return { ok: true, data: result.data as ProductRecord };
}

export async function fetchAllPartners(): Promise<ProductResult<UmkmPartner[]>> {
  if (!supabase) return { ok: false, message: 'Konfigurasi Supabase belum tersedia.' };
  const { data, error } = await supabase
    .from('umkm_partners')
    .select('id, user_id, business_name, owner_name, email, phone, address, business_type, status, rejection_reason, created_at, updated_at')
    .order('business_name', { ascending: true });
  if (error) return { ok: false, message: mapError(error, 'memuat seluruh riwayat mitra') };
  return { ok: true, data: (data ?? []) as UmkmPartner[] };
}
