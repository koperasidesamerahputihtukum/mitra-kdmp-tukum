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
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [businessType, setBusinessType] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [registeredUser, setRegisteredUser] = useState<AuthenticatedUser | null>(null);
  const [registrationWhatsappUrl, setRegistrationWhatsappUrl] = useState('');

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

    if (mode === 'register') {
      if (!businessName.trim() || !ownerName.trim()) {
        setFormError('Nama usaha dan nama pemilik wajib diisi.');
        return;
      }
      if (password.length < 8) {
        setPasswordError('Password minimal 8 karakter untuk akun baru.');
        setFormError('Gunakan password minimal 8 karakter.');
        return;
      }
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
      if (mode === 'register') {
        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail.toLowerCase(),
          password,
        });
        if (error || !data.user) {
          const authMessage = error?.message ?? 'Akun tidak berhasil dibuat.';
          console.error('Supabase signUp gagal:', authMessage);
          setFormError(`Pendaftaran gagal: ${authMessage}`);
          return;
        }
        if (!data.session) {
          setFormError('Pendaftaran akun belum selesai. Pastikan konfirmasi email dinonaktifkan pada Supabase Authentication.');
          return;
        }
        const { error: registrationError } = await supabase.rpc('register_umkm_partner', {
          p_business_name: businessName.trim(),
          p_owner_name: ownerName.trim(),
          p_email: trimmedEmail.toLowerCase(),
          p_phone: phone.trim() || null,
          p_address: address.trim() || null,
          p_business_type: businessType.trim() || null,
        });
        if (registrationError) {
          await safeSignOut();
          setFormError(registrationError.message.includes('sudah terdaftar')
            ? 'Akun ini sudah terdaftar. Silakan masuk melalui menu Mitra UMKM.'
            : 'Akun berhasil dibuat, tetapi data pendaftaran belum tersimpan. Hubungi Admin KDMP untuk bantuan.');
          return;
        }
        const verification = await verifyUserRole(data.user.id, data.user.email ?? trimmedEmail, 'mitra_umkm');
        if (!verification.ok) {
          await safeSignOut();
          setFormError(verification.message);
          return;
        }
        const { data: adminContact } = await supabase
          .from('admin_contact_profile')
          .select('phone,admin_name,organization_name')
          .eq('id', 1)
          .maybeSingle();
        if (adminContact?.phone) {
          const digits = String(adminContact.phone).replace(/\D/g, '');
          const number = digits.startsWith('0') ? `62${digits.slice(1)}` : digits.startsWith('8') ? `62${digits}` : digits;
          const message = `Halo ${adminContact.admin_name || 'Admin KDMP Tukum'}, saya ${ownerName.trim()} dari usaha ${businessName.trim()}. Saya telah menyelesaikan pendaftaran sebagai Mitra UMKM melalui sistem ${adminContact.organization_name || 'KDMP Tukum'}. Mohon verifikasi dan persetujuan akun saya. Terima kasih.\n\nEmail akun: ${trimmedEmail.toLowerCase()}\nSalam, ${ownerName.trim()}`;
          setRegistrationWhatsappUrl(`https://wa.me/${number}?text=${encodeURIComponent(message)}`);
        } else {
          setRegistrationWhatsappUrl('');
        }
        setPassword('');
        setShowPassword(false);
        setRegisteredUser(verification.user);
        return;
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (error || !data.user) {
        setFormError(mapAuthErrorMessage(error?.message ?? 'Login gagal diproses.'));
        return;
      }

      const verification = await verifyUserRole(data.user.id, data.user.email ?? trimmedEmail, role);
      if (!verification.ok) {
        await safeSignOut();
        setPassword('');
        setFormError(verification.message);
        return;
      }

      setPassword('');
      setShowPassword(false);
      onLoginSuccess(verification.user);
    } catch (caughtError) {
      await safeSignOut();
      const detail = caughtError instanceof Error ? caughtError.message : String(caughtError);
      console.error('Kesalahan proses autentikasi:', caughtError);
      setFormError(
        mode === 'register'
          ? `Pendaftaran gagal: ${detail || 'Terjadi kesalahan yang tidak diketahui.'}`
          : 'Terjadi kendala saat menghubungi layanan autentikasi. Silakan coba lagi.'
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
            <p className="login-card-kicker">{mode === 'register' ? 'Pendaftaran Mitra' : 'Masuk ke Akun'}</p>
            <h2 id="login-heading" className="login-card-title">
              {mode === 'register' ? 'Daftar Mitra UMKM' : APP_INFO.name}
            </h2>
            <p className="login-card-subtitle">
              {mode === 'register' ? 'Isi data usaha dan buat akun untuk bergabung sebagai mitra.' : 'Pilih identitas akun Anda lalu masukkan email dan password yang terdaftar.'}
            </p>
          </header>
          {registeredUser ? (
            <div className="login-success-panel" role="status">
              <h3>Pendaftaran Berhasil!</h3>
              <p>Terima kasih, <strong>{ownerName}</strong>. Data usaha <strong>{businessName}</strong> sudah tercatat. Silakan kirim pemberitahuan kepada Admin KDMP melalui WhatsApp agar pendaftaran Anda segera diperiksa.</p>
              {registrationWhatsappUrl ? (
                <a className="login-submit-btn" href={registrationWhatsappUrl} target="_blank" rel="noreferrer">Hubungi Admin via WhatsApp</a>
              ) : (
                <p className="login-note">Nomor WhatsApp admin belum diatur. Pendaftaran Anda tetap tersimpan; silakan hubungi Admin KDMP secara langsung.</p>
              )}
              <button type="button" className="login-text-button" onClick={() => onLoginSuccess(registeredUser)}>Lanjut ke Dashboard Mitra</button>
            </div>
          ) : null}

          {!registeredUser && <>
          {mode === 'login' && <><span id="role-group-label" className="role-selector-label">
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
          <p className="role-helper">{ROLE_DESCRIPTIONS[role]}</p></>}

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
            {mode === 'register' && <>
              <div className="form-field"><label htmlFor="business-name" className="form-label">Nama Usaha *</label><input id="business-name" className="form-input" value={businessName} onChange={e => setBusinessName(e.target.value)} placeholder="Nama usaha / UMKM" disabled={isSubmitting} required /></div>
              <div className="form-field"><label htmlFor="owner-name" className="form-label">Nama Pemilik *</label><input id="owner-name" className="form-input" value={ownerName} onChange={e => setOwnerName(e.target.value)} placeholder="Nama lengkap pemilik" disabled={isSubmitting} required /></div>
              <div className="form-field"><label htmlFor="phone" className="form-label">Nomor WhatsApp</label><input id="phone" className="form-input" value={phone} onChange={e => setPhone(e.target.value)} placeholder="08xxxxxxxxxx" disabled={isSubmitting} /></div>
              <div className="form-field"><label htmlFor="business-type" className="form-label">Jenis Usaha</label><input id="business-type" className="form-input" value={businessType} onChange={e => setBusinessType(e.target.value)} placeholder="Contoh: Makanan, Kerajinan" disabled={isSubmitting} /></div>
              <div className="form-field"><label htmlFor="address" className="form-label">Alamat Usaha</label><input id="address" className="form-input" value={address} onChange={e => setAddress(e.target.value)} placeholder="Alamat usaha" disabled={isSubmitting} /></div>
            </>}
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
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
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
              {isSubmitting ? (mode === 'register' ? 'Mendaftarkan...' : 'Memverifikasi...') : (mode === 'register' ? 'Daftar Mitra' : 'Masuk')}
            </button>
          </form>

          <hr className="login-divider" />

          <p className="login-note">
            {mode === 'register' ? 'Setelah mendaftar, akun dapat langsung digunakan untuk login. Dashboard mitra akan terbuka setelah disetujui Admin KDMP.' : <>Belum memiliki akun mitra? <button type="button" className="login-text-button" onClick={() => { setMode('register'); setRole('mitra_umkm'); clearErrors(); }}>Daftar Mitra UMKM</button></>}
            {mode === 'register' && <> Sudah punya akun? <button type="button" className="login-text-button" onClick={() => { setMode('login'); clearErrors(); }}>Masuk di sini</button></>}
          </p>
          </>}
        </section>
      </main>
    </div>
  );
}
