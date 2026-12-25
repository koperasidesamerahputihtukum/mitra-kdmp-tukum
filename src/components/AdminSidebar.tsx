import {
  ArrowDownToLine,
  BarChart3,
  Boxes,
  ClipboardCheck,
  FileText,
  LayoutDashboard,
  UserRound,
  LogOut,
  Package,
  ShoppingCart,
  Store,
  Wallet,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { ADMIN_MENU_ITEMS, APP_INFO } from '../config/navigation';
import type { AdminMenuKey, AuthenticatedUser } from '../types/app';

interface AdminSidebarProps {
  activeMenu: AdminMenuKey;
  onSelectMenu: (menu: AdminMenuKey) => void;
  user: AuthenticatedUser;
  onLogout: () => Promise<void>;
  isLoggingOut: boolean;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

const MENU_ICONS: Record<AdminMenuKey, LucideIcon> = {
  dashboard: LayoutDashboard,
  mitra: Store,
  produk: Package,
  pengajuan_produk: ClipboardCheck,
  stok: Boxes,
  penerimaan: ArrowDownToLine,
  penjualan: ShoppingCart,
  pendapatan: Wallet,
  pembayaran: FileText,
  laporan: BarChart3,
  profil_admin: UserRound,
};

export function AdminSidebar({
  activeMenu,
  onSelectMenu,
  user,
  onLogout,
  isLoggingOut,
  isMobileOpen,
  onCloseMobile,
}: AdminSidebarProps) {
  const handleSelect = (menu: AdminMenuKey) => {
    onSelectMenu(menu);
    onCloseMobile();
  };

  return (
    <>
      {isMobileOpen && (
        <div
          className="admin-sidebar-overlay"
          aria-hidden="true"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={
          isMobileOpen ? 'admin-sidebar admin-sidebar--open' : 'admin-sidebar'
        }
        aria-label="Navigasi Admin KDMP"
      >
        <div className="admin-sidebar-header">
          <div className="admin-sidebar-brand">
            <img
              src={APP_INFO.logoPath}
              alt={`Logo ${APP_INFO.organization}`}
              className="admin-sidebar-logo"
              referrerPolicy="no-referrer"
            />
            <div className="admin-sidebar-brand-text">
              <p className="admin-sidebar-title">KDMP Tukum</p>
              <p className="admin-sidebar-subtitle">Panel Admin UMKM</p>
            </div>
          </div>

          <button
            type="button"
            className="admin-sidebar-close"
            onClick={onCloseMobile}
            aria-label="Tutup menu navigasi"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <nav className="admin-nav">
          {ADMIN_MENU_ITEMS.map((item) => {
            const Icon = MENU_ICONS[item.key];
            const isActive = activeMenu === item.key;

            return (
              <button
                key={item.key}
                type="button"
                className={
                  isActive
                    ? 'admin-nav-btn admin-nav-btn--active'
                    : 'admin-nav-btn'
                }
                aria-current={isActive ? 'page' : undefined}
                onClick={() => handleSelect(item.key)}
              >
                <Icon size={18} className="admin-nav-icon" aria-hidden="true" />
                <span className="admin-nav-label">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="admin-sidebar-footer">
          <div className="admin-user-info">
            <p className="admin-user-role">Admin KDMP</p>
            <p className="admin-user-email" title={user.email}>
              {user.email}
            </p>
          </div>

          <button
            type="button"
            className="admin-logout-btn"
            onClick={onLogout}
            disabled={isLoggingOut}
          >
            <LogOut size={16} aria-hidden="true" />
            <span>{isLoggingOut ? 'Keluar...' : 'Keluar'}</span>
          </button>
        </div>
      </aside>
    </>
  );
}
