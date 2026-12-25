import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Store,
  X,
  XCircle,
} from 'lucide-react';
import { formatNumber, formatShortDate } from '../lib/adminDashboard';
import { supabase } from '../lib/supabase';
import {
  createPartner,
  fetchPartners,
  PARTNER_STATUS_LABELS,
  updatePartner,
  updatePartnerStatus,
} from '../lib/partners';
import type { AuthenticatedUser } from '../types/app';
import type {
  PartnerFormValues,
  PartnerStatus,
  UmkmPartner,
} from '../types/mitra';

interface AdminPartnersPageProps {
  user: AuthenticatedUser;
}

type StatusFilter = 'all' | PartnerStatus;

interface NoticeState {
  type: 'success' | 'error';
  message: string;
}

const EMPTY_FORM: PartnerFormValues = {
  business_name: '',
  owner_name: '',
  email: '',
  phone: '',
  address: '',
  business_type: '',
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function formatDateTime(value: string): string {
  if (!value) return '-';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '-';
  return parsed.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminPartnersPage({ user }: AdminPartnersPageProps) {
  const [partners, setPartners] = useState<UmkmPartner[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [notice, setNotice] = useState<NoticeState | null>(null);

  // Modal Tambah / Edit
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingPartner, setEditingPartner] = useState<UmkmPartner | null>(
    null
  );
  const [formValues, setFormValues] = useState<PartnerFormValues>(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState<
    Partial<Record<keyof PartnerFormValues, string>>
  >({});
  const [formSubmitError, setFormSubmitError] = useState('');
  const [isSavingForm, setIsSavingForm] = useState(false);

  // Modal Detail
  const [detailPartner, setDetailPartner] = useState<UmkmPartner | null>(null);
  const [adminContact, setAdminContact] = useState({admin_name:'Admin KDMP Tukum',admin_title:'Petugas Koperasi',phone:'',organization_name:'Koperasi Desa Merah Putih Tukum'});
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  // Modal Penolakan
  const [rejectTarget, setRejectTarget] = useState<UmkmPartner | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectionError, setRejectionError] = useState('');

  // Modal Penonaktifan
  const [deactivateTarget, setDeactivateTarget] = useState<UmkmPartner | null>(null);
  const [statusReason, setStatusReason] = useState('');
  const [statusReasonError, setStatusReasonError] = useState('');

  const loadPartners = useCallback(async () => {
    setIsLoading(true);
    const result = await fetchPartners();
    if (result.ok) {
      setPartners(result.data);
    } else {
      setNotice({ type: 'error', message: result.message });
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    if (user.role !== 'admin_kdmp') return;
    void loadPartners();
    void (async()=>{if(!supabase)return;const {data}=await supabase.from('admin_contact_profile').select('admin_name,admin_title,phone,organization_name').eq('id',1).maybeSingle();if(data)setAdminContact(data);})();
  }, [loadPartners, user.role]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (deactivateTarget && !isUpdatingStatus) {
        setDeactivateTarget(null);
      } else if (rejectTarget && !isUpdatingStatus) {
        setRejectTarget(null);
      } else if (isFormOpen && !isSavingForm) {
        setIsFormOpen(false);
      } else if (detailPartner && !isUpdatingStatus) {
        setDetailPartner(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [deactivateTarget, detailPartner, isFormOpen, isSavingForm, isUpdatingStatus, rejectTarget]);

  const counts = useMemo(() => {
    let pending = 0;
    let active = 0;
    let rejected = 0;
    let inactive = 0;
    for (const partner of partners) {
      if (partner.status === 'pending') pending += 1;
      else if (partner.status === 'active') active += 1;
      else if (partner.status === 'rejected') rejected += 1;
      else if (partner.status === 'inactive') inactive += 1;
    }
    return {
      total: partners.length,
      pending,
      active,
      rejected,
      inactive,
    };
  }, [partners]);

  const filteredPartners = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return partners.filter((partner) => {
      if (statusFilter !== 'all' && partner.status !== statusFilter) {
        return false;
      }

      if (!query) return true;

      const businessMatch = partner.business_name
        .toLowerCase()
        .includes(query);
      const ownerMatch = partner.owner_name.toLowerCase().includes(query);
      const phoneMatch = (partner.phone ?? '').toLowerCase().includes(query);
      return businessMatch || ownerMatch || phoneMatch;
    });
  }, [partners, searchQuery, statusFilter]);

  if (user.role !== 'admin_kdmp') {
    return (
      <section className="module-placeholder-card" role="alert">
        <h2 className="module-placeholder-title">Akses Ditolak</h2>
        <p className="module-placeholder-desc">
          Hanya Admin KDMP yang dapat mengelola data Mitra UMKM.
        </p>
      </section>
    );
  }

  const openCreateModal = () => {
    setEditingPartner(null);
    setFormValues(EMPTY_FORM);
    setFormErrors({});
    setFormSubmitError('');
    setIsFormOpen(true);
  };

  const openEditModal = (partner: UmkmPartner) => {
    setEditingPartner(partner);
    setFormValues({
      business_name: partner.business_name,
      owner_name: partner.owner_name,
      email: partner.email,
      phone: partner.phone ?? '',
      address: partner.address ?? '',
      business_type: partner.business_type ?? '',
    });
    setFormErrors({});
    setFormSubmitError('');
    setIsFormOpen(true);
  };

  const openDeactivateModal = (partner: UmkmPartner) => {
    setDeactivateTarget(partner);
    setStatusReason(partner.status_reason ?? '');
    setStatusReasonError('');
  };

  const openRejectModal = (partner: UmkmPartner) => {
    setRejectTarget(partner);
    setRejectionReason(partner.rejection_reason ?? '');
    setRejectionError('');
  };

  const handleFieldChange = (field: keyof PartnerFormValues, value: string) => {
    setFormValues((prev) => ({ ...prev, [field]: value }));
    if (formErrors[field]) {
      setFormErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (formSubmitError) setFormSubmitError('');
  };

  const handleFormSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const nextErrors: Partial<Record<keyof PartnerFormValues, string>> = {};
    if (!formValues.business_name.trim()) {
      nextErrors.business_name = 'Nama usaha wajib diisi.';
    }
    if (!formValues.owner_name.trim()) {
      nextErrors.owner_name = 'Nama pemilik wajib diisi.';
    }
    if (!formValues.email.trim()) {
      nextErrors.email = 'Email wajib diisi.';
    } else if (!EMAIL_PATTERN.test(formValues.email.trim())) {
      nextErrors.email = 'Format email tidak valid.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      setFormSubmitError('Periksa kembali kolom wajib pada formulir mitra.');
      return;
    }

    setIsSavingForm(true);
    setFormSubmitError('');

    const result = editingPartner
      ? await updatePartner(editingPartner.id, formValues)
      : await createPartner(formValues);

    setIsSavingForm(false);

    if (!result.ok) {
      setFormSubmitError(result.message);
      setNotice({ type: 'error', message: result.message });
      return;
    }

    if (editingPartner) {
      setPartners((prev) =>
        prev.map((item) => (item.id === result.data.id ? result.data : item))
      );
      if (detailPartner?.id === result.data.id) {
        setDetailPartner(result.data);
      }
      setNotice({
        type: 'success',
        message: `Data mitra "${result.data.business_name}" berhasil diperbarui.`,
      });
    } else {
      setPartners((prev) => [result.data, ...prev]);
      setNotice({
        type: 'success',
        message: `Mitra "${result.data.business_name}" berhasil ditambahkan dengan status Pending.`,
      });
    }

    setIsFormOpen(false);
    setEditingPartner(null);
  };

  const handleChangeStatus = async (
    partner: UmkmPartner,
    nextStatus: PartnerStatus,
    reason?: string
  ) => {
    setIsUpdatingStatus(true);
    const result = await updatePartnerStatus(partner.id, nextStatus, reason);
    setIsUpdatingStatus(false);

    if (!result.ok) {
      setNotice({ type: 'error', message: result.message });
      if (nextStatus === 'rejected') {
        setRejectionError(result.message);
      }
      if (nextStatus === 'inactive') {
        setStatusReasonError(result.message);
      }
      return;
    }

    setPartners((prev) =>
      prev.map((item) => (item.id === result.data.id ? result.data : item))
    );
    if (detailPartner?.id === result.data.id) {
      setDetailPartner(result.data);
    }

    const label = PARTNER_STATUS_LABELS[nextStatus];
    setNotice({
      type: 'success',
      message: `Status mitra "${result.data.business_name}" berhasil diubah menjadi ${label}.`,
    });

    if (nextStatus === 'rejected') {
      setRejectTarget(null);
      setRejectionReason('');
      setRejectionError('');
    }
    if (nextStatus === 'inactive') {
      setDeactivateTarget(null);
      setStatusReason('');
      setStatusReasonError('');
    }
  };

  const handleDeactivateSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!deactivateTarget) return;
    if (!statusReason.trim()) {
      setStatusReasonError('Alasan penonaktifan wajib diisi.');
      return;
    }
    setStatusReasonError('');
    await handleChangeStatus(deactivateTarget, 'inactive', statusReason);
  };

  const handleRejectSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!rejectTarget) return;

    if (!rejectionReason.trim()) {
      setRejectionError('Alasan penolakan wajib diisi.');
      return;
    }

    setRejectionError('');
    await handleChangeStatus(rejectTarget, 'rejected', rejectionReason);
  };

  return (
    <div className="partners-page">
      {notice && (
        <div
          className={
            notice.type === 'success'
              ? 'toast-banner toast-banner--success'
              : 'toast-banner toast-banner--error'
          }
          role={notice.type === 'error' ? 'alert' : 'status'}
        >
          <div className="toast-banner-body">
            {notice.type === 'success' ? (
              <CheckCircle2
                size={17}
                className="toast-banner-icon"
                aria-hidden="true"
              />
            ) : (
              <AlertCircle
                size={17}
                className="toast-banner-icon"
                aria-hidden="true"
              />
            )}
            <span>{notice.message}</span>
          </div>
          <button
            type="button"
            className="toast-banner-close"
            onClick={() => setNotice(null)}
            aria-label="Tutup notifikasi"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      <section
        className="partners-summary-bar"
        aria-label="Ringkasan status mitra"
      >
        <div className="partners-summary-cell">
          <span className="partners-summary-label">Total Mitra</span>
          <span className="partners-summary-value">
            {formatNumber(counts.total)}
          </span>
        </div>
        <div className="partners-summary-cell">
          <span className="partners-summary-label">Pending</span>
          <span className="partners-summary-value">
            {formatNumber(counts.pending)}
          </span>
        </div>
        <div className="partners-summary-cell">
          <span className="partners-summary-label">Aktif</span>
          <span className="partners-summary-value">
            {formatNumber(counts.active)}
          </span>
        </div>
        <div className="partners-summary-cell">
          <span className="partners-summary-label">Ditolak</span>
          <span className="partners-summary-value">
            {formatNumber(counts.rejected)}
          </span>
        </div>
        <div className="partners-summary-cell">
          <span className="partners-summary-label">Nonaktif</span>
          <span className="partners-summary-value">
            {formatNumber(counts.inactive)}
          </span>
        </div>
      </section>

      <div className="partners-toolbar">
        <div className="partners-filters">
          <div className="search-box">
            <Search
              size={16}
              className="search-box-icon"
              aria-hidden="true"
            />
            <input
              type="search"
              className="search-box-input"
              placeholder="Cari nama usaha, pemilik, atau telepon..."
              aria-label="Cari mitra berdasarkan nama usaha, nama pemilik, atau nomor telepon"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
          </div>

          <div
            className="status-filter-group"
            role="group"
            aria-label="Filter status mitra"
          >
            {(
              [
                ['all', 'Semua'],
                ['pending', 'Pending'],
                ['active', 'Aktif'],
                ['rejected', 'Ditolak'],
                ['inactive', 'Nonaktif'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={
                  statusFilter === value
                    ? 'status-filter-btn status-filter-btn--active'
                    : 'status-filter-btn'
                }
                aria-pressed={statusFilter === value}
                onClick={() => setStatusFilter(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="partners-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => void loadPartners()}
            disabled={isLoading}
          >
            <RefreshCw size={15} aria-hidden="true" />
            <span>{isLoading ? 'Memuat...' : 'Muat Ulang'}</span>
          </button>

          <button
            type="button"
            className="btn-primary"
            onClick={openCreateModal}
          >
            <Plus size={16} aria-hidden="true" />
            <span>Tambah Mitra</span>
          </button>
        </div>
      </div>

      <section className="dashboard-panel">
        <div className="dashboard-panel-body dashboard-panel-body--flush">
          {isLoading ? (
            <div className="empty-state" aria-live="polite">
              <p className="empty-state-title">Memuat data Mitra UMKM...</p>
            </div>
          ) : filteredPartners.length === 0 ? (
            <div className="empty-state">
              <Store
                size={26}
                className="empty-state-icon"
                aria-hidden="true"
              />
              <p className="empty-state-title">
                {partners.length === 0
                  ? 'Belum ada data Mitra UMKM'
                  : 'Tidak ada mitra yang cocok'}
              </p>
              <p className="empty-state-desc">
                {partners.length === 0
                  ? 'Tambahkan mitra pertama melalui tombol Tambah Mitra untuk menyimpannya ke tabel umkm_partners.'
                  : 'Ubah kata kunci pencarian atau filter status untuk melihat data lainnya.'}
              </p>
            </div>
          ) : (
            <div className="table-scroll">
              <table className="dashboard-table">
                <thead>
                  <tr>
                    <th>Nama Usaha</th>
                    <th>Pemilik</th>
                    <th>No. Telepon</th>
                    <th>Status</th>
                    <th>Tgl. Daftar</th>
                    <th className="text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPartners.map((partner) => (
                    <tr key={partner.id}>
                      <td>
                        <span className="table-cell-primary">
                          {partner.business_name}
                        </span>
                        <span className="table-subtext">
                          {partner.business_type || 'Jenis usaha belum diisi'}
                        </span>
                      </td>
                      <td>
                        <span>{partner.owner_name}</span>
                        <span className="table-subtext">{partner.email}</span>
                      </td>
                      <td className="tabular-nums">
                        {partner.phone || '-'}
                      </td>
                      <td>
                        <span
                          className={`partner-status-text partner-status-text--${partner.status}`}
                        >
                          {PARTNER_STATUS_LABELS[partner.status]}
                        </span>
                      </td>
                      <td className="tabular-nums">
                        {formatShortDate(partner.created_at)}
                      </td>
                      <td className="text-right">
                        <div className="table-row-actions">
                          <button
                            type="button"
                            className="icon-action-btn"
                            onClick={() => setDetailPartner(partner)}
                          >
                            <Eye size={14} aria-hidden="true" />
                            <span>Detail</span>
                          </button>
                          <button
                            type="button"
                            className="icon-action-btn"
                            onClick={() => openEditModal(partner)}
                          >
                            <Pencil size={14} aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Modal Tambah / Edit Mitra */}
      {isFormOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="partner-form-title"
          onClick={(event) => {
            if (event.target === event.currentTarget && !isSavingForm) {
              setIsFormOpen(false);
            }
          }}
        >
          <div className="modal-card">
            <header className="modal-header">
              <div>
                <h2 id="partner-form-title" className="modal-title">
                  {editingPartner ? 'Edit Data Mitra UMKM' : 'Tambah Mitra UMKM'}
                </h2>
                <p className="modal-subtitle">
                  {editingPartner
                    ? 'Perbarui profil mitra yang tersimpan di Supabase.'
                    : 'Mitra baru otomatis berstatus Pending dan belum membuat akun login.'}
                </p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setIsFormOpen(false)}
                disabled={isSavingForm}
                aria-label="Tutup formulir"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </header>

            <form onSubmit={handleFormSubmit} noValidate>
              <div className="modal-body">
                {formSubmitError && (
                  <div className="login-alert" role="alert">
                    <AlertCircle
                      size={17}
                      className="login-alert-icon"
                      aria-hidden="true"
                    />
                    <span>{formSubmitError}</span>
                  </div>
                )}

                <div className="modal-form-grid">
                  <div className="form-field modal-field-full">
                    <label htmlFor="partner-business-name" className="form-label">
                      Nama Usaha *
                    </label>
                    <input
                      id="partner-business-name"
                      type="text"
                      className={
                        formErrors.business_name
                          ? 'form-input form-input--error'
                          : 'form-input'
                      }
                      placeholder="Contoh: Keripik Pisang Berkah"
                      value={formValues.business_name}
                      onChange={(event) =>
                        handleFieldChange('business_name', event.target.value)
                      }
                      disabled={isSavingForm}
                    />
                    {formErrors.business_name && (
                      <p className="field-error">{formErrors.business_name}</p>
                    )}
                  </div>

                  <div className="form-field">
                    <label htmlFor="partner-owner-name" className="form-label">
                      Nama Pemilik *
                    </label>
                    <input
                      id="partner-owner-name"
                      type="text"
                      className={
                        formErrors.owner_name
                          ? 'form-input form-input--error'
                          : 'form-input'
                      }
                      placeholder="Nama lengkap pemilik"
                      value={formValues.owner_name}
                      onChange={(event) =>
                        handleFieldChange('owner_name', event.target.value)
                      }
                      disabled={isSavingForm}
                    />
                    {formErrors.owner_name && (
                      <p className="field-error">{formErrors.owner_name}</p>
                    )}
                  </div>

                  <div className="form-field">
                    <label htmlFor="partner-business-type" className="form-label">
                      Jenis Usaha
                    </label>
                    <input
                      id="partner-business-type"
                      type="text"
                      className="form-input"
                      placeholder="Contoh: Makanan Ringan"
                      value={formValues.business_type}
                      onChange={(event) =>
                        handleFieldChange('business_type', event.target.value)
                      }
                      disabled={isSavingForm}
                    />
                  </div>

                  <div className="form-field">
                    <label htmlFor="partner-email" className="form-label">
                      Email *
                    </label>
                    <input
                      id="partner-email"
                      type="email"
                      className={
                        formErrors.email
                          ? 'form-input form-input--error'
                          : 'form-input'
                      }
                      placeholder="mitra@contoh.id"
                      value={formValues.email}
                      onChange={(event) =>
                        handleFieldChange('email', event.target.value)
                      }
                      disabled={isSavingForm}
                    />
                    {formErrors.email && (
                      <p className="field-error">{formErrors.email}</p>
                    )}
                  </div>

                  <div className="form-field">
                    <label htmlFor="partner-phone" className="form-label">
                      Nomor Telepon
                    </label>
                    <input
                      id="partner-phone"
                      type="tel"
                      className="form-input"
                      placeholder="08xxxxxxxxxx"
                      value={formValues.phone}
                      onChange={(event) =>
                        handleFieldChange('phone', event.target.value)
                      }
                      disabled={isSavingForm}
                    />
                  </div>

                  <div className="form-field modal-field-full">
                    <label htmlFor="partner-address" className="form-label">
                      Alamat
                    </label>
                    <textarea
                      id="partner-address"
                      className="form-textarea"
                      placeholder="Alamat usaha atau tempat tinggal pemilik"
                      value={formValues.address}
                      onChange={(event) =>
                        handleFieldChange('address', event.target.value)
                      }
                      disabled={isSavingForm}
                    />
                  </div>
                </div>
              </div>

              <footer className="modal-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setIsFormOpen(false)}
                  disabled={isSavingForm}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={isSavingForm}
                >
                  {isSavingForm
                    ? 'Menyimpan...'
                    : editingPartner
                      ? 'Simpan Perubahan'
                      : 'Simpan Mitra'}
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}

      {/* Modal Detail Mitra */}
      {detailPartner && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="partner-detail-title"
          onClick={(event) => {
            if (event.target === event.currentTarget && !isUpdatingStatus) {
              setDetailPartner(null);
            }
          }}
        >
          <div className="modal-card">
            <header className="modal-header">
              <div>
                <h2 id="partner-detail-title" className="modal-title">
                  {detailPartner.business_name}
                </h2>
                <p className="modal-subtitle">
                  Detail profil Mitra UMKM · Status{' '}
                  <span
                    className={`partner-status-text partner-status-text--${detailPartner.status}`}
                  >
                    {PARTNER_STATUS_LABELS[detailPartner.status]}
                  </span>
                </p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setDetailPartner(null)}
                disabled={isUpdatingStatus}
                aria-label="Tutup detail mitra"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </header>

            <div className="modal-body">
              {detailPartner.status === 'inactive' && detailPartner.status_reason && (
                <div className="detail-rejection-box">
                  <p className="detail-rejection-title">Alasan Penonaktifan</p>
                  <p>{detailPartner.status_reason}</p>
                </div>
              )}

              {detailPartner.status === 'rejected' &&
                detailPartner.rejection_reason && (
                  <div className="detail-rejection-box">
                    <p className="detail-rejection-title">Alasan Penolakan</p>
                    <p>{detailPartner.rejection_reason}</p>
                  </div>
                )}

              <div className="detail-grid">
                <div className="detail-item">
                  <span className="detail-label">Nama Pemilik</span>
                  <span className="detail-value">
                    {detailPartner.owner_name}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Jenis Usaha</span>
                  <span className="detail-value">
                    {detailPartner.business_type || '-'}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Email</span>
                  <span className="detail-value">{detailPartner.email}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Nomor Telepon</span>
                  <span className="detail-value tabular-nums">
                    {detailPartner.phone || '-'}
                  </span>
                </div>
                <div className="detail-item detail-item--full">
                  <span className="detail-label">Alamat</span>
                  <span className="detail-value">
                    {detailPartner.address || '-'}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Tanggal Pendaftaran</span>
                  <span className="detail-value tabular-nums">
                    {formatDateTime(detailPartner.created_at)}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Terakhir Diperbarui</span>
                  <span className="detail-value tabular-nums">
                    {formatDateTime(detailPartner.updated_at)}
                  </span>
                </div>
                <div className="detail-item detail-item--full">
                  <span className="detail-label">Koneksi Akun Login</span>
                  <span className="detail-value mono">
                    {detailPartner.user_id
                      ? detailPartner.user_id
                      : 'Belum terhubung ke akun Auth'}
                  </span>
                </div>
              </div>

              <div className="detail-status-actions">
                {detailPartner.phone?.trim() ? (
                  <a
                    className="btn-primary"
                    href={(() => {
                      const digits = detailPartner.phone.replace(/\D/g, '');
                      const whatsappNumber = digits.startsWith('0')
                        ? `62${digits.slice(1)}`
                        : digits.startsWith('8')
                          ? `62${digits}`
                          : digits;
                      const message = `Halo ${detailPartner.owner_name}, saya ${adminContact.admin_name} (${adminContact.admin_title}) dari ${adminContact.organization_name}. Kami menghubungi terkait data dan kegiatan kemitraan UMKM atas nama usaha ${detailPartner.business_name}. Terima kasih.`;
                      return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
                    })()}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Hubungi via WhatsApp
                  </a>
                ) : (
                  <button type="button" className="btn-secondary" disabled>
                    Nomor WhatsApp belum tersedia
                  </button>
                )}

                {detailPartner.status !== 'active' && (
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={isUpdatingStatus}
                    onClick={() =>
                      void handleChangeStatus(detailPartner, 'active')
                    }
                  >
                    <CheckCircle2 size={15} aria-hidden="true" />
                    <span>Aktifkan Mitra</span>
                  </button>
                )}

                {detailPartner.status === 'active' && (
                  <button
                    type="button"
                    className="btn-danger"
                    disabled={isUpdatingStatus}
                    onClick={() => openDeactivateModal(detailPartner)}
                  >
                    <XCircle size={15} aria-hidden="true" />
                    <span>Nonaktifkan Mitra</span>
                  </button>
                )}

                {detailPartner.status !== 'rejected' && (
                  <button
                    type="button"
                    className="btn-danger"
                    disabled={isUpdatingStatus}
                    onClick={() => openRejectModal(detailPartner)}
                  >
                    <XCircle size={15} aria-hidden="true" />
                    <span>Tolak Mitra</span>
                  </button>
                )}

                {detailPartner.status !== 'pending' && (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={isUpdatingStatus}
                    onClick={() =>
                      void handleChangeStatus(detailPartner, 'pending')
                    }
                  >
                    <RotateCcw size={15} aria-hidden="true" />
                    <span>Kembalikan ke Pending</span>
                  </button>
                )}
              </div>

              <p className="detail-helper-note">
                Data mitra tidak dapat dihapus oleh pengguna untuk menjaga
                integritas riwayat transaksi koperasi.
              </p>
            </div>

            <footer className="modal-footer">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => openEditModal(detailPartner)}
                disabled={isUpdatingStatus}
              >
                <Pencil size={15} aria-hidden="true" />
                <span>Edit Data</span>
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setDetailPartner(null)}
                disabled={isUpdatingStatus}
              >
                Tutup
              </button>
            </footer>
          </div>
        </div>
      )}

      {/* Modal Alasan Penonaktifan */}
      {deactivateTarget && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="deactivate-modal-title"
          onClick={(event) => {
            if (event.target === event.currentTarget && !isUpdatingStatus) {
              setDeactivateTarget(null);
            }
          }}
        >
          <div className="modal-card modal-card--narrow">
            <header className="modal-header">
              <div>
                <h2 id="deactivate-modal-title" className="modal-title">
                  Nonaktifkan Mitra UMKM
                </h2>
                <p className="modal-subtitle">{deactivateTarget.business_name}</p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setDeactivateTarget(null)}
                disabled={isUpdatingStatus}
                aria-label="Tutup dialog penonaktifan"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </header>
            <form onSubmit={handleDeactivateSubmit} noValidate>
              <div className="modal-body">
                <p className="detail-helper-note">
                  Mitra tidak dapat login selama status Nonaktif. Data produk dan riwayat transaksi tetap disimpan.
                </p>
                <div className="form-field">
                  <label htmlFor="status-reason" className="form-label">
                    Alasan Penonaktifan *
                  </label>
                  <textarea
                    id="status-reason"
                    className={statusReasonError ? 'form-textarea form-textarea--error' : 'form-textarea'}
                    placeholder="Tuliskan alasan penonaktifan dengan jelas..."
                    value={statusReason}
                    onChange={(event) => {
                      setStatusReason(event.target.value);
                      if (statusReasonError) setStatusReasonError('');
                    }}
                    disabled={isUpdatingStatus}
                  />
                  {statusReasonError && <p className="field-error">{statusReasonError}</p>}
                </div>
              </div>
              <footer className="modal-footer">
                <button type="button" className="btn-secondary" onClick={() => setDeactivateTarget(null)} disabled={isUpdatingStatus}>Batal</button>
                <button type="submit" className="btn-danger" disabled={isUpdatingStatus}>
                  {isUpdatingStatus ? 'Menyimpan...' : 'Nonaktifkan Mitra'}
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}

      {/* Modal Alasan Penolakan */}
      {rejectTarget && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-modal-title"
          onClick={(event) => {
            if (event.target === event.currentTarget && !isUpdatingStatus) {
              setRejectTarget(null);
            }
          }}
        >
          <div className="modal-card modal-card--narrow">
            <header className="modal-header">
              <div>
                <h2 id="reject-modal-title" className="modal-title">
                  Tolak Mitra UMKM
                </h2>
                <p className="modal-subtitle">{rejectTarget.business_name}</p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setRejectTarget(null)}
                disabled={isUpdatingStatus}
                aria-label="Tutup dialog penolakan"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </header>

            <form onSubmit={handleRejectSubmit} noValidate>
              <div className="modal-body">
                <div className="form-field">
                  <label htmlFor="rejection-reason" className="form-label">
                    Alasan Penolakan *
                  </label>
                  <textarea
                    id="rejection-reason"
                    className={
                      rejectionError
                        ? 'form-textarea form-textarea--error'
                        : 'form-textarea'
                    }
                    placeholder="Tuliskan alasan penolakan dengan jelas..."
                    value={rejectionReason}
                    onChange={(event) => {
                      setRejectionReason(event.target.value);
                      if (rejectionError) setRejectionError('');
                    }}
                    disabled={isUpdatingStatus}
                  />
                  {rejectionError && (
                    <p className="field-error">{rejectionError}</p>
                  )}
                </div>
              </div>

              <footer className="modal-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setRejectTarget(null)}
                  disabled={isUpdatingStatus}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="btn-danger"
                  disabled={isUpdatingStatus}
                >
                  {isUpdatingStatus ? 'Menyimpan...' : 'Simpan Penolakan'}
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
