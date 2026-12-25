import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertCircle, Boxes, ClipboardList, PackagePlus, RefreshCw } from 'lucide-react';
import { fetchActiveProductPartners, fetchProducts } from '../lib/products';
import { supabase } from '../lib/supabase';
import type { UmkmPartner } from '../types/mitra';
import type { ProductRecord } from '../types/product';

type StockTab = 'available' | 'receive' | 'history';
interface ReceiptRecord {
  id: string;
  partner_id: string;
  receipt_number: string | null;
  receipt_date: string;
  notes: string | null;
  created_at: string;
}
interface ReceiptItemRecord {
  id: string;
  receipt_id: string;
  product_id: string;
  quantity: number;
  unit_price: number;
  created_at: string;
}
const numberFormat = new Intl.NumberFormat('id-ID');
const rupiahFormat = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const today = () => {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export function AdminStockPage({ initialTab = 'available' }: { initialTab?: StockTab }) {
  const [tab, setTab] = useState<StockTab>(initialTab);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [partners, setPartners] = useState<UmkmPartner[]>([]);
  const [receipts, setReceipts] = useState<ReceiptRecord[]>([]);
  const [items, setItems] = useState<ReceiptItemRecord[]>([]);
  const [partnerId, setPartnerId] = useState('');
  const [productId, setProductId] = useState('');
  const [receiptDate, setReceiptDate] = useState(today());
  const [quantity, setQuantity] = useState('1');
  const [unitPrice, setUnitPrice] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    if (!supabase) {
      setNotice({ type: 'error', text: 'Konfigurasi Supabase belum tersedia.' });
      setLoading(false);
      return;
    }
    setLoading(true);
    setNotice(null);
    const [productResult, partnerResult, receiptResult, itemResult] = await Promise.all([
      fetchProducts(),
      fetchActiveProductPartners(),
      supabase.from('stock_receipts').select('id, partner_id, receipt_number, receipt_date, notes, created_at').order('receipt_date', { ascending: false }),
      supabase.from('stock_receipt_items').select('id, receipt_id, product_id, quantity, unit_price, created_at').order('created_at', { ascending: false }),
    ]);
    if (!productResult.ok) setNotice({ type: 'error', text: productResult.message });
    else setProducts(productResult.data.filter((product) => product.status === 'approved'));
    if (!partnerResult.ok) setNotice({ type: 'error', text: partnerResult.message });
    else setPartners(partnerResult.data);
    if (receiptResult.error) setNotice({ type: 'error', text: `Gagal memuat penerimaan. ${receiptResult.error.message}` });
    else setReceipts((receiptResult.data ?? []) as ReceiptRecord[]);
    if (itemResult.error) setNotice({ type: 'error', text: `Gagal memuat rincian stok. ${itemResult.error.message}` });
    else setItems((itemResult.data ?? []) as ReceiptItemRecord[]);
    setLoading(false);
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);

  const partnerProducts = useMemo(
    () => products.filter((product) => product.partner_id === partnerId),
    [products, partnerId]
  );
  const selectedProduct = products.find((product) => product.id === productId);
  const partnerNames = useMemo(() => new Map(partners.map((partner) => [partner.id, partner.business_name])), [partners]);
  const productNames = useMemo(() => new Map(products.map((product) => [product.id, product.product_name])), [products]);
  const stockRows = useMemo(() => {
    const totals = new Map<string, number>();
    items.forEach((item) => totals.set(item.product_id, (totals.get(item.product_id) ?? 0) + Number(item.quantity)));
    return products.map((product) => ({ ...product, stock: totals.get(product.id) ?? 0 }))
      .sort((a, b) => a.product_name.localeCompare(b.product_name, 'id'));
  }, [items, products]);
  const totalUnits = stockRows.reduce((sum, product) => sum + product.stock, 0);

  const submitReceipt = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || !selectedProduct || !partnerId) return;
    const parsedQuantity = Number(quantity);
    const parsedUnitPrice = Number(unitPrice);
    if (!Number.isInteger(parsedQuantity) || parsedQuantity <= 0 || !Number.isFinite(parsedUnitPrice) || parsedUnitPrice < 0) {
      setNotice({ type: 'error', text: 'Jumlah harus bilangan bulat lebih dari 0 dan harga dasar tidak boleh negatif.' });
      return;
    }
    if (selectedProduct.partner_id !== partnerId) {
      setNotice({ type: 'error', text: 'Produk yang dipilih tidak sesuai dengan mitra.' });
      return;
    }
    setSaving(true);
    setNotice(null);
    const dateStamp = receiptDate.replaceAll('-', '');
    const receiptNumber = `TRM-${dateStamp}-${Date.now().toString().slice(-6)}`;
    const { data: userData } = await supabase.auth.getUser();
    const { data: receipt, error: receiptError } = await supabase
      .from('stock_receipts')
      .insert({
        partner_id: partnerId,
        receipt_number: receiptNumber,
        receipt_date: new Date(`${receiptDate}T00:00:00`).toISOString(),
        notes: notes.trim() || null,
        created_by: userData.user?.id ?? null,
      })
      .select('id')
      .single();
    if (receiptError || !receipt) {
      setNotice({ type: 'error', text: `Gagal menyimpan penerimaan. ${receiptError?.message ?? 'Data penerimaan tidak ditemukan.'}` });
      setSaving(false);
      return;
    }
    const { error: itemError } = await supabase.from('stock_receipt_items').insert({
      receipt_id: receipt.id,
      product_id: selectedProduct.id,
      quantity: parsedQuantity,
      unit_price: parsedUnitPrice,
    });
    if (itemError) {
      setNotice({ type: 'error', text: `Nomor penerimaan ${receiptNumber} sudah dibuat, tetapi rincian produk gagal disimpan: ${itemError.message}. Hubungi pengelola sebelum mengulang agar tidak membuat penerimaan ganda.` });
      setSaving(false);
      await loadData();
      return;
    }
    setNotice({ type: 'success', text: `Penerimaan ${receiptNumber} berhasil dicatat.` });
    setPartnerId('');
    setProductId('');
    setReceiptDate(today());
    setQuantity('1');
    setUnitPrice('');
    setNotes('');
    setSaving(false);
    await loadData();
    setTab('history');
  };

  return (
    <section className="stock-module">
      <div className="stock-heading">
        <div>
          <h2 className="stock-page-title">Persediaan Stok</h2>
          <p className="stock-page-desc">Catat barang titipan mitra dan pantau jumlah stok yang tersedia di KDMP.</p>
        </div>
        <button type="button" className="admin-refresh-btn" onClick={() => void loadData()} disabled={loading}>
          <RefreshCw size={15} aria-hidden="true" /> {loading ? 'Memuat...' : 'Muat Ulang'}
        </button>
      </div>

      <div className="stock-tabs" role="tablist" aria-label="Bagian persediaan stok">
        <button type="button" role="tab" aria-selected={tab === 'available'} className={tab === 'available' ? 'stock-tab stock-tab--active' : 'stock-tab'} onClick={() => setTab('available')}>
          <Boxes size={16} /> Stok Tersedia
        </button>
        <button type="button" role="tab" aria-selected={tab === 'receive'} className={tab === 'receive' ? 'stock-tab stock-tab--active' : 'stock-tab'} onClick={() => setTab('receive')}>
          <PackagePlus size={16} /> Penerimaan Barang
        </button>
        <button type="button" role="tab" aria-selected={tab === 'history'} className={tab === 'history' ? 'stock-tab stock-tab--active' : 'stock-tab'} onClick={() => setTab('history')}>
          <ClipboardList size={16} /> Riwayat Penerimaan
        </button>
      </div>

      {notice && (
        <div className={notice.type === 'error' ? 'stock-notice stock-notice--error' : 'stock-notice stock-notice--success'} role="status">
          {notice.type === 'error' && <AlertCircle size={17} aria-hidden="true" />}
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Tutup pemberitahuan">×</button>
        </div>
      )}

      {tab === 'available' && (
        <>
          <div className="stock-summary">
            <article className="kpi-card"><span className="kpi-card-label">Produk Disetujui</span><strong className="kpi-card-value">{numberFormat.format(products.length)}</strong><span className="kpi-card-note">Produk yang dapat diterima</span></article>
            <article className="kpi-card"><span className="kpi-card-label">Total Stok Tersedia</span><strong className="kpi-card-value">{numberFormat.format(totalUnits)} unit</strong><span className="kpi-card-note">Akumulasi barang yang diterima</span></article>
          </div>
          <article className="dashboard-panel">
            <header className="dashboard-panel-header"><div><h3 className="dashboard-panel-title">Daftar Stok Produk</h3><p className="dashboard-panel-subtitle">Stok dihitung dari seluruh barang yang telah dicatat masuk.</p></div></header>
            {loading ? <div className="empty-state">Memuat data stok...</div> : stockRows.length === 0 ? <div className="empty-state"><p className="empty-state-title">Belum ada produk disetujui</p><p className="empty-state-desc">Produk yang disetujui admin akan muncul di sini.</p></div> : (
              <div className="table-scroll"><table className="dashboard-table stock-table"><thead><tr><th>Nama Produk</th><th>Mitra UMKM</th><th>Kategori</th><th className="text-right">Stok Tersedia</th><th className="text-right">Harga Jual</th></tr></thead><tbody>
                {stockRows.map((product) => <tr key={product.id}><td className="table-cell-primary">{product.product_name}</td><td>{partnerNames.get(product.partner_id) ?? '—'}</td><td>{product.category || '—'}</td><td className="text-right tabular-nums"><strong>{numberFormat.format(product.stock)} unit</strong></td><td className="text-right tabular-nums">{rupiahFormat.format(Number(product.consumer_price ?? 0))}</td></tr>)}
              </tbody></table></div>
            )}
          </article>
        </>
      )}

      {tab === 'receive' && (
        <article className="dashboard-panel">
          <header className="dashboard-panel-header"><div><h3 className="dashboard-panel-title">Catat Penerimaan Barang</h3><p className="dashboard-panel-subtitle">Pilih mitra dan produk titipan yang diterima oleh koperasi.</p></div></header>
          <form className="stock-form" onSubmit={submitReceipt}>
            <label className="stock-field"><span>Mitra UMKM *</span><select required value={partnerId} onChange={(event) => { setPartnerId(event.target.value); setProductId(''); }}><option value="">Pilih mitra</option>{partners.map((partner) => <option key={partner.id} value={partner.id}>{partner.business_name} — {partner.owner_name}</option>)}</select></label>
            <label className="stock-field"><span>Produk *</span><select required value={productId} onChange={(event) => { const id = event.target.value; setProductId(id); const product = products.find((entry) => entry.id === id); setUnitPrice(product ? String(product.base_price) : ''); }} disabled={!partnerId}><option value="">Pilih produk</option>{partnerProducts.map((product) => <option key={product.id} value={product.id}>{product.product_name}</option>)}</select>{partnerId && partnerProducts.length === 0 && <small>Belum ada produk disetujui untuk mitra ini.</small>}</label>
            <label className="stock-field"><span>Tanggal Penerimaan *</span><input type="date" required value={receiptDate} onChange={(event) => setReceiptDate(event.target.value)} /></label>
            <label className="stock-field"><span>Jumlah Diterima *</span><input type="number" required min="1" step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label>
            <label className="stock-field"><span>Harga Dasar per Unit (Rp) *</span><input type="number" required min="0" step="1" value={unitPrice} onChange={(event) => setUnitPrice(event.target.value)} placeholder="Contoh: 10000" /></label>
            <label className="stock-field stock-field--wide"><span>Catatan</span><textarea rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Catatan kondisi barang atau informasi tambahan (opsional)" /></label>
            {selectedProduct && <div className="stock-product-hint stock-field--wide">Harga jual konsumen produk ini: <strong>{rupiahFormat.format(Number(selectedProduct.consumer_price ?? 0))}</strong>. Harga dasar di atas disimpan sebagai harga saat barang diterima.</div>}
            <div className="stock-form-actions stock-field--wide"><button type="submit" className="module-placeholder-btn" disabled={saving || loading || !partnerId || !productId}>{saving ? 'Menyimpan...' : 'Simpan Penerimaan'}</button></div>
          </form>
        </article>
      )}

      {tab === 'history' && (
        <article className="dashboard-panel">
          <header className="dashboard-panel-header"><div><h3 className="dashboard-panel-title">Riwayat Penerimaan Barang</h3><p className="dashboard-panel-subtitle">Daftar barang titipan yang telah dicatat masuk.</p></div></header>
          {loading ? <div className="empty-state">Memuat riwayat...</div> : receipts.length === 0 ? <div className="empty-state"><ClipboardList size={24} className="empty-state-icon" /><p className="empty-state-title">Belum ada penerimaan barang</p><p className="empty-state-desc">Penerimaan yang dicatat admin akan tampil di sini.</p></div> : (
            <div className="table-scroll"><table className="dashboard-table stock-table"><thead><tr><th>No. Penerimaan</th><th>Tanggal</th><th>Mitra</th><th>Rincian Barang</th><th>Catatan</th></tr></thead><tbody>
              {receipts.map((receipt) => {
                const receiptItems = items.filter((item) => item.receipt_id === receipt.id);
                return <tr key={receipt.id}><td className="table-cell-primary">{receipt.receipt_number || receipt.id.slice(0, 8)}</td><td>{new Date(receipt.receipt_date).toLocaleDateString('id-ID')}</td><td>{partnerNames.get(receipt.partner_id) ?? '—'}</td><td>{receiptItems.length ? receiptItems.map((item) => `${productNames.get(item.product_id) ?? 'Produk'} × ${numberFormat.format(item.quantity)}`).join(', ') : 'Rincian belum tersedia'}</td><td>{receipt.notes || '—'}</td></tr>;
              })}
            </tbody></table></div>
          )}
        </article>
      )}
    </section>
  );
}
