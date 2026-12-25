import { useState, type FormEvent } from 'react';
import { AlertCircle, Eye, EyeOff } from 'lucide-react';
import { APP_INFO } from '../config/navigation';
import {
  mapAuthErrorMessage,
  safeSignOut,
  verifyUserRole,
} from '../lib/auth';
import {
  isSupabaseConfigured,
  supabase,
  supabaseConfigError,
} from '../lib/supabase';
import type { AuthenticatedUser, UserRole } from '../types/app';

interface LoginPageProps {
  onLoginSuccess: (user: AuthenticatedUser) => void;
  externalError?: string;
  onClearExternalError?: () => void;
}

const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  admin_kdmp:
    'Akses khusus pengelola KDMP untuk mengelola mitra, produk, stok, penjualan, dan pembayaran.',
  mitra_umkm:
    'Akses lihat saja bagi mitra UMKM untuk memantau produk, stok, penjualan, dan pendapatan miliknya.',
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginPage({
  onLoginSuccess,
  externalError = '',
  onClearExternalError,
}: LoginPageProps) {
  const [role, setRole] = useState<UserRole>('admin_kdmp');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const displayedError = formError || externalError;

  const clearErrors = () => {
    setFormError('');
    onClearExternalError?.();
  };

  const handleRoleChange = (nextRole: UserRole) => {
    setRole(nextRole);
    clearErrors();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const trimmedEmail = email.trim();
    let hasError = false;

    setEmailError('');
    setPasswordError('');
    clearErrors();

    if (!trimmedEmail) {
      setEmailError('Email wajib diisi.');
      hasError = true;
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setEmailError('Format email tidak valid. Contoh: nama@kdmptukum.id');
      hasError = true;
    }

    if (!password) {
      setPasswordError('Password wajib diisi.');
      hasError = true;
    } else if (password.length < 6) {
      setPasswordError('Password minimal terdiri dari 6 karakter.');
      hasError = true;
    }

    if (hasError) {
      setFormError('Periksa kembali email dan password yang Anda masukkan.');
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      setFormError(
        supabaseConfigError ??
          'Konfigurasi Supabase belum tersedia. Periksa environment variable Anda.'
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (error || !data.user) {
        setFormError(
          mapAuthErrorMessage(error?.message ?? 'Login gagal diproses.')
        );
        return;
      }

      const verification = await verifyUserRole(
        data.user.id,
        data.user.email ?? trimmedEmail,
        role
      );

      if (!verification.ok) {
        await safeSignOut();
        setPassword('');
        setFormError(verification.message);
        return;
      }

      setPassword('');
      setShowPassword(false);
      onLoginSuccess(verification.user);
    } catch {
      await safeSignOut();
      setFormError(
        'Terjadi kendala saat menghubungi layanan autentikasi. Silakan coba lagi.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="login-page">
      <aside className="login-brand-panel">
        <div className="login-brand-top">
          <div className="login-logo-frame">
            <img
              src={APP_INFO.logoPath}
              alt={`Logo ${APP_INFO.organization}`}
              referrerPolicy="no-referrer"
            />
          </div>
          <div>
            <p className="login-brand-name">{APP_INFO.organization}</p>
            <p className="login-brand-location">{APP_INFO.location}</p>
          </div>
        </div>

        <div className="login-brand-body">
          <h1 className="login-brand-heading">
            Sistem Mitra UMKM KDMP Tukum
          </h1>
          <p className="login-brand-desc">
            Portal terpadu untuk pengelolaan produk titipan, persediaan stok,
            pencatatan penjualan, serta transparansi pendapatan dan pembayaran
            mitra UMKM.
          </p>

          <div className="login-role-summary">
            <div className="login-role-summary-item">
              <h2>Admin KDMP</h2>
              <p>
                Mengelola mitra, produk, stok masuk, penjualan, margin, dan
                pembayaran mitra.
              </p>
            </div>
            <div className="login-role-summary-item">
              <h2>Mitra UMKM</h2>
              <p>
                Memantau daftar produk, stok tersedia, penjualan, dan riwayat
                pembayaran pribadi.
              </p>
            </div>
          </div>
        </div>

        <p className="login-brand-footer">
          {APP_INFO.organization} · {APP_INFO.location}
        </p>
      </aside>

      <main className="login-form-panel">
        <section className="login-card" aria-labelledby="login-heading">
          <div className="login-mobile-brand">
            <img
              src={APP_INFO.logoPath}
              alt={`Logo ${APP_INFO.organization}`}
              className="login-mobile-logo"
              referrerPolicy="no-referrer"
            />
            <div>
              <p className="login-card-kicker">{APP_INFO.organization}</p>
              <p className="login-mobile-org">{APP_INFO.location}</p>
            </div>
          </div>

          <header className="login-card-header">
            <p className="login-card-kicker">Masuk ke Akun</p>
            <h2 id="login-heading" className="login-card-title">
              {APP_INFO.name}
            </h2>
            <p className="login-card-subtitle">
              Pilih identitas akun Anda lalu masukkan email dan password yang
              terdaftar.
            </p>
          </header>

          <span id="role-group-label" className="role-selector-label">
            Identitas Pengguna
          </span>
          <div
            className="role-selector"
            role="group"
            aria-labelledby="role-group-label"
          >
            <button
              type="button"
              className={
                role === 'admin_kdmp'
                  ? 'role-option role-option--active'
                  : 'role-option'
              }
              aria-pressed={role === 'admin_kdmp'}
              onClick={() => handleRoleChange('admin_kdmp')}
              disabled={isSubmitting}
            >
              Admin KDMP
            </button>
            <button
              type="button"
              className={
                role === 'mitra_umkm'
                  ? 'role-option role-option--active'
                  : 'role-option'
              }
              aria-pressed={role === 'mitra_umkm'}
              onClick={() => handleRoleChange('mitra_umkm')}
              disabled={isSubmitting}
            >
              Mitra UMKM
            </button>
          </div>
          <p className="role-helper">{ROLE_DESCRIPTIONS[role]}</p>

          {displayedError && (
            <div className="login-alert" role="alert">
              <AlertCircle
                size={18}
                className="login-alert-icon"
                aria-hidden="true"
              />
              <span>{displayedError}</span>
            </div>
          )}

          {!isSupabaseConfigured && !displayedError && (
            <div className="login-alert" role="status">
              <AlertCircle
                size={18}
                className="login-alert-icon"
                aria-hidden="true"
              />
              <span>{supabaseConfigError}</span>
            </div>
          )}

          <form className="login-form" onSubmit={handleSubmit} noValidate>
            <div className="form-field">
              <label htmlFor="login-email" className="form-label">
                Email
              </label>
              <input
                id="login-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder={
                  role === 'admin_kdmp'
                    ? 'admin@kdmptukum.id'
                    : 'mitra@kdmptukum.id'
                }
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (emailError) setEmailError('');
                  if (displayedError) clearErrors();
                }}
                disabled={isSubmitting}
                aria-invalid={Boolean(emailError)}
                aria-describedby={emailError ? 'login-email-error' : undefined}
                className={
                  emailError ? 'form-input form-input--error' : 'form-input'
                }
              />
              {emailError && (
                <p id="login-email-error" className="field-error">
                  {emailError}
                </p>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="login-password" className="form-label">
                Password
              </label>
              <div className="password-wrapper">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Masukkan password Anda"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    if (passwordError) setPasswordError('');
                    if (displayedError) clearErrors();
                  }}
                  disabled={isSubmitting}
                  aria-invalid={Boolean(passwordError)}
                  aria-describedby={
                    passwordError ? 'login-password-error' : undefined
                  }
                  className={
                    passwordError
                      ? 'form-input form-input--error'
                      : 'form-input'
                  }
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  disabled={isSubmitting}
                  aria-label={
                    showPassword ? 'Sembunyikan password' : 'Tampilkan password'
                  }
                  aria-pressed={showPassword}
                >
                  {showPassword ? (
                    <EyeOff size={18} aria-hidden="true" />
                  ) : (
                    <Eye size={18} aria-hidden="true" />
                  )}
                </button>
              </div>
              {passwordError && (
                <p id="login-password-error" className="field-error">
                  {passwordError}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="login-submit-btn"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Memverifikasi...' : 'Masuk'}
            </button>
          </form>

          <hr className="login-divider" />

          <p className="login-note">
            <strong>Tidak tersedia pendaftaran mandiri.</strong> Akun Admin KDMP
            dibuat secara khusus dan akun Mitra UMKM didaftarkan oleh pengelola
            koperasi.
          </p>
        </section>
      </main>
    </div>
  );
}
