import type {
  AdminMenuKey,
  DevelopmentStage,
  MitraMenuKey,
  NavItem,
} from '../types/app';

export const APP_INFO = {
  name: 'Sistem Mitra UMKM KDMP Tukum',
  organization: 'Koperasi Desa Merah Putih (KDMP) Tukum',
  location: 'Kecamatan Tekung, Kabupaten Lumajang',
  logoPath:
    '/assets/aistudio/Logo_Koperasi_Merah_Putih_Desa_Tukum-removebg-preview_738aa232.png',
} as const;

export const ADMIN_MENU_ITEMS: NavItem<AdminMenuKey>[] = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'mitra', label: 'Data Mitra UMKM' },
  { key: 'produk', label: 'Data Produk' },
  { key: 'pengajuan_produk', label: 'Pengajuan Produk' },
  { key: 'stok', label: 'Persediaan Stok' },
  { key: 'penjualan', label: 'Penjualan' },
  { key: 'pendapatan', label: 'Pendapatan Mitra' },
  { key: 'pembayaran', label: 'Pembayaran Mitra' },
  { key: 'laporan', label: 'Laporan' },
  { key: 'profil_admin', label: 'Profil Admin & Kontak' },
];

export const MITRA_MENU_ITEMS: NavItem<MitraMenuKey>[] = [
  { key: 'profil', label: 'Profil Usaha' },
  { key: 'produk', label: 'Daftar Produk' },
  { key: 'stok', label: 'Stok Tersedia' },
  { key: 'terjual', label: 'Produk Terjual' },
  { key: 'riwayat_stok', label: 'Riwayat Stok Masuk' },
  { key: 'penjualan', label: 'Total Penjualan' },
  { key: 'pendapatan', label: 'Pendapatan Mitra' },
  { key: 'pembayaran', label: 'Riwayat Pembayaran' },
];

export const DEVELOPMENT_STAGES: DevelopmentStage[] = [
  { step: 1, title: 'Buat struktur proyek', status: 'aktif' },
  { step: 2, title: 'Buat halaman login', status: 'menunggu' },
  { step: 3, title: 'Hubungkan autentikasi Supabase', status: 'menunggu' },
  { step: 4, title: 'Buat dashboard admin', status: 'menunggu' },
  { step: 5, title: 'Buat pengelolaan mitra', status: 'menunggu' },
  { step: 6, title: 'Buat pengelolaan produk dan stok', status: 'menunggu' },
  { step: 7, title: 'Buat pencatatan penjualan', status: 'menunggu' },
  { step: 8, title: 'Buat pendapatan dan pembayaran mitra', status: 'menunggu' },
  { step: 9, title: 'Buat dashboard mitra', status: 'menunggu' },
  { step: 10, title: 'Buat laporan', status: 'menunggu' },
];
