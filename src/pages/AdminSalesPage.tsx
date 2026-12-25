import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, ClipboardList, RefreshCw, ShoppingCart } from 'lucide-react';
import { fetchActiveProductPartners, fetchProducts } from '../lib/products';
import { supabase } from '../lib/supabase';
import type { UmkmPartner } from '../types/mitra';
import type { ProductRecord } from '../types/product';

interface SaleRecord {
  id: string;
  invoice_number: string;
  sale_date: string;
  total_amount: number;
  payment_method: string | null;
  notes: string | null;
  status: 'completed' | 'voided';
}
interface SaleItemRecord {
  id: string;
  sale_id: string;
  product_id: string;
  partner_id: string;
  quantity: number;
  base_price: number;
  margin_amount: number;
  selling_price: number;
  subtotal: number;
}
interface StockRow extends ProductRecord { stock: number; sold: number; }
const money = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const integer = new Intl.NumberFormat('id-ID');
const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);
const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export function AdminSalesPage() {
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [partners, setPartners] = useState<UmkmPartner[]>([]);
  const [stockItems, setStockItems] = useState<{ product_id: string; accepted_quantity: number }[]>([]);
  const [saleItems, setSaleItems] = useState<SaleItemRecord[]>([]);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [productId, setProductId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [notes, setNotes] = useState('');
  const [tab, setTab] = useState<'record' | 'history'>('record');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    if (!supabase) {
      setNotice({ type: 'error', text: 'Koneksi Supabase belum tersedia.' });
      setLoading(false);
      return;
    }
    setLoading(true);
    setNotice(null);
    const [productResult, partnerResult, stockResult, saleResult, salesResult] = await Promise.all([
      fetchProducts(),
      fetchActiveProductPartners(),
      supabase.from('stock_receipt_items').select('product_id, accepted_quantity'),
      supabase.from('sale_items').select('id, sale_id, product_id, partner_id, quantity, base_price, margin_amount, selling_price, subtotal'),
      supabase.from('sales').select('id, invoice_number, sale_date, total_amount, payment_method, notes, status').order('sale_date', { ascending: false }).limit(100),
    ]);
    const errors = [stockResult.error, saleResult.error, salesResult.error].filter(Boolean);
    if (!productResult.ok) setNotice({ type: 'error', text: productResult.message });
    else setProducts(productResult.data.filter(p => p.status === 'approved'));
    if (!partnerResult.ok) setNotice({ type: 'error', text: partnerResult.message });
    else setPartners(partnerResult.data);
    if (errors.length) setNotice({ type: 'error', text: errors.map(e => e?.message).join(' · ') });
    if (!stockResult.error) setStockItems((stockResult.data ?? []) as typeof stockItems);
    if (!saleResult.error) setSaleItems((saleResult.data ?? []) as SaleItemRecord[]);
    if (!salesResult.error) setSales((salesResult.data ?? []) as SaleRecord[]);
    setLoading(false);
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);

  const partnerNames = useMemo(() => new Map(partners.map(p => [p.id, p.business_name])), [partners]);
  const stockRows = useMemo<StockRow[]>(() => products.map(product => {
    const incoming = stockItems.filter(item => item.product_id === product.id)
      .reduce((sum, item) => sum + Number(item.accepted_quantity || 0), 0);
    const activeSaleIds = new Set(sales.filter(sale => sale.status === 'completed').map(sale => sale.id));
    const sold = saleItems.filter(item => item.product_id === product.id && activeSaleIds.has(item.sale_id))
      .reduce((sum, item) => sum + Number(item.quantity || 0), 0);
    return { ...product, stock: Math.max(0, incoming - sold), sold };
  }), [products, stockItems, saleItems, sales]);
  const selected = stockRows.find(p => p.id === productId);
  const parsedQuantity = Number(quantity);
  const subtotal = selected ? Number(selected.consumer_price || 0) * (Number.isInteger(parsedQuantity) && parsedQuantity > 0 ? parsedQuantity : 0) : 0;

  const printSale = (sale: SaleRecord) => {
    const lines = itemsBySale.get(sale.id) ?? [];
    const rows = lines.map((line, i) => {
      const product = products.find(entry => entry.id === line.product_id);
      const partner = partners.find(entry => entry.id === line.partner_id);
      return '<tr><td>'+(i+1)+'</td><td>'+escapeHtml(product?.product_name ?? 'Produk')+'</td><td>'+escapeHtml(partner?.business_name ?? '—')+'</td><td class="num">'+integer.format(line.quantity)+'</td><td class="num">'+money.format(Number(line.selling_price||0))+'</td><td class="num">'+money.format(Number(line.subtotal||0))+'</td></tr>';
    }).join('');
    const popup = window.open('', '_blank', 'width=900,height=720');
    if (!popup) { setNotice({type:'error',text:'Jendela cetak diblokir. Izinkan pop-up lalu coba lagi.'}); return; }
    popup.document.write('<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Nota '+escapeHtml(sale.invoice_number)+'</title><style>*{box-sizing:border-box}body{font:12px Arial;color:#183326;padding:34px}.head{border-bottom:3px solid #16834a;padding-bottom:16px;margin-bottom:22px}.brand{font-size:19px;font-weight:800;color:#126b3c}h1{font-size:21px}table{width:100%;border-collapse:collapse;margin-top:18px}th,td{border:1px solid #cfdad2;padding:9px;text-align:left}th{background:#eaf4ed}.num{text-align:right}.meta{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:18px 0}.meta div{padding:10px;background:#f3f8f4}.total{text-align:right;font-size:18px;font-weight:bold;margin-top:18px}.muted{color:#66776d}.foot{text-align:center;margin-top:35px;color:#718078}@media print{body{padding:12mm}@page{size:A4;margin:10mm}}</style></head><body><div class="head"><div class="brand">KOPERASI DESA MERAH PUTIH TUKUM</div><div>Nota transaksi penjualan</div></div><h1>NOTA PENJUALAN</h1><div class="meta"><div><b>Nomor Invoice</b><br>'+escapeHtml(sale.invoice_number)+'</div><div><b>Tanggal</b><br>'+new Date(sale.sale_date).toLocaleString('id-ID')+'</div><div><b>Metode Pembayaran</b><br>'+escapeHtml(sale.payment_method ?? '—')+'</div></div><table><thead><tr><th>No.</th><th>Produk</th><th>Mitra</th><th>Qty</th><th>Harga</th><th>Subtotal</th></tr></thead><tbody>'+(rows||'<tr><td colspan="6">Rincian tidak tersedia.</td></tr>')+'</tbody></table><div class="total">TOTAL: '+money.format(Number(sale.total_amount||0))+'</div><p><b>Catatan:</b> '+escapeHtml(sale.notes||'—')+'</p><div class="foot">Dicetak '+new Date().toLocaleString('id-ID')+' · Terima kasih telah berbelanja.</div><script>window.onload=()=>{window.focus();window.print()}</script></body></html>');
    popup.document.close();
  };
  const correctSale = async (sale: SaleRecord) => {
    if (!supabase || saving || sale.status !== 'completed') return;
    const reason = window.prompt('Tuliskan alasan koreksi penjualan (minimal 10 karakter). Stok akan kembali tersedia:');
    if (reason === null) return;
    if (reason.trim().length < 10) { setNotice({ type: 'error', text: 'Alasan koreksi wajib minimal 10 karakter.' }); return; }
    if (!window.confirm(`Batalkan penjualan ${sale.invoice_number}? Stok, hak mitra, dan laporan akan dihitung ulang.`)) return;
    setSaving(true); setNotice(null);
    const { error } = await supabase.rpc('void_sale_with_audit', { p_sale_id: sale.id, p_reason: reason.trim() });
    if (error) { setNotice({ type: 'error', text: `Gagal mengoreksi penjualan. ${error.message}. Pastikan SQL koreksi sudah dijalankan.` }); setSaving(false); return; }
    setNotice({ type: 'success', text: `Penjualan ${sale.invoice_number} dibatalkan. Stok dan pendapatan diperbarui; audit tersimpan.` });
    await loadData(); setSaving(false);
  };

  const submitSale = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || !selected) return;
    if (!Number.isInteger(parsedQuantity) || parsedQuantity <= 0) {
      setNotice({ type: 'error', text: 'Jumlah terjual harus bilangan bulat lebih dari 0.' });
      return;
    }
    if (parsedQuantity > selected.stock) {
      setNotice({ type: 'error', text: `Stok tidak cukup. Stok tersedia hanya ${integer.format(selected.stock)} unit.` });
      return;
    }
    setSaving(true);
    setNotice(null);
    const { data, error } = await supabase.rpc('record_sale', {
      p_product_id: selected.id,
      p_quantity: parsedQuantity,
      p_payment_method: paymentMethod,
      p_notes: notes.trim() || null,
    });
    if (error) {
      setNotice({ type: 'error', text: `Gagal menyimpan penjualan. ${error.message}` });
      setSaving(false);
      return;
    }
    const result = Array.isArray(data) ? data[0] : data;
    setNotice({ type: 'success', text: `Penjualan ${result?.invoice_number ?? ''} berhasil dicatat. Total ${money.format(Number(result?.total_amount ?? subtotal))}.` });
    setProductId('');
    setQuantity('1');
    setNotes('');
    await loadData();
    setTab('history');
    setSaving(false);
  };

  const itemsBySale = useMemo(() => {
    const map = new Map<string, SaleItemRecord[]>();
    saleItems.forEach(item => map.set(item.sale_id, [...(map.get(item.sale_id) ?? []), item]));
    return map;
  }, [saleItems]);

  return (
    <section className="stock-module">
      <div className="stock-heading">
        <div>
          <h2 className="stock-page-title">Penjualan</h2>
          <p className="stock-page-desc">Catat barang titipan mitra yang terjual kepada pelanggan KDMP.</p>
        </div>
        <button type="button" className="admin-refresh-btn" onClick={() => void loadData()} disabled={loading}>
          <RefreshCw size={15} /> {loading ? 'Memuat...' : 'Muat Ulang'}
        </button>
      </div>

      <div className="stock-summary">
        <article className="kpi-card"><span className="kpi-card-label">Transaksi Tercatat</span><strong className="kpi-card-value">{integer.format(sales.filter(sale => sale.status === 'completed').length)}</strong><span className="kpi-card-note">Riwayat terbaru</span></article>
        <article className="kpi-card"><span className="kpi-card-label">Total Nilai Penjualan</span><strong className="kpi-card-value">{money.format(sales.filter(sale => sale.status === 'completed').reduce((sum, sale) => sum + Number(sale.total_amount || 0), 0))}</strong><span className="kpi-card-note">Dari transaksi yang dimuat</span></article>
      </div>

      <div className="stock-tabs" role="tablist" aria-label="Bagian penjualan">
        <button type="button" role="tab" aria-selected={tab === 'record'} className={tab === 'record' ? 'stock-tab stock-tab--active' : 'stock-tab'} onClick={() => setTab('record')}><ShoppingCart size={16} /> Catat Penjualan</button>
        <button type="button" role="tab" aria-selected={tab === 'history'} className={tab === 'history' ? 'stock-tab stock-tab--active' : 'stock-tab'} onClick={() => setTab('history')}><ClipboardList size={16} /> Riwayat Penjualan</button>
      </div>

      {notice && <div className={notice.type === 'error' ? 'stock-notice stock-notice--error' : 'stock-notice stock-notice--success'} role="status">
        {notice.type === 'error' ? <AlertCircle size={17} /> : <CheckCircle2 size={17} />}
        <span>{notice.text}</span><button type="button" onClick={() => setNotice(null)} aria-label="Tutup pemberitahuan">×</button>
      </div>}

      {tab === 'record' && <article className="dashboard-panel">
        <header className="dashboard-panel-header"><div><h3 className="dashboard-panel-title">Transaksi Penjualan Baru</h3><p className="dashboard-panel-subtitle">Pilih produk dari stok tersedia. Harga jual mengikuti harga produk yang telah disetujui.</p></div></header>
        <form className="stock-form" onSubmit={submitSale}>
          <label className="stock-field stock-field--wide"><span>Produk *</span>
            <select required value={productId} onChange={e => setProductId(e.target.value)} disabled={loading}>
              <option value="">Pilih produk yang akan dijual</option>
              {stockRows.filter(p => p.stock > 0).map(p => <option key={p.id} value={p.id}>{p.product_name} — stok {integer.format(p.stock)} — {money.format(Number(p.consumer_price || 0))}</option>)}
            </select>
            {stockRows.length > 0 && stockRows.every(p => p.stock <= 0) && <small>Tidak ada stok tersedia untuk dijual.</small>}
          </label>
          {selected && <div className="stock-product-hint stock-field--wide">
            <strong>{selected.product_name}</strong> · Mitra: {partnerNames.get(selected.partner_id) ?? '—'}<br />
            Harga jual: <strong>{money.format(Number(selected.consumer_price || 0))}</strong> · Stok tersedia: <strong>{integer.format(selected.stock)} unit</strong>
          </div>}
          <label className="stock-field"><span>Jumlah Terjual *</span><input type="number" required min="1" max={selected?.stock ?? undefined} step="1" value={quantity} onChange={e => setQuantity(e.target.value)} /></label>
          <label className="stock-field"><span>Metode Pembayaran *</span><select required value={paymentMethod} onChange={e => setPaymentMethod(e.target.value)}><option value="cash">Tunai</option><option value="transfer">Transfer</option><option value="qris">QRIS</option><option value="other">Lainnya</option></select></label>
          <label className="stock-field stock-field--wide"><span>Catatan</span><textarea rows={3} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Catatan transaksi (opsional)" /></label>
          <div className="stock-product-hint stock-field--wide"><span>Perkiraan total penjualan</span><br /><strong>{money.format(subtotal)}</strong></div>
          <div className="stock-form-actions stock-field--wide"><button type="submit" className="module-placeholder-btn" disabled={saving || loading || !selected || selected.stock <= 0}>{saving ? 'Menyimpan...' : 'Simpan Penjualan'}</button></div>
        </form>
      </article>}

      {tab === 'history' && <article className="dashboard-panel">
        <header className="dashboard-panel-header"><div><h3 className="dashboard-panel-title">Riwayat Transaksi</h3><p className="dashboard-panel-subtitle">Maksimal 100 transaksi terbaru.</p></div></header>
        {loading ? <div className="empty-state">Memuat riwayat penjualan...</div> : sales.length === 0 ? <div className="empty-state"><ClipboardList size={24} className="empty-state-icon" /><p className="empty-state-title">Belum ada penjualan</p><p className="empty-state-desc">Transaksi yang dicatat akan tampil di sini.</p></div> : <div className="table-scroll"><table className="dashboard-table stock-table"><thead><tr><th>No. Invoice</th><th>Tanggal</th><th>Rincian Produk</th><th>Metode</th><th className="text-right">Total</th><th>Status</th><th>Aksi</th></tr></thead><tbody>
          {sales.map(sale => {
            const lines = itemsBySale.get(sale.id) ?? [];
            return <tr key={sale.id}><td className="table-cell-primary">{sale.invoice_number}</td><td>{new Date(sale.sale_date).toLocaleString('id-ID')}</td><td>{lines.length ? lines.map(line => {
              const product = products.find(p => p.id === line.product_id);
              return `${product?.product_name ?? 'Produk'} × ${integer.format(line.quantity)}`;
            }).join(', ') : '—'}</td><td>{sale.payment_method ?? '—'}</td><td>{sale.status === 'voided' ? 'Dibatalkan' : 'Selesai'}</td><td className="text-right tabular-nums">{money.format(Number(sale.total_amount || 0))}</td><td><div style={{display:'flex',gap:6,flexWrap:'wrap'}}><button type="button" className="admin-refresh-btn" onClick={() => printSale(sale)}>Cetak Nota</button>{sale.status === 'completed' && <button type="button" className="admin-refresh-btn" onClick={() => void correctSale(sale)} disabled={saving}>Koreksi</button>}</div></td></tr>;
          })}
        </tbody></table></div>}
      </article>}
    </section>
  );
}
