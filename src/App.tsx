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

  return (
    <MitraShellPage
      user={user}
      onLogout={handleLogout}
      isLoggingOut={isLoggingOut}
    />
  );
}
