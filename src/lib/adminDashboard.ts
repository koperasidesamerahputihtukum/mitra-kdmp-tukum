import { supabase } from './supabase';

export interface DailySalesPoint {
  dateKey: string;
  label: string;
  totalAmount: number;
  totalQty: number;
}

export interface ActivityItem {
  id: string;
  title: string;
  detail: string;
  timestamp: string;
}

export interface RecentMitraItem {
  id: string;
  name: string;
  owner: string;
  createdAt: string;
}

export interface LowStockItem {
  id: string;
  name: string;
  mitraName: string;
  stock: number;
}

export interface RecentSaleItem {
  id: string;
  date: string;
  productName: string;
  qty: number;
  totalSale: number;
  mitraIncome: number;
  margin: number;
}

export interface AdminDashboardSummary {
  totalMitra: number;
  totalProduk: number;
  totalStok: number;
  totalTerjual: number;
  totalPendapatanMitra: number;
  totalMarginKoperasi: number;
  dailySales: DailySalesPoint[];
  recentActivities: ActivityItem[];
  recentMitra: RecentMitraItem[];
  lowStockProducts: LowStockItem[];
  recentSales: RecentSaleItem[];
  dataNotice: string | null;
}

export function formatRupiah(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(safeAmount);
}

export function formatNumber(value: number): string {
  const safeValue = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('id-ID').format(safeValue);
}

export function formatShortDate(value: string): string {
  if (!value) return '-';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '-';
  return parsed.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function createLastSevenDaysSeries(): DailySalesPoint[] {
  const series: DailySalesPoint[] = [];
  const today = new Date();

  for (let offset = 6; offset >= 0; offset -= 1) {
    const day = new Date(today);
    day.setHours(0, 0, 0, 0);
    day.setDate(today.getDate() - offset);

    const year = day.getFullYear();
    const month = String(day.getMonth() + 1).padStart(2, '0');
    const date = String(day.getDate()).padStart(2, '0');

    series.push({
      dateKey: `${year}-${month}-${date}`,
      label: day.toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
      }),
      totalAmount: 0,
      totalQty: 0,
    });
  }

  return series;
}

export function createEmptyDashboardSummary(
  dataNotice: string | null = null
): AdminDashboardSummary {
  return {
    totalMitra: 0,
    totalProduk: 0,
    totalStok: 0,
    totalTerjual: 0,
    totalPendapatanMitra: 0,
    totalMarginKoperasi: 0,
    dailySales: createLastSevenDaysSeries(),
    recentActivities: [],
    recentMitra: [],
    lowStockProducts: [],
    recentSales: [],
    dataNotice,
  };
}

function toSafeNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function toSafeString(value: unknown, fallback = '-'): string {
  return typeof value === 'string' && value.trim() !== ''
    ? value.trim()
    : fallback;
}

function getDateKey(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const date = String(parsed.getDate()).padStart(2, '0');
  return `${year}-${month}-${date}`;
}

const LOW_STOCK_THRESHOLD = 5;

/**
 * Mengambil ringkasan dashboard secara read-only dari Supabase jika tabel sudah tersedia.
 * Tidak mengubah database dan tidak pernah mengarang angka demo.
 */
