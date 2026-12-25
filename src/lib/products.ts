import { supabase } from './supabase';
import type { UmkmPartner } from '../types/mitra';
import type { ProductFormValues, ProductRecord } from '../types/product';

export type ProductResult<T> =
  | { ok: true; data: T }
  | { ok: false; message: string };

const PRODUCT_COLUMNS =
  'id, partner_id, product_name, category, description, base_price, margin_type, margin_value, consumer_price, status, created_at, updated_at';

function mapError(error: { code?: string; message?: string }, action: string): string {
  const message = (error.message ?? '').toLowerCase();
  if (error.code === '42501' || message.includes('permission denied') || message.includes('row-level security')) {
    return 'Akses ditolak oleh kebijakan keamanan Supabase. Periksa izin dan kebijakan RLS tabel products.';
  }
  if (error.code === '23503') return 'Mitra yang dipilih tidak ditemukan. Muat ulang daftar mitra.';
  if (error.code === '23514') return 'Nilai data tidak sesuai aturan tabel products.';
  if (error.code === 'PGRST205' || message.includes('could not find the table')) return 'Tabel products tidak ditemukan pada skema public Supabase.';
  if (message.includes('failed to fetch') || message.includes('network')) return 'Koneksi ke Supabase gagal. Periksa internet Anda.';
  return `Gagal ${action}. Silakan coba lagi.`;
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

function calculateConsumerPrice(basePrice: number, marginType: 'fixed' | 'percentage', marginValue: number): number {
  const margin = marginType === 'percentage' ? basePrice * marginValue / 100 : marginValue;
  return Math.round(basePrice + margin);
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
    consumer_price: calculateConsumerPrice(basePrice, values.margin_type, marginValue),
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
