import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Download, FileText, RefreshCw, Wallet, TrendingUp, ShoppingCart, Boxes } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { fetchActiveProductPartners, fetchProducts } from '../lib/products';
import type { UmkmPartner } from '../types/mitra';
import type { ProductRecord } from '../types/product';

interface Sale { id: string; invoice_number: string; sale_date: string; payment_method: string | null; total_amount: number; }
interface SaleItem { id: string; sale_id: string; product_id: string; partner_id: string; quantity: number; base_price: number; margin_amount: number; selling_price: number; subtotal: number; }
interface ReceiptItem { product_id: string; accepted_quantity: number; }
interface Payment { id: string; partner_id: string; payment_number: string; payment_date: string; total_amount: number; payment_method: string | null; status: string; }
const money = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const number = new Intl.NumberFormat('id-ID');
const dateValue = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const today = dateValue(new Date());
const monthStart = today.slice(0, 8) + '01';

export function AdminReportsPage() {
  const [startDate, setStartDate] = useState(monthStart);
  const [endDate, setEndDate] = useState(today);
  const [sales, setSales] = useState<Sale[]>([]);
  const [items, setItems] = useState<SaleItem[]>([]);
  const [receipts, setReceipts] = useState<ReceiptItem[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [partners, setPartners] = useState<UmkmPartner[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    if (!supabase) { setError('Koneksi Supabase belum tersedia.'); setLoading(false); return; }
    setLoading(true); setError('');
    const [saleResult, itemResult, receiptResult, paymentResult, partnerResult, productResult] = await Promise.all([
      supabase.from('sales').select('id, invoice_number, sale_date, payment_method, total_amount').order('sale_date', { ascending: false }),
      supabase.from('sale_items').select('id, sale_id, product_id, partner_id, quantity, base_price, margin_amount, selling_price, subtotal'),
      supabase.from('stock_receipt_items').select('product_id, accepted_quantity'),
      supabase.from('partner_payments').select('id, partner_id, payment_number, payment_date, total_amount, payment_method, status').order('payment_date', { ascending: false }),
      fetchActiveProductPartners(),
      fetchProducts(),
    ]);
    const problems = [saleResult.error, itemResult.error, receiptResult.error, paymentResult.error].filter(Boolean).map(e => e!.message);
    if (problems.length) setError(problems.join(' · '));
    setSales((saleResult.data ?? []) as Sale[]);
    setItems((itemResult.data ?? []) as SaleItem[]);
    setReceipts((receiptResult.data ?? []) as ReceiptItem[]);
    setPayments((paymentResult.data ?? []) as Payment[]);
    if (partnerResult.ok) setPartners(partnerResult.data); else setError(partnerResult.message);
    if (productResult.ok) setProducts(productResult.data); else setError(productResult.message);
    setLoading(false);
  }, []);
  useEffect(() => { void loadData(); }, [loadData]);

  const validRange = startDate <= endDate;
  const filteredSales = useMemo(() => sales.filter(s => {
    const day = s.sale_date.slice(0, 10);
    return validRange && day >= startDate && day <= endDate;
  }), [sales, startDate, endDate, validRange]);
  const filteredSaleIds = useMemo(() => new Set(filteredSales.map(s => s.id)), [filteredSales]);
  const filteredItems = useMemo(() => items.filter(item => filteredSaleIds.has(item.sale_id)), [items, filteredSaleIds]);
  const filteredPayments = useMemo(() => payments.filter(p => {
    const day = p.payment_date.slice(0, 10);
    return validRange && day >= startDate && day <= endDate;
  }), [payments, startDate, endDate, validRange]);

  const totals = useMemo(() => ({
    sales: filteredItems.reduce((sum, x) => sum + Number(x.subtotal || 0), 0),
    partnerIncome: filteredItems.reduce((sum, x) => sum + Number(x.base_price || 0) * Number(x.quantity || 0), 0),
    margin: filteredItems.reduce((sum, x) => sum + Number(x.margin_amount || 0) * Number(x.quantity || 0), 0),
    units: filteredItems.reduce((sum, x) => sum + Number(x.quantity || 0), 0),
    paid: filteredPayments.filter(p => p.status === 'approved').reduce((sum, p) => sum + Number(p.total_amount || 0), 0),
  }), [filteredItems, filteredPayments]);
  const partnerRows = useMemo(() => partners.map(partner => {
    const ownItems = filteredItems.filter(item => item.partner_id === partner.id);
    const earned = ownItems.reduce((sum, item) => sum + Number(item.base_price || 0) * Number(item.quantity || 0), 0);
    const paid = filteredPayments.filter(p => p.partner_id === partner.id && p.status === 'approved').reduce((sum, p) => sum + Number(p.total_amount || 0), 0);
    return { partner, units: ownItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0), sales: ownItems.reduce((sum, item) => sum + Number(item.subtotal || 0), 0), earned, paid, remaining: earned - paid };
  }).filter(row => row.units || row.paid).sort((a,b) => b.earned-a.earned), [partners, filteredItems, filteredPayments]);
  const stockRows = useMemo(() => products.filter(p => p.status === 'approved').map(product => {
    const accepted = receipts.filter(r => r.product_id === product.id).reduce((sum, r) => sum + Number(r.accepted_quantity || 0), 0);
    const sold = items.filter(i => i.product_id === product.id).reduce((sum, i) => sum + Number(i.quantity || 0), 0);
    return { product, accepted, sold, available: Math.max(0, accepted - sold) };
  }).sort((a,b) => a.product.product_name.localeCompare(b.product.product_name, 'id')), [products, receipts, items]);
  const partnerName = (id: string) => partners.find(p => p.id === id)?.business_name ?? 'Mitra';
  const productName = (id: string) => products.find(p => p.id === id)?.product_name ?? 'Produk';
  const saleById = useMemo(() => new Map(sales.map(s => [s.id, s])), [sales]);

  const exportCsv = () => {
    const rows = [['Tanggal', 'Invoice', 'Mitra', 'Produk', 'Jumlah', 'Nilai Penjualan', 'Hak Mitra', 'Margin KDMP']];
    filteredItems.forEach(item => {
      const sale = saleById.get(item.sale_id);
      rows.push([sale?.sale_date.slice(0,10) ?? '', sale?.invoice_number ?? '', partnerName(item.partner_id), productName(item.product_id), String(item.quantity), String(item.subtotal), String(Number(item.base_price) * Number(item.quantity)), String(Number(item.margin_amount) * Number(item.quantity))]);
    });
    const csv = rows.map(row => row.map(value => '"' + String(value).replaceAll('"', '""') + '"').join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a'); link.href = url; link.download = `laporan-penjualan-${startDate}-${endDate}.csv`; link.click(); URL.revokeObjectURL(url);
  };

  return <section className="stock-module">
    <div className="stock-heading"><div><h2 className="stock-page-title">Laporan KDMP</h2><p className="stock-page-desc">Rekap kinerja penjualan, hak pendapatan mitra, margin koperasi, pembayaran, dan posisi stok.</p></div>
      <button type="button" className="admin-refresh-btn" onClick={() => void loadData()} disabled={loading}><RefreshCw size={15}/> {loading ? 'Memuat...' : 'Muat Ulang'}</button>
    </div>
    {error && <div className="stock-notice stock-notice--error" role="alert"><AlertCircle size={17}/><span>{error}</span></div>}
    <article className="dashboard-panel">
      <header className="dashboard-panel-header"><div><h3 className="dashboard-panel-title">Periode Laporan</h3><p className="dashboard-panel-subtitle">Tanggal berlaku untuk penjualan dan pembayaran. Posisi stok menampilkan kondisi saat ini.</p></div></header>
      <div className="stock-form">
        <label className="stock-field"><span>Dari Tanggal</span><input type="date" value={startDate} max={endDate} onChange={e => setStartDate(e.target.value)}/></label>
        <label className="stock-field"><span>Sampai Tanggal</span><input type="date" value={endDate} min={startDate} max={today} onChange={e => setEndDate(e.target.value)}/></label>
        <div className="stock-form-actions"><button type="button" className="module-placeholder-btn" onClick={exportCsv} disabled={loading || filteredItems.length === 0}><Download size={16}/> Ekspor Penjualan CSV</button></div>
      </div>
      {!validRange && <p className="stock-notice stock-notice--error">Rentang tanggal tidak valid.</p>}
    </article>
    <div className="stock-summary">
      <article className="kpi-card"><span className="kpi-card-label">Nilai Penjualan</span><strong className="kpi-card-value">{money.format(totals.sales)}</strong><span className="kpi-card-note">{number.format(filteredSales.length)} transaksi pada periode ini</span></article>
      <article className="kpi-card"><span className="kpi-card-label">Hak Pendapatan Mitra</span><strong className="kpi-card-value">{money.format(totals.partnerIncome)}</strong><span className="kpi-card-note">Berdasarkan harga dasar produk</span></article>
      <article className="kpi-card"><span className="kpi-card-label">Margin Koperasi</span><strong className="kpi-card-value">{money.format(totals.margin)}</strong><span className="kpi-card-note">Akumulasi margin penjualan</span></article>
      <article className="kpi-card"><span className="kpi-card-label">Pembayaran Disahkan</span><strong className="kpi-card-value">{money.format(totals.paid)}</strong><span className="kpi-card-note">Pembayaran mitra pada periode ini</span></article>
      <article className="kpi-card"><span className="kpi-card-label">Unit Terjual</span><strong className="kpi-card-value">{number.format(totals.units)} unit</strong><span className="kpi-card-note">Total kuantitas produk terjual</span></article>
    </div>
    <article className="dashboard-panel">
      <header className="dashboard-panel-header"><div><h3 className="dashboard-panel-title">Rekap per Mitra</h3><p className="dashboard-panel-subtitle">Hak mitra dikurangi pembayaran yang disahkan dalam periode terpilih.</p></div></header>
      {loading ? <div className="empty-state">Memuat rekap mitra...</div> : partnerRows.length === 0 ? <div className="empty-state"><Wallet size={24}/><p className="empty-state-title">Belum ada data pada periode ini</p></div> :
      <div className="table-scroll"><table className="dashboard-table stock-table"><thead><tr><th>Mitra UMKM</th><th className="text-right">Unit</th><th className="text-right">Penjualan</th><th className="text-right">Hak Mitra</th><th className="text-right">Dibayar</th><th className="text-right">Selisih Periode</th></tr></thead><tbody>
        {partnerRows.map(row => <tr key={row.partner.id}><td className="table-cell-primary">{row.partner.business_name}<br/><small>{row.partner.owner_name}</small></td><td className="text-right">{number.format(row.units)}</td><td className="text-right">{money.format(row.sales)}</td><td className="text-right">{money.format(row.earned)}</td><td className="text-right">{money.format(row.paid)}</td><td className="text-right"><strong>{money.format(row.remaining)}</strong></td></tr>)}
      </tbody></table></div>}
    </article>
    <article className="dashboard-panel">
      <header className="dashboard-panel-header"><div><h3 className="dashboard-panel-title">Rincian Penjualan</h3><p className="dashboard-panel-subtitle">Data transaksi sesuai periode yang dipilih.</p></div></header>
      {loading ? <div className="empty-state">Memuat transaksi...</div> : filteredItems.length === 0 ? <div className="empty-state"><ShoppingCart size={24}/><p className="empty-state-title">Belum ada penjualan pada periode ini</p></div> :
      <div className="table-scroll"><table className="dashboard-table stock-table"><thead><tr><th>Tanggal</th><th>Invoice</th><th>Produk</th><th>Mitra</th><th className="text-right">Jumlah</th><th className="text-right">Nilai Jual</th><th className="text-right">Hak Mitra</th><th className="text-right">Margin</th></tr></thead><tbody>
        {filteredItems.slice().sort((a,b) => (saleById.get(b.sale_id)?.sale_date ?? '').localeCompare(saleById.get(a.sale_id)?.sale_date ?? '')).map(item => { const sale = saleById.get(item.sale_id); return <tr key={item.id}><td>{sale?.sale_date ? new Date(sale.sale_date).toLocaleDateString('id-ID') : '—'}</td><td className="table-cell-primary">{sale?.invoice_number ?? '—'}</td><td>{productName(item.product_id)}</td><td>{partnerName(item.partner_id)}</td><td className="text-right">{number.format(item.quantity)}</td><td className="text-right">{money.format(Number(item.subtotal || 0))}</td><td className="text-right">{money.format(Number(item.base_price || 0) * Number(item.quantity || 0))}</td><td className="text-right">{money.format(Number(item.margin_amount || 0) * Number(item.quantity || 0))}</td></tr>; })}
      </tbody></table></div>}
    </article>
    <article className="dashboard-panel">
      <header className="dashboard-panel-header"><div><h3 className="dashboard-panel-title">Posisi Stok Saat Ini</h3><p className="dashboard-panel-subtitle">Stok masuk diterima dikurangi seluruh jumlah yang sudah terjual.</p></div></header>
      {loading ? <div className="empty-state">Memuat stok...</div> : stockRows.length === 0 ? <div className="empty-state"><Boxes size={24}/><p className="empty-state-title">Belum ada produk disetujui</p></div> :
      <div className="table-scroll"><table className="dashboard-table stock-table"><thead><tr><th>Produk</th><th>Mitra</th><th className="text-right">Diterima</th><th className="text-right">Terjual</th><th className="text-right">Tersedia</th></tr></thead><tbody>
        {stockRows.map(row => <tr key={row.product.id}><td className="table-cell-primary">{row.product.product_name}</td><td>{partnerName(row.product.partner_id)}</td><td className="text-right">{number.format(row.accepted)}</td><td className="text-right">{number.format(row.sold)}</td><td className="text-right"><strong>{number.format(row.available)}</strong></td></tr>)}
      </tbody></table></div>}
    </article>
    <p className="stock-page-desc"><FileText size={14} style={{display:'inline',verticalAlign:'middle'}}/> Catatan: “Selisih Periode” adalah hak mitra dari penjualan pada periode terpilih dikurangi pembayaran disahkan pada periode terpilih, bukan saldo utang keseluruhan.</p>
  </section>;
}
