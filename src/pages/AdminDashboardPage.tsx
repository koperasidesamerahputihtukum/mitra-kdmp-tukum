import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Boxes,
  Clock,
  Info,
  Menu,
  Package,
  RefreshCw,
  ShoppingCart,
  Store,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { AdminSidebar } from '../components/AdminSidebar';
import { SalesChart } from '../components/SalesChart';
import { ADMIN_MENU_ITEMS } from '../config/navigation';
import { AdminPartnersPage } from './AdminPartnersPage';
import { AdminProductsPage } from './AdminProductsPage';
import { AdminStockPage } from './AdminStockPage';
import { AdminSalesPage } from './AdminSalesPage';
import { AdminIncomePage } from './AdminIncomePage';
import { AdminPaymentsPage } from './AdminPaymentsPage';
import { AdminReportsPage } from './AdminReportsPage';
import { ProductApplicationsPage } from './ProductApplicationsPage';
import {
  createEmptyDashboardSummary,
  fetchAdminDashboardSummary,
  formatNumber,
  formatRupiah,
  formatShortDate,
  type AdminDashboardSummary,
} from '../lib/adminDashboard';
import type { AdminMenuKey, AuthenticatedUser } from '../types/app';

interface AdminDashboardPageProps {
  user: AuthenticatedUser;
  onLogout: () => Promise<void>;
  isLoggingOut: boolean;
}

const MODULE_DESCRIPTIONS: Record<
  Exclude<AdminMenuKey, 'dashboard' | 'mitra'>,
  { stage: string; description: string }
> = {
  pengajuan_produk: {
    stage: 'Tahap 6',
    description: 'Modul untuk menerima, meninjau, menyurvei, dan memutuskan pengajuan produk dari mitra UMKM.',
  },
  produk: {
    stage: 'Tahap 6',
    description:
      'Modul untuk mencatat produk titipan beserta harga dasar UMKM, margin koperasi, dan harga jual konsumen.',
  },
  stok: {
    stage: 'Tahap 6',
    description:
      'Modul untuk memantau persediaan stok setiap produk UMKM yang tersedia di KDMP Tukum.',
  },
  penerimaan: {
    stage: 'Tahap 6',
    description:
      'Modul untuk mencatat barang yang diterima dan dititipkan oleh Mitra UMKM ke koperasi.',
  },
  penjualan: {
    stage: 'Tahap 7',
    description:
      'Modul untuk mencatat transaksi penjualan dengan rincian harga terkunci pada setiap transaksi.',
  },
  pendapatan: {
    stage: 'Tahap 8',
    description:
      'Modul untuk memantau saldo hak pendapatan mitra beserta ketentuan minimal 3 hari kerja.',
  },
  pembayaran: {
    stage: 'Tahap 8',
    description:
      'Modul untuk mencatat pembayaran tunai, transfer bank, atau kesepakatan lainnya kepada mitra.',
  },
  laporan: {
    stage: 'Tahap 10',
    description:
      'Modul untuk melihat dan merekap laporan stok, penjualan, margin koperasi, dan pembayaran mitra.',
  },
};

