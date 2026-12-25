import { LogOut } from 'lucide-react';
import { APP_INFO, MITRA_MENU_ITEMS } from '../config/navigation';
import { ROLE_LABELS } from '../lib/auth';
import type { AuthenticatedUser } from '../types/app';

interface MitraShellPageProps {
  user: AuthenticatedUser;
  onLogout: () => Promise<void>;
  isLoggingOut: boolean;
}

export function MitraShellPage({
  user,
  onLogout,
  isLoggingOut,
}: MitraShellPageProps) {
  return (
    <div className="session-page">
      <header className="session-topbar">
        <div className="session-topbar-inner">
          <div className="setup-brand">
            <img
              src={APP_INFO.logoPath}
              alt={`Logo ${APP_INFO.organization}`}
              className="setup-brand-logo"
              referrerPolicy="no-referrer"
            />
            <span>{APP_INFO.name}</span>
          </div>
          <span className="setup-stage-label">Dashboard Mitra UMKM</span>
        </div>
      </header>

      <main className="session-main">
        <section className="session-card" aria-labelledby="mitra-shell-title">
          <p className="login-card-kicker">Autentikasi Supabase Berhasil</p>
          <h1 id="mitra-shell-title" className="session-title">
            Area Mitra UMKM
          </h1>
          <p className="session-desc">
            Anda berhasil masuk dan role Anda telah terverifikasi. Halaman
            dashboard mitra lengkap (hanya lihat) akan dibangun pada Tahap 9.
          </p>

          <div className="session-detail-list">
            <div className="session-detail-row">
              <span className="session-detail-label">Role Akun</span>
              <span className="session-detail-value">
                {ROLE_LABELS[user.role]} ({user.role})
              </span>
            </div>
            <div className="session-detail-row">
              <span className="session-detail-label">Email</span>
              <span className="session-detail-value">{user.email}</span>
            </div>
          </div>

          <div className="shell-menu-preview">
            <h2 className="shell-menu-title">Informasi Mitra (Hanya Lihat)</h2>
            <ul className="shell-menu-list">
              {MITRA_MENU_ITEMS.map((item) => (
                <li key={item.key}>{item.label}</li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            className="session-logout-btn"
            onClick={onLogout}
            disabled={isLoggingOut}
          >
            <LogOut size={16} aria-hidden="true" />
            <span>{isLoggingOut ? 'Keluar...' : 'Keluar'}</span>
          </button>
        </section>
      </main>
    </div>
  );
}