export async function fetchAdminDashboardSummary(): Promise<AdminDashboardSummary> {
  const empty = createEmptyDashboardSummary();

  if (!supabase) {
    return createEmptyDashboardSummary(
      'Koneksi Supabase belum tersedia. Ringkasan ditampilkan dengan nilai 0 dan kondisi kosong.'
    );
  }

  const dailySales = createLastSevenDaysSeries();
  const dailyMap = new Map(dailySales.map((point) => [point.dateKey, point]));
  const unavailableSources: string[] = [];

  let totalMitra = 0;
  let totalProduk = 0;
  let totalStok = 0;
  let totalTerjual = 0;
  let totalPendapatanMitra = 0;
  let totalMarginKoperasi = 0;
  const recentMitra: RecentMitraItem[] = [];
  const lowStockProducts: LowStockItem[] = [];
  const recentSales: RecentSaleItem[] = [];
  const recentActivities: ActivityItem[] = [];

  // 1. Mitra UMKM dari tabel umkm_partners
  const mitraResult = await supabase
    .from('umkm_partners')
    .select('id, business_name, owner_name, created_at', { count: 'exact' })
    .order('created_at', { ascending: false })
    .limit(5);

  if (mitraResult.error) {
    unavailableSources.push('Data Mitra UMKM');
  } else {
    totalMitra = mitraResult.count ?? (mitraResult.data?.length ?? 0);
    for (const row of mitraResult.data ?? []) {
      const record = row as Record<string, unknown>;
      const id = toSafeString(record.id, '');
      const name = toSafeString(record.business_name, 'Mitra Tanpa Nama');
      const owner = toSafeString(record.owner_name, '-');
      const createdAt = toSafeString(record.created_at, '');

      recentMitra.push({ id: id || name, name, owner, createdAt });
      if (createdAt) {
        recentActivities.push({
          id: `mitra-${id || name}`,
          title: `Mitra terdaftar: ${name}`,
          detail: 'Data Mitra UMKM',
          timestamp: createdAt,
        });
      }
    }
  }

  // 2. Produk & Stok (jika tabel tersedia)
  const produkResult = await supabase
    .from('produk')
    .select('*', { count: 'exact' });

  if (produkResult.error) {
    unavailableSources.push('Data Produk');
  } else {
    const rows = (produkResult.data ?? []) as Record<string, unknown>[];
    totalProduk = produkResult.count ?? rows.length;

    for (const record of rows) {
      const id = toSafeString(record.id, '');
      const name = toSafeString(
        record.nama_produk ?? record.nama,
        'Produk Tanpa Nama'
      );
      const mitraName = toSafeString(
        record.nama_mitra ?? record.nama_usaha,
        '-'
      );
      const stock = toSafeNumber(record.stok ?? record.stok_tersedia);

      totalStok += stock;

      if (stock <= LOW_STOCK_THRESHOLD) {
        lowStockProducts.push({
          id: id || name,
          name,
          mitraName,
          stock,
        });
      }
    }

    lowStockProducts.sort((a, b) => a.stock - b.stock);
  }

  // 3. Penjualan (jika tabel tersedia)
  const penjualanResult = await supabase
    .from('penjualan')
    .select('*')
    .order('created_at', { ascending: false });

  if (penjualanResult.error) {
    unavailableSources.push('Penjualan');
  } else {
    const rows = (penjualanResult.data ?? []) as Record<string, unknown>[];

    for (const record of rows) {
      const qty = toSafeNumber(record.jumlah ?? record.qty);
      const basePrice = toSafeNumber(record.harga_dasar);
      const marginUnit = toSafeNumber(record.margin_koperasi);
      const sellPrice = toSafeNumber(
        record.harga_jual ?? record.harga_jual_konsumen
      );

      const saleTotal =
        toSafeNumber(record.total_penjualan ?? record.total_harga) ||
        sellPrice * qty;
      const mitraIncome =
        toSafeNumber(record.pendapatan_mitra ?? record.total_pendapatan_mitra) ||
        basePrice * qty;
      const marginTotal =
        toSafeNumber(record.total_margin ?? record.margin_total) ||
        marginUnit * qty;

      totalTerjual += qty;
      totalPendapatanMitra += mitraIncome;
      totalMarginKoperasi += marginTotal;

      const rawDate = record.tanggal ?? record.created_at;
      const dateKey = getDateKey(rawDate);
      if (dateKey && dailyMap.has(dateKey)) {
        const point = dailyMap.get(dateKey)!;
        point.totalAmount += saleTotal;
        point.totalQty += qty;
      }

      if (recentSales.length < 5) {
        const id = toSafeString(record.id, `sale-${recentSales.length + 1}`);
        const productName = toSafeString(
          record.nama_produk ?? record.produk_nama,
          'Produk'
        );
        const dateStr = toSafeString(rawDate, '');
        recentSales.push({
          id,
          date: dateStr,
          productName,
          qty,
          totalSale: saleTotal,
          mitraIncome,
          margin: marginTotal,
        });

        if (dateStr) {
          recentActivities.push({
            id: `sale-${id}`,
            title: `Penjualan ${productName} (${formatNumber(qty)} unit)`,
            detail: formatRupiah(saleTotal),
            timestamp: dateStr,
          });
        }
      }
    }
  }

  recentActivities.sort(
    (a, b) =>
      new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  let dataNotice: string | null = null;
  if (unavailableSources.length === 3) {
    dataNotice =
      'Tabel data operasional (Mitra UMKM, Produk, Penjualan) belum tersedia atau belum dapat dibaca di Supabase. Dashboard menampilkan nilai 0 dan kondisi kosong tanpa data demo.';
  } else if (unavailableSources.length > 0) {
    dataNotice = `Sebagian sumber data (${unavailableSources.join(', ')}) belum tersedia di Supabase sehingga ditampilkan sebagai 0 / kondisi kosong.`;
  } else if (
    totalMitra === 0 &&
    totalProduk === 0 &&
    totalTerjual === 0
  ) {
    dataNotice =
      'Belum ada data tercatat di database Supabase. Semua ringkasan menampilkan nilai 0 dan kondisi kosong.';
  }

  return {
    ...empty,
    totalMitra,
    totalProduk,
    totalStok,
    totalTerjual,
    totalPendapatanMitra,
    totalMarginKoperasi,
    dailySales,
    recentActivities: recentActivities.slice(0, 5),
    recentMitra,
    lowStockProducts: lowStockProducts.slice(0, 5),
    recentSales,
    dataNotice,
  };
}