export function AdminDashboardPage({
  user,
  onLogout,
  isLoggingOut,
}: AdminDashboardPageProps) {
  const [activeMenu, setActiveMenu] = useState<AdminMenuKey>('dashboard');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [summary, setSummary] = useState<AdminDashboardSummary>(() =>
    createEmptyDashboardSummary()
  );
  const [isLoading, setIsLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    setIsLoading(true);
    try {
      const result = await fetchAdminDashboardSummary();
      setSummary(result);
    } catch {
      setSummary(
        createEmptyDashboardSummary(
          'Tidak dapat memuat data dashboard dari Supabase saat ini. Ringkasan ditampilkan sebagai 0 / kondisi kosong.'
        )
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user.role !== 'admin_kdmp') return;
    void loadDashboard();
  }, [loadDashboard, user.role]);

  if (user.role !== 'admin_kdmp') {
    return (
      <main className="session-main">
        <section className="session-card" role="alert">
          <h1 className="session-title">Akses Ditolak</h1>
          <p className="session-desc">
            Halaman ini hanya dapat diakses oleh akun Admin KDMP.
          </p>
          <button
            type="button"
            className="session-logout-btn"
            onClick={onLogout}
            disabled={isLoggingOut}
          >
            {isLoggingOut ? 'Keluar...' : 'Keluar'}
          </button>
        </section>
      </main>
    );
  }

  const activeMenuLabel =
    ADMIN_MENU_ITEMS.find((item) => item.key === activeMenu)?.label ??
    'Dashboard';

  const kpiCards = [
    {
      label: 'Total Mitra UMKM',
      value: formatNumber(summary.totalMitra),
      note: 'Mitra terdaftar di koperasi',
      icon: Store,
    },
    {
      label: 'Total Produk',
      value: formatNumber(summary.totalProduk),
      note: 'Produk titipan tercatat',
      icon: Package,
    },
    {
      label: 'Total Stok Tersedia',
      value: `${formatNumber(summary.totalStok)} unit`,
      note: 'Persediaan di KDMP Tukum',
      icon: Boxes,
    },
    {
      label: 'Total Produk Terjual',
      value: `${formatNumber(summary.totalTerjual)} unit`,
      note: 'Akumulasi barang terjual',
      icon: ShoppingCart,
    },
    {
      label: 'Total Pendapatan Mitra',
      value: formatRupiah(summary.totalPendapatanMitra),
      note: 'Hak pendapatan dari penjualan',
      icon: Wallet,
    },
    {
      label: 'Total Margin Koperasi',
      value: formatRupiah(summary.totalMarginKoperasi),
      note: 'Akumulasi margin KDMP',
      icon: TrendingUp,
    },
  ];

  return (
    <div className="admin-layout">
      <AdminSidebar
        activeMenu={activeMenu}
        onSelectMenu={setActiveMenu}
        user={user}
        onLogout={onLogout}
        isLoggingOut={isLoggingOut}
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
      />

      <div className="admin-main-wrapper">
        <header className="admin-topbar">
          <div className="admin-topbar-left">
            <button
              type="button"
              className="admin-menu-toggle"
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
            >
              <Menu size={20} aria-hidden="true" />
            </button>
            <div>
              <h1 className="admin-topbar-title">{activeMenuLabel}</h1>
              <p className="admin-topbar-meta">
                Admin KDMP · Koperasi Desa Merah Putih Tukum
              </p>
            </div>
          </div>

          {activeMenu === 'dashboard' && (
            <div className="admin-topbar-actions">
              <button
                type="button"
                className="admin-refresh-btn"
                onClick={() => void loadDashboard()}
                disabled={isLoading}
              >
                <RefreshCw size={15} aria-hidden="true" />
                <span className="admin-refresh-label">
                  {isLoading ? 'Memuat...' : 'Muat Ulang'}
                </span>
              </button>
            </div>
          )}
        </header>

        <main className="admin-content">
          {activeMenu === 'dashboard' ? (
            <>
              {summary.dataNotice && (
                <div className="dashboard-notice" role="status">
                  <Info
                    size={17}
                    className="dashboard-notice-icon"
                    aria-hidden="true"
                  />
                  <span>{summary.dataNotice}</span>
                </div>
              )}

              <section aria-label="Ringkasan utama" className="kpi-grid">
                {kpiCards.map((card) => {
                  const Icon = card.icon;
                  return (
                    <article key={card.label} className="kpi-card">
                      <div className="kpi-card-top">
                        <span className="kpi-card-label">{card.label}</span>
                        <span className="kpi-card-icon" aria-hidden="true">
                          <Icon size={18} />
                        </span>
                      </div>
                      <p className="kpi-card-value">{card.value}</p>
                      <p className="kpi-card-note">{card.note}</p>
                    </article>
                  );
                })}
              </section>

              <section className="dashboard-grid-main">
                <article className="dashboard-panel">
                  <header className="dashboard-panel-header">
                    <div>
                      <h2 className="dashboard-panel-title">
                        Grafik Penjualan
                      </h2>
                      <p className="dashboard-panel-subtitle">
                        Nilai penjualan konsumen 7 hari terakhir
                      </p>
                    </div>
                    <span className="dashboard-panel-meta tabular-nums">
                      7 hari
                    </span>
                  </header>
                  <div className="dashboard-panel-body">
                    <SalesChart data={summary.dailySales} />
                  </div>
                </article>

                <article className="dashboard-panel">
                  <header className="dashboard-panel-header">
                    <div>
                      <h2 className="dashboard-panel-title">
                        Aktivitas Terbaru
                      </h2>
                      <p className="dashboard-panel-subtitle">
                        Pencatatan mitra dan transaksi terkini
                      </p>
                    </div>
                  </header>
                  <div className="dashboard-panel-body dashboard-panel-body--flush">
                    {summary.recentActivities.length === 0 ? (
                      <div className="empty-state">
                        <Clock
                          size={24}
                          className="empty-state-icon"
                          aria-hidden="true"
                        />
                        <p className="empty-state-title">Belum ada aktivitas</p>
                        <p className="empty-state-desc">
                          Aktivitas pendaftaran mitra dan transaksi penjualan
                          akan muncul di sini secara otomatis.
                        </p>
                      </div>
                    ) : (
                      <ul className="clean-list">
                        {summary.recentActivities.map((item) => (
                          <li key={item.id} className="clean-list-item">
                            <div className="clean-list-main">
                              <p className="clean-list-title">{item.title}</p>
                              <p className="clean-list-meta">{item.detail}</p>
                            </div>
                            <span className="clean-list-meta tabular-nums">
                              {formatShortDate(item.timestamp)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </article>
              </section>

              <section className="dashboard-grid-secondary">
                <article className="dashboard-panel">
                  <header className="dashboard-panel-header">
                    <div>
                      <h2 className="dashboard-panel-title">
                        Daftar Mitra Terbaru
                      </h2>
                      <p className="dashboard-panel-subtitle">
                        Mitra UMKM yang paling baru bergabung
                      </p>
                    </div>
                  </header>
                  <div className="dashboard-panel-body dashboard-panel-body--flush">
                    {summary.recentMitra.length === 0 ? (
                      <div className="empty-state">
                        <Store
                          size={24}
                          className="empty-state-icon"
                          aria-hidden="true"
                        />
                        <p className="empty-state-title">
                          Belum ada mitra terdaftar
                        </p>
                        <p className="empty-state-desc">
                          Data mitra terbaru akan ditampilkan setelah Anda
                          menambahkan mitra pada Tahap 5.
                        </p>
                      </div>
                    ) : (
                      <div className="table-scroll">
                        <table className="dashboard-table">
                          <thead>
                            <tr>
                              <th>Nama Usaha</th>
                              <th>Pemilik</th>
                              <th className="text-right">Terdaftar</th>
                            </tr>
                          </thead>
                          <tbody>
                            {summary.recentMitra.map((mitra) => (
                              <tr key={mitra.id}>
                                <td className="table-cell-primary">
                                  {mitra.name}
                                </td>
                                <td>{mitra.owner}</td>
                                <td className="text-right tabular-nums">
                                  {formatShortDate(mitra.createdAt)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </article>

                <article className="dashboard-panel">
                  <header className="dashboard-panel-header">
                    <div>
                      <h2 className="dashboard-panel-title">
                        Informasi Stok Menipis
                      </h2>
                      <p className="dashboard-panel-subtitle">
                        Produk dengan sisa stok 5 unit atau kurang
                      </p>
                    </div>
                  </header>
                  <div className="dashboard-panel-body dashboard-panel-body--flush">
                    {summary.lowStockProducts.length === 0 ? (
                      <div className="empty-state">
                        <AlertTriangle
                          size={24}
                          className="empty-state-icon"
                          aria-hidden="true"
                        />
                        <p className="empty-state-title">
                          Tidak ada stok menipis
                        </p>
                        <p className="empty-state-desc">
                          Belum ada produk yang tercatat atau seluruh stok
                          produk berada di atas batas minimum.
                        </p>
                      </div>
                    ) : (
                      <ul className="clean-list">
                        {summary.lowStockProducts.map((item) => (
                          <li key={item.id} className="clean-list-item">
                            <div className="clean-list-main">
                              <p className="clean-list-title">{item.name}</p>
                              <p className="clean-list-meta">
                                {item.mitraName}
                              </p>
                            </div>
                            <span
                              className={
                                item.stock <= 0
                                  ? 'clean-list-value clean-list-value--danger'
                                  : 'clean-list-value clean-list-value--warning'
                              }
                            >
                              {formatNumber(item.stock)} unit
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </article>
              </section>

              <section className="dashboard-panel">
                <header className="dashboard-panel-header">
                  <div>
                    <h2 className="dashboard-panel-title">
                      Ringkasan Transaksi Penjualan
                    </h2>
                    <p className="dashboard-panel-subtitle">
                      Transaksi terbaru beserta pembagian hak mitra dan margin
                      koperasi
                    </p>
                  </div>
                </header>
                <div className="dashboard-panel-body dashboard-panel-body--flush">
                  {summary.recentSales.length === 0 ? (
                    <div className="empty-state">
                      <ShoppingCart
                        size={24}
                        className="empty-state-icon"
                        aria-hidden="true"
                      />
                      <p className="empty-state-title">
                        Belum ada transaksi penjualan
                      </p>
                      <p className="empty-state-desc">
                        Ringkasan transaksi penjualan akan tampil di sini
                        setelah pencatatan penjualan diaktifkan pada Tahap 7.
                      </p>
                    </div>
                  ) : (
                    <div className="table-scroll">
                      <table className="dashboard-table">
                        <thead>
                          <tr>
                            <th>Tanggal</th>
                            <th>Produk</th>
                            <th className="text-right">Jumlah</th>
                            <th className="text-right">Total Jual</th>
                            <th className="text-right">Hak Mitra</th>
                            <th className="text-right">Margin KDMP</th>
                          </tr>
                        </thead>
                        <tbody>
                          {summary.recentSales.map((sale) => (
                            <tr key={sale.id}>
                              <td className="tabular-nums">
                                {formatShortDate(sale.date)}
                              </td>
                              <td className="table-cell-primary">
                                {sale.productName}
                              </td>
                              <td className="text-right tabular-nums">
                                {formatNumber(sale.qty)}
                              </td>
                              <td className="text-right tabular-nums">
                                {formatRupiah(sale.totalSale)}
                              </td>
                              <td className="text-right tabular-nums">
                                {formatRupiah(sale.mitraIncome)}
                              </td>
                              <td className="text-right tabular-nums">
                                {formatRupiah(sale.margin)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>
            </>
          ) : activeMenu === 'mitra' ? (
            <AdminPartnersPage user={user} />
          ) : activeMenu === 'pengajuan_produk' ? (
            <ProductApplicationsPage adminMode />
          ) : activeMenu === 'produk' ? (
            <AdminProductsPage userRole={user.role} />
          ) : activeMenu === 'stok' || activeMenu === 'penerimaan' ? (
            <AdminStockPage initialTab={activeMenu === 'penerimaan' ? 'receive' : 'available'} />
          ) : activeMenu === 'penjualan' ? (
            <AdminSalesPage />
          ) : activeMenu === 'pendapatan' ? (
            <AdminIncomePage />
          ) : activeMenu === 'pembayaran' ? (
            <AdminPaymentsPage />
          ) : activeMenu === 'laporan' ? (
            <AdminReportsPage />
          ) : (
            <section className="module-placeholder-card">
              <p className="module-placeholder-kicker">
                {MODULE_DESCRIPTIONS[activeMenu].stage} · Belum Diaktifkan
              </p>
              <h2 className="module-placeholder-title">{activeMenuLabel}</h2>
              <p className="module-placeholder-desc">
                {MODULE_DESCRIPTIONS[activeMenu].description} Saat ini fokus
                pengerjaan berada pada Dashboard utama (Tahap 4) dan Data Mitra
                UMKM (Tahap 5).
              </p>
              <button
                type="button"
                className="module-placeholder-btn"
                onClick={() => setActiveMenu('dashboard')}
              >
                <ArrowLeft size={16} aria-hidden="true" />
                <span>Kembali ke Dashboard</span>
              </button>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
