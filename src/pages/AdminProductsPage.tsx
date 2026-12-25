import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertCircle, Package, Pencil, Plus, RefreshCw, Search, X } from 'lucide-react';
import { formatNumber, formatRupiah, formatShortDate } from '../lib/adminDashboard';
import { fetchActiveProductPartners, fetchProducts, saveProduct } from '../lib/products';
import type { UmkmPartner } from '../types/mitra';
import type { ProductFormValues, ProductMarginType, ProductRecord } from '../types/product';

interface AdminProductsPageProps { userRole: string; }
type Notice = { type: 'success' | 'error'; message: string };

const EMPTY_FORM: ProductFormValues = {
  partner_id: '', product_name: '', category: '', description: '',
  base_price: '', margin_type: 'fixed', margin_value: '0',
};

function formatPriceInput(value: string): string {
  if (!value) return '';
  return value.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function AdminProductsPage({ userRole }: AdminProductsPageProps) {
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [partners, setPartners] = useState<UmkmPartner[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRecord | null>(null);
  const [form, setForm] = useState<ProductFormValues>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    const [productResult, partnerResult] = await Promise.all([
      fetchProducts(), fetchActiveProductPartners(),
    ]);
    if (productResult.ok) setProducts(productResult.data);
    else setNotice({ type: 'error', message: productResult.message });
    if (partnerResult.ok) setPartners(partnerResult.data);
    else setNotice({ type: 'error', message: partnerResult.message });
    setIsLoading(false);
  }, []);

  useEffect(() => { if (userRole === 'admin_kdmp') void loadData(); }, [loadData, userRole]);

  const partnerNames = useMemo(() => new Map(partners.map((partner) => [partner.id, partner.business_name])), [partners]);
  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return products;
    return products.filter((product) =>
      product.product_name.toLowerCase().includes(query) ||
      (product.category ?? '').toLowerCase().includes(query) ||
      (partnerNames.get(product.partner_id) ?? '').toLowerCase().includes(query)
    );
  }, [partnerNames, products, search]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, partner_id: partners[0]?.id ?? '' });
    setFormError('');
    setIsFormOpen(true);
  };

  const openEdit = (product: ProductRecord) => {
    setEditing(product);
    setForm({
      partner_id: product.partner_id,
      product_name: product.product_name,
      category: product.category ?? '',
      description: product.description ?? '',
      base_price: String(product.base_price),
      margin_type: product.margin_type,
      margin_value: String(product.margin_value),
    });
    setFormError('');
    setIsFormOpen(true);
  };

  const updateField = <K extends keyof ProductFormValues>(key: K, value: ProductFormValues[K]) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    setFormError('');
  };

  const basePrice = Number(form.base_price) || 0;
  const marginValue = Number(form.margin_value) || 0;
  const estimatedPrice = Math.round(basePrice + (form.margin_type === 'percentage' ? basePrice * marginValue / 100 : marginValue));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const base = Number(form.base_price);
    const margin = Number(form.margin_value);
    if (!form.partner_id) return setFormError('Pilih mitra UMKM terlebih dahulu.');
    if (!form.product_name.trim()) return setFormError('Nama produk wajib diisi.');
    if (!Number.isFinite(base) || base <= 0) return setFormError('Harga dasar harus lebih dari 0.');
    if (!Number.isFinite(margin) || margin < 0) return setFormError('Margin tidak boleh negatif.');
    if (form.margin_type === 'percentage' && margin > 100) return setFormError('Margin persentase tidak boleh lebih dari 100%.');

    setIsSaving(true);
    const result = await saveProduct(form, editing?.id);
    setIsSaving(false);
    if (!result.ok) return setFormError(result.message);
    setProducts((previous) => editing
      ? previous.map((item) => item.id === result.data.id ? result.data : item)
      : [result.data, ...previous]);
    setNotice({ type: 'success', message: editing ? 'Data produk berhasil diperbarui.' : 'Produk berhasil ditambahkan dan disetujui.' });
    setIsFormOpen(false);
  };

  if (userRole !== 'admin_kdmp') {
    return <section className="module-placeholder-card" role="alert"><h2 className="module-placeholder-title">Akses Ditolak</h2><p className="module-placeholder-desc">Hanya Admin KDMP yang dapat mengelola produk.</p></section>;
  }

  return (
    <section className="products-module">
      <div className="products-toolbar">
        <div className="products-toolbar-copy">
          <h2 className="dashboard-panel-title">Daftar Produk Titipan</h2>
          <p className="dashboard-panel-subtitle">Produk dicatat Admin setelah barang diperiksa dan diterima KDMP.</p>
        </div>
        <div className="products-toolbar-actions">
          <button type="button" className="admin-refresh-btn" onClick={() => void loadData()} disabled={isLoading}><RefreshCw size={15} /> Muat Ulang</button>
          <button type="button" className="module-placeholder-btn" onClick={openCreate} disabled={partners.length === 0}><Plus size={16} /> Tambah Produk</button>
        </div>
      </div>

      {notice && <div className={notice.type === 'error' ? 'products-notice products-notice--error' : 'products-notice'} role="status"><AlertCircle size={17} />{notice.message}<button type="button" onClick={() => setNotice(null)} aria-label="Tutup pemberitahuan"><X size={15} /></button></div>}
      {partners.length === 0 && !isLoading && <div className="dashboard-notice">Belum ada mitra berstatus Aktif. Aktifkan mitra terlebih dahulu pada menu Data Mitra UMKM agar produk dapat dicatat.</div>}

      <div className="products-summary">
        <div className="kpi-card"><span className="kpi-card-label">Total Produk</span><strong className="kpi-card-value">{formatNumber(products.length)}</strong></div>
        <div className="kpi-card"><span className="kpi-card-label">Mitra Terdaftar Aktif</span><strong className="kpi-card-value">{formatNumber(partners.length)}</strong></div>
      </div>

      <div className="dashboard-panel">
        <div className="products-list-toolbar">
          <label className="products-search"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari nama produk atau mitra..." /></label>
          <span className="dashboard-panel-meta">{formatNumber(filteredProducts.length)} produk</span>
        </div>
        {isLoading ? <div className="empty-state"><p className="empty-state-title">Memuat data produk...</p></div> :
          filteredProducts.length === 0 ? <div className="empty-state"><Package size={25} className="empty-state-icon" /><p className="empty-state-title">Belum ada produk</p><p className="empty-state-desc">Tambahkan produk titipan setelah barang diperiksa oleh Admin KDMP.</p></div> :
          <div className="table-scroll"><table className="dashboard-table products-table"><thead><tr><th>Nama Produk</th><th>Mitra UMKM</th><th>Kategori</th><th className="text-right">Harga Dasar</th><th className="text-right">Margin</th><th className="text-right">Harga Konsumen</th><th>Status</th><th>Aksi</th></tr></thead><tbody>
            {filteredProducts.map((product) => <tr key={product.id}>
              <td className="table-cell-primary">{product.product_name}</td>
              <td>{partnerNames.get(product.partner_id) ?? 'Mitra tidak ditemukan'}</td>
              <td>{product.category || '-'}</td>
              <td className="text-right tabular-nums">{formatRupiah(product.base_price)}</td>
              <td className="text-right tabular-nums">{product.margin_type === 'percentage' ? `${formatNumber(product.margin_value)}%` : formatRupiah(product.margin_value)}</td>
              <td className="text-right tabular-nums">{formatRupiah(product.consumer_price ?? product.base_price)}</td>
              <td><span className={`product-status product-status--${product.status}`}>{product.status === 'approved' ? 'Disetujui' : product.status === 'rejected' ? 'Ditolak' : 'Menunggu'}</span></td>
              <td><button type="button" className="product-edit-btn" onClick={() => openEdit(product)} aria-label={`Edit ${product.product_name}`}><Pencil size={15} /> Edit</button></td>
            </tr>)}
          </tbody></table></div>}
      </div>

      {isFormOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !isSaving) setIsFormOpen(false); }}>
        <div className="modal-card products-modal" role="dialog" aria-modal="true" aria-labelledby="product-form-title">
          <header className="modal-header"><div><h2 id="product-form-title" className="modal-title">{editing ? 'Edit Produk' : 'Tambah Produk Titipan'}</h2><p className="modal-subtitle">Harga jual konsumen dihitung dari harga dasar ditambah margin KDMP.</p></div><button type="button" className="modal-close-btn" onClick={() => setIsFormOpen(false)} disabled={isSaving} aria-label="Tutup"><X size={18} /></button></header>
          <form onSubmit={handleSubmit} noValidate>
            <div className="modal-body">
              <div className="products-form-grid">
                <div className="form-field modal-field-full"><label className="form-label" htmlFor="product-partner">Mitra UMKM *</label><select id="product-partner" className="form-input" value={form.partner_id} onChange={(event) => updateField('partner_id', event.target.value)} disabled={isSaving}><option value="">Pilih mitra aktif</option>{partners.map((partner) => <option key={partner.id} value={partner.id}>{partner.business_name} — {partner.owner_name}</option>)}</select></div>
                <div className="form-field modal-field-full"><label className="form-label" htmlFor="product-name">Nama Produk *</label><input id="product-name" className="form-input" value={form.product_name} onChange={(event) => updateField('product_name', event.target.value)} placeholder="Contoh: Keripik Pisang" disabled={isSaving} /></div>
                <div className="form-field"><label className="form-label" htmlFor="product-category">Kategori</label><input id="product-category" className="form-input" value={form.category} onChange={(event) => updateField('category', event.target.value)} placeholder="Makanan ringan" disabled={isSaving} /></div>
                <div className="form-field"><label className="form-label" htmlFor="product-base-price">Harga Dasar UMKM (Rp) *</label><input id="product-base-price" type="number" min="1" step="1" className="form-input" value={form.base_price} onChange={(event) => updateField('base_price', event.target.value)} placeholder="10000" disabled={isSaving} /></div>
                <div className="form-field"><label className="form-label" htmlFor="product-margin-type">Jenis Margin KDMP</label><select id="product-margin-type" className="form-input" value={form.margin_type} onChange={(event) => updateField('margin_type', event.target.value as ProductMarginType)} disabled={isSaving}><option value="fixed">Nominal tetap (Rp)</option><option value="percentage">Persentase (%)</option></select></div>
                <div className="form-field"><label className="form-label" htmlFor="product-margin-value">Nilai Margin *</label><input id="product-margin-value" type="number" min="0" step="any" className="form-input" value={form.margin_value} onChange={(event) => updateField('margin_value', event.target.value)} disabled={isSaving} /></div>
                <div className="form-field modal-field-full"><label className="form-label" htmlFor="product-description">Deskripsi</label><textarea id="product-description" className="form-textarea" value={form.description} onChange={(event) => updateField('description', event.target.value)} placeholder="Keterangan singkat produk (opsional)" disabled={isSaving} /></div>
              </div>
              <div className="products-price-preview"><span>Perkiraan Harga Jual Konsumen</span><strong>{formatRupiah(estimatedPrice)}</strong><small>Harga dasar {formatRupiah(basePrice)} + margin {form.margin_type === 'percentage' ? `${formatNumber(marginValue)}%` : formatRupiah(marginValue)}</small></div>
              {formError && <p className="field-error" role="alert">{formError}</p>}
            </div>
            <footer className="modal-footer"><button type="button" className="btn-secondary" onClick={() => setIsFormOpen(false)} disabled={isSaving}>Batal</button><button type="submit" className="btn-primary" disabled={isSaving}>{isSaving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan Produk'}</button></footer>
          </form>
        </div>
      </div>}
    </section>
  );
}
