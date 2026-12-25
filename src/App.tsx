import { useEffect, useState } from 'react';
import { safeSignOut, verifyUserRole } from './lib/auth';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { LoginPage } from './pages/LoginPage';
import { MitraShellPage } from './pages/MitraShellPage';
import type { AuthenticatedUser } from './types/app';

export default function App() {
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [authError, setAuthError] = useState('');
  const [isCheckingSession, setIsCheckingSession] = useState(
    isSupabaseConfigured
  );
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [pendingWhatsappUrl, setPendingWhatsappUrl] = useState('');

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setIsCheckingSession(false);
      return;
    }

    const client = supabase;
    let isMounted = true;

    const checkInitialSession = async () => {
      try {
        const { data, error } = await client.auth.getSession();

        if (error || !data.session?.user) {
          if (isMounted) {
            setUser(null);
          }
          return;
        }

        const verification = await verifyUserRole(
          data.session.user.id,
          data.session.user.email ?? ''
        );

        if (!isMounted) return;

        if (verification.ok) {
          setUser(verification.user);
        } else {
          setUser(null);
          setAuthError(verification.message);
        }
      } catch {
        if (isMounted) {
          setUser(null);
          setAuthError('Gagal memeriksa sesi login saat ini.');
        }
      } finally {
        if (isMounted) {
          setIsCheckingSession(false);
        }
      }
    };

    void checkInitialSession();

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, session) => {
      if (!isMounted) return;

      if (event === 'SIGNED_OUT' || !session?.user) {
        setUser(null);
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadPendingWhatsapp = async () => {
      setPendingWhatsappUrl('');
      if (!supabase || !user || user.role !== 'mitra_umkm' || user.partnerStatus !== 'pending') return;
      const [{ data: adminPhone }, { data: partner }] = await Promise.all([
        supabase.rpc('get_admin_whatsapp_phone'),
        supabase.from('umkm_partners').select('business_name,owner_name').eq('user_id', user.id).maybeSingle(),
      ]);
      if (cancelled || !adminPhone || !partner) return;
      const digits = String(adminPhone).replace(/\\D/g, '');
      const number = digits.startsWith('0') ? `62${digits.slice(1)}` : digits.startsWith('8') ? `62${digits}` : digits;
      const message = `Halo Admin KDMP Tukum, saya ${partner.owner_name} dari usaha ${partner.business_name}. Saya telah menyelesaikan pendaftaran sebagai Mitra UMKM melalui sistem Mitra UMKM KDMP Tukum. Mohon verifikasi dan persetujuan akun saya. Terima kasih.\\n\\nEmail akun: ${user.email}\\nSalam, ${partner.owner_name}`;
      setPendingWhatsappUrl(`https://wa.me/${number}?text=${encodeURIComponent(message)}`);
    };
    void loadPendingWhatsapp();
    return () => { cancelled = true; };
  }, [user]);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await safeSignOut();
      setUser(null);
      setAuthError('');
    } finally {
      setIsLoggingOut(false);
    }
  };

  if (isCheckingSession) {
    return (
      <main className="auth-loading-page" aria-live="polite">
        <p className="auth-loading-text">Memeriksa sesi login...</p>
      </main>
    );
  }

  if (!user) {
    return (
      <LoginPage
        onLoginSuccess={(authenticatedUser) => {
          setAuthError('');
          setUser(authenticatedUser);
        }}
        externalError={authError}
        onClearExternalError={() => setAuthError('')}
      />
    );
  }

  if (user.role === 'admin_kdmp') {
    return (
      <AdminDashboardPage
        user={user}
        onLogout={handleLogout}
        isLoggingOut={isLoggingOut}
      />
    );
  }

  if (user.partnerStatus !== 'active') {
    const isPending = user.partnerStatus === 'pending';
    const isRejected = user.partnerStatus === 'rejected';
    return (
      <main className="session-page">
        <header className="session-topbar"><div className="session-topbar-inner"><strong>KDMP Tukum · Portal Mitra UMKM</strong><button className="session-logout-btn" onClick={handleLogout} disabled={isLoggingOut}>{isLoggingOut ? 'Keluar...' : 'Keluar'}</button></div></header>
        <section className="session-main"><div className="session-card"><div className="session-icon-box">✓</div><h1 className="session-title">{isPending ? 'Pendaftaran sedang ditinjau' : isRejected ? 'Pendaftaran belum disetujui' : 'Akun belum aktif'}</h1><p className="session-desc">{isPending ? 'Akun Anda berhasil dibuat dan dapat digunakan untuk login. Admin KDMP Tukum sedang memeriksa data pendaftaran. Dashboard mitra akan terbuka setelah pendaftaran disetujui.' : isRejected ? 'Pendaftaran mitra Anda belum disetujui. Silakan hubungi Admin KDMP Tukum untuk informasi lebih lanjut.' : 'Akses akun mitra sedang tidak aktif. Silakan hubungi Admin KDMP Tukum.'}</p><div className="session-detail-list"><div className="session-detail-row"><span className="session-detail-label">Email akun</span><span className="session-detail-value">{user.email}</span></div><div className="session-detail-row"><span className="session-detail-label">Status</span><span className="session-detail-value">{isPending ? 'Menunggu persetujuan' : isRejected ? 'Tidak disetujui' : 'Tidak aktif'}</span></div></div>{pendingWhatsappUrl && <a className="login-submit-btn" href={pendingWhatsappUrl} target="_blank" rel="noreferrer">Hubungi Admin via WhatsApp</a>}<button className="session-logout-btn" onClick={handleLogout} disabled={isLoggingOut}>{isLoggingOut ? 'Keluar...' : 'Keluar dari akun'}</button></div></section>
      </main>
    );
  }

  return (
    <MitraShellPage
      user={user}
      onLogout={handleLogout}
      isLoggingOut={isLoggingOut}
    />
  );
}
