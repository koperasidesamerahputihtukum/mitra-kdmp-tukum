import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, RefreshCw, Wallet, TrendingUp, ShoppingBag } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { fetchAllPartners, fetchProducts } from '../lib/products';
import type { UmkmPartner } from '../types/mitra';
import type { ProductRecord } from '../types/product';

interface Item { id: string; sale_id: string; product_id: string; partner_id: string; quantity: number; base_price: number; margin_amount: number; selling_price: number; subtotal: number; }
interface Sale { id: string; invoice_number: string; sale_date: string; status: 'completed' | 'voided'; }
const money = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const number = new Intl.NumberFormat('id-ID');

export function AdminIncomePage() {
  const [items, setItems] = useState<Item[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [partners, setPartners] = useState<UmkmPartner[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    if (!supabase) { setError('Koneksi Supabase belum tersedia.'); setLoading(false); return; }
    setLoading(true); setError('');
    const [itemResult, saleResult, partnerResult, productResult] = await Promise.all([
      supabase.from('sale_items').select('id, sale_id, product_id, partner_id, quantity, base_price, margin_amount, selling_price, subtotal'),
      supabase.from('sales').select('id, invoice_number, sale_date, status').order('sale_date', { ascending: false }),
      fetchAllPartners(),
      fetchProducts(),
    ]);
    const failures = [itemResult.error, saleResult.error].filter(Boolean);
    if (failures.length) setError(failures.map(e => e?.message).join(' · '));
    else { setItems((itemResult.data ?? []) as Item[]); setSales((saleResult.data ?? []) as Sale[]); }
    if (partnerResult.ok) setPartners(partnerResult.data);
    else setError(partnerResult.message);
    if (productResult.ok) setProducts(productResult.data);
    else setError(productResult.message);
    setLoading(false);
  }, []);
  useEffect(() => { void loadData(); }, [loadData]);

  const activeSaleIds = new Set(sales.filter(sale => sale.status === 'completed').map(sale => sale.id));
  const activeItems = items.filter(item => activeSaleIds.has(item.sale_id));
  const rows = useMemo(() => partners.map(partner => {
    const own = activeItems.filter(item => item.partner_id === partner.id);
    const units = own.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
    const income = own.reduce((sum, item) => sum + Number(item.base_price || 0) * Number(item.quantity || 0), 0);
    const salesTotal = own.reduce((sum, item) => sum + Number(item.subtotal || 0), 0);
    const margin = own.reduce((sum, item) => sum + Number(item.margin_amount || 0) * Number(item.quantity || 0), 0);
    return { partner, own, units, income, salesTotal, margin };
  }).filter(row => row.own.length).sort((a,b) => b.income-a.income), [partners, items]);

  const totalIncome = rows.reduce((sum,row) => sum + row.income, 0);
  const totalSales = rows.reduce((sum,row) => sum + row.salesTotal, 0);
  const totalUnits = rows.reduce((sum,row) => sum + row.units, 0);
  const saleById = useMemo(() => new Map(sales.map(sale => [sale.id, sale])), [sales]);
  const productById = useMemo(() => new Map(products.map(product => [product.id, product.product_name])), [products]);

  return <section className="stock-module">
    <div className="stock-heading"><div><h2 className="stock-page-title">Pendapatan Mitra</h2><p className="stock-page-desc">Rekap hak pendapatan mitra dari barang titipan yang sudah terjual.</p></div>
      <button type="button" className="admin-refresh-btn" onClick={() => void loadData()} disabled={loading}><RefreshCw size={15}/> {loading ? 'Memuat...' : 'Muat Ulang'}</button>
    </div>
    {error && <div className="stock-notice stock-notice--error" role="alert"><AlertCircle size={17}/><span>{error}</span></div>}
    <div className="stock-summary">
      <article className="kpi-card"><span className="kpi-card-label">Total Hak Pendapatan Mitra</span><strong className="kpi-card-value">{money.format(totalIncome)}</strong><span className="kpi-card-note">Akumulasi harga dasar barang terjual</span></article>
      <article className="kpi-card"><span className="kpi-card-label">Total Nilai Penjualan</span><strong className="kpi-card-value">{money.format(totalSales)}</strong><span className="kpi-card-note">Nilai penjualan ke pelanggan</span></article>
      <article className="kpi-card"><span className="kpi-card-label">Barang Terjual</span><strong className="kpi-card-value">{number.format(totalUnits)} unit</strong><span className="kpi-card-note">Dari seluruh mitra</span></article>
    </div>
    <article className="dashboard-panel">
      <header className="dashboard-panel-header"><div><h3 className="dashboard-panel-title">Rekap Pendapatan per Mitra</h3><p className="dashboard-panel-subtitle">Pendapatan dihitung dari harga dasar produk dikalikan jumlah yang terjual.</p></div></header>
      {loading ? <div className="empty-state">Memuat pendapatan mitra...</div> : rows.length === 0 ? <div className="empty-state"><Wallet size={24} className="empty-state-icon"/><p className="empty-state-title">Belum ada pendapatan</p><p className="empty-state-desc">Pendapatan akan muncul setelah transaksi penjualan dicatat.</p></div> :
      <div className="table-scroll"><table className="dashboard-table stock-table"><thead><tr><th>Mitra UMKM</th><th className="text-right">Unit Terjual</th><th className="text-right">Nilai Penjualan</th><th className="text-right">Hak Mitra</th><th className="text-right">Margin KDMP</th></tr></thead><tbody>
        {rows.map(row => <tr key={row.partner.id}><td className="table-cell-primary">{row.partner.business_name}<br/><small>{row.partner.owner_name}</small></td><td className="text-right tabular-nums">{number.format(row.units)}</td><td className="text-right tabular-nums">{money.format(row.salesTotal)}</td><td className="text-right tabular-nums"><strong>{money.format(row.income)}</strong></td><td className="text-right tabular-nums">{money.format(row.margin)}</td></tr>)}
      </tbody></table></div>}
    </article>
    <article className="dashboard-panel">
      <header className="dashboard-panel-header"><div><h3 className="dashboard-panel-title">Rincian Barang Terjual</h3><p className="dashboard-panel-subtitle">Setiap baris menunjukkan hak pendapatan mitra dari transaksi.</p></div></header>
      {loading ? <div className="empty-state">Memuat rincian...</div> : activeItems.length === 0 ? <div className="empty-state">Belum ada rincian penjualan.</div> :
      <div className="table-scroll"><table className="dashboard-table stock-table"><thead><tr><th>Tanggal</th><th>Invoice</th><th>Mitra</th><th>Produk</th><th className="text-right">Jumlah</th><th className="text-right">Harga Dasar</th><th className="text-right">Hak Mitra</th></tr></thead><tbody>
        {activeItems.slice().sort((a,b) => (saleById.get(b.sale_id)?.sale_date ?? '').localeCompare(saleById.get(a.sale_id)?.sale_date ?? '')).map(item => {
          const sale = saleById.get(item.sale_id);
          const partner = partners.find(p => p.id === item.partner_id);
          const income = Number(item.base_price || 0) * Number(item.quantity || 0);
          return <tr key={item.id}><td>{sale?.sale_date ? new Date(sale.sale_date).toLocaleDateString('id-ID') : '—'}</td><td className="table-cell-primary">{sale?.invoice_number ?? '—'}</td><td>{partner?.business_name ?? '—'}</td><td>{productById.get(item.product_id) ?? 'Produk'}</td><td className="text-right tabular-nums">{number.format(item.quantity)}</td><td className="text-right tabular-nums">{money.format(Number(item.base_price || 0))}</td><td className="text-right tabular-nums"><strong>{money.format(income)}</strong></td></tr>;
        })}
      </tbody></table></div>}
    </article>
    <p className="stock-page-desc"><TrendingUp size={14} style={{display:'inline',verticalAlign:'middle'}}/> Angka di halaman ini adalah hak pendapatan sebelum pembayaran. Status dan riwayat pembayaran akan dikelola pada menu Pembayaran Mitra.</p>
  </section>;
}
