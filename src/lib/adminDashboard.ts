import { supabase } from './supabase';

export interface DailySalesPoint { dateKey: string; label: string; totalAmount: number; totalQty: number; }
export interface ActivityItem { id: string; title: string; detail: string; timestamp: string; }
export interface RecentMitraItem { id: string; name: string; owner: string; createdAt: string; }
export interface LowStockItem { id: string; name: string; mitraName: string; stock: number; }
export interface RecentSaleItem { id: string; date: string; productName: string; qty: number; totalSale: number; mitraIncome: number; margin: number; }
export interface AdminDashboardSummary {
  totalMitra: number; totalProduk: number; totalStok: number; totalTerjual: number;
  totalPendapatanMitra: number; totalMarginKoperasi: number; dailySales: DailySalesPoint[];
  recentActivities: ActivityItem[]; recentMitra: RecentMitraItem[];
  lowStockProducts: LowStockItem[]; recentSales: RecentSaleItem[]; dataNotice: string | null;
}
type Row = Record<string, unknown>;
const LOW_STOCK_THRESHOLD = 5;

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number.isFinite(amount) ? amount : 0);
}
export function formatNumber(value: number): string {
  return new Intl.NumberFormat('id-ID').format(Number.isFinite(value) ? value : 0);
}
export function formatShortDate(value: string): string {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}
function createLastSevenDaysSeries(): DailySalesPoint[] {
  const result: DailySalesPoint[] = [];
  const today = new Date();
  for (let offset = 6; offset >= 0; offset--) {
    const day = new Date(today); day.setHours(0, 0, 0, 0); day.setDate(today.getDate() - offset);
    const dateKey = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
    result.push({ dateKey, label: day.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }), totalAmount: 0, totalQty: 0 });
  }
  return result;
}
export function createEmptyDashboardSummary(dataNotice: string | null = null): AdminDashboardSummary {
  return { totalMitra: 0, totalProduk: 0, totalStok: 0, totalTerjual: 0, totalPendapatanMitra: 0, totalMarginKoperasi: 0,
    dailySales: createLastSevenDaysSeries(), recentActivities: [], recentMitra: [], lowStockProducts: [], recentSales: [], dataNotice };
}
function num(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}
function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}
function dateKey(value: unknown): string | null {
  if (typeof value !== 'string' || !value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Dashboard memakai tabel operasional yang sama dengan menu Penjualan dan Persediaan Stok. */
export async function fetchAdminDashboardSummary(startDate?: string, endDate?: string): Promise<AdminDashboardSummary> {
  const empty = createEmptyDashboardSummary();
  if (!supabase) return createEmptyDashboardSummary('Koneksi Supabase belum tersedia. Ringkasan belum dapat dimuat.');

  const [partnerRes, productRes, receiptRes, saleItemRes, saleRes] = await Promise.all([
    supabase.from('umkm_partners').select('id, business_name, owner_name, created_at').order('created_at', { ascending: false }),
    supabase.from('products').select('id, partner_id, product_name, status').order('created_at', { ascending: false }),
    supabase.from('stock_receipt_items').select('product_id, accepted_quantity'),
    supabase.from('sale_items').select('id, sale_id, product_id, partner_id, quantity, base_price, margin_amount, subtotal'),
    supabase.from('sales').select('id, invoice_number, sale_date, total_amount, status').order('sale_date', { ascending: false }),
  ]);
  const failed = [
    partnerRes.error ? 'Mitra UMKM' : '', productRes.error ? 'Produk' : '',
    receiptRes.error ? 'Penerimaan Stok' : '', saleItemRes.error ? 'Rincian Penjualan' : '',
    saleRes.error ? 'Transaksi Penjualan' : '',
  ].filter(Boolean);
  if (failed.length) return { ...empty, dataNotice: `Gagal memuat sumber data: ${failed.join(', ')}. Periksa izin tabel/RLS; angka yang tidak terbaca tidak ditampilkan sebagai angka final.` };

  const partners = (partnerRes.data ?? []) as Row[];
  const products = (productRes.data ?? []) as Row[];
  const receipts = (receiptRes.data ?? []) as Row[];
  const items = (saleItemRes.data ?? []) as Row[];
  const sales = (saleRes.data ?? []) as Row[];
  const partnerNames = new Map<string, string>(partners.map(p => [str(p.id), str(p.business_name, 'Mitra Tanpa Nama')] as [string, string]));
  const productNames = new Map<string, string>(products.map(p => [str(p.id), str(p.product_name, 'Produk')] as [string, string]));
  const salesById = new Map<string, Row>(sales.map(s => [str(s.id), s] as [string, Row]));
  const stockByProduct = new Map<string, number>();
  for (const receipt of receipts) {
    const id = str(receipt.product_id);
    stockByProduct.set(id, (stockByProduct.get(id) ?? 0) + num(receipt.accepted_quantity));
  }
  let totalTerjual = 0, totalPendapatanMitra = 0, totalMarginKoperasi = 0;
  const dailySales = createLastSevenDaysSeries();
  const dailyMap = new Map<string, DailySalesPoint>(dailySales.map(point => [point.dateKey, point] as [string, DailySalesPoint]));
  const recentSales: RecentSaleItem[] = [];
  for (const item of items) {
    const sale = salesById.get(str(item.sale_id));
    if (sale?.status !== 'completed') continue;
    const quantity = num(item.quantity);
    const saleDateKey = dateKey(str(sale.sale_date));
    if ((startDate && (!saleDateKey || saleDateKey < startDate)) || (endDate && (!saleDateKey || saleDateKey > endDate))) continue;
    const partnerIncome = num(item.base_price) * quantity;
    const margin = num(item.margin_amount) * quantity;
    const subtotal = num(item.subtotal);
    totalTerjual += quantity;
    totalPendapatanMitra += partnerIncome;
    totalMarginKoperasi += margin;
    stockByProduct.set(str(item.product_id), (stockByProduct.get(str(item.product_id)) ?? 0) - quantity);
    const saleDate = str(sale?.sale_date);
    const key = dateKey(saleDate);
    if (key && dailyMap.has(key)) {
      const point = dailyMap.get(key)!;
      point.totalAmount += subtotal;
      point.totalQty += quantity;
    }
    recentSales.push({
      id: str(item.id), date: saleDate, productName: productNames.get(str(item.product_id)) ?? 'Produk',
      qty: quantity, totalSale: subtotal, mitraIncome: partnerIncome, margin,
    });
  }
  recentSales.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  const recentMitra: RecentMitraItem[] = partners.slice(0, 5).map(p => ({
    id: str(p.id), name: str(p.business_name, 'Mitra Tanpa Nama'), owner: str(p.owner_name, '-'), createdAt: str(p.created_at),
  }));
  const lowStockProducts: LowStockItem[] = products.filter(p => p.status === 'approved').map(p => ({
    id: str(p.id), name: str(p.product_name, 'Produk'), mitraName: partnerNames.get(str(p.partner_id)) ?? 'Mitra',
    stock: Math.max(0, stockByProduct.get(str(p.id)) ?? 0),
  })).filter(p => p.stock <= LOW_STOCK_THRESHOLD).sort((a, b) => a.stock - b.stock).slice(0, 5);
  const recentActivities: ActivityItem[] = [];
  for (const p of recentMitra) if (p.createdAt) recentActivities.push({
    id: `partner-${p.id}`, title: `Mitra terdaftar: ${p.name}`, detail: 'Data Mitra UMKM', timestamp: p.createdAt,
  });
  for (const item of recentSales.slice(0, 5)) if (item.date) recentActivities.push({
    id: `sale-${item.id}`, title: `Penjualan ${item.productName} (${formatNumber(item.qty)} unit)`,
    detail: formatRupiah(item.totalSale), timestamp: item.date,
  });
  recentActivities.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  return {
    totalMitra: partners.length,
    totalProduk: products.length,
    totalStok: products.filter(p => p.status === 'approved').reduce((sum, p) => sum + Math.max(0, stockByProduct.get(str(p.id)) ?? 0), 0),
    totalTerjual, totalPendapatanMitra, totalMarginKoperasi, dailySales,
    recentActivities: recentActivities.slice(0, 5), recentMitra,
    lowStockProducts, recentSales: recentSales.slice(0, 5), dataNotice: null,
  };
}
