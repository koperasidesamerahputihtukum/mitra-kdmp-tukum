export type UserRole = 'admin_kdmp' | 'mitra_umkm';

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: UserRole;
  partnerStatus?: string;
}

export type AdminMenuKey =
  | 'dashboard'
  | 'mitra'
  | 'produk'
  | 'pengajuan_produk'
  | 'stok'
  | 'penerimaan'
  | 'penjualan'
  | 'pendapatan'
  | 'pembayaran'
  | 'laporan'
  | 'profil_admin';

export type MitraMenuKey =
  | 'profil'
  | 'produk'
  | 'stok'
  | 'terjual'
  | 'riwayat_stok'
  | 'penjualan'
  | 'pendapatan'
  | 'pembayaran';

export interface NavItem<K extends string = string> {
  key: K;
  label: string;
}

export interface DevelopmentStage {
  step: number;
  title: string;
  status: 'aktif' | 'menunggu';
}
