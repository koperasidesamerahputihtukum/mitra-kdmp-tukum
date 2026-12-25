import { useCallback, useEffect, useMemo, useState } from 'react';
import { LogOut, RefreshCw, Wallet, ShoppingBag, Printer, AlertCircle } from 'lucide-react';
import { APP_INFO } from '../config/navigation';
import { supabase } from '../lib/supabase';
import type { AuthenticatedUser } from '../types/app';
import type { UmkmPartner } from '../types/mitra';

interface Props { user: AuthenticatedUser; onLogout: () => Promise<void>; isLoggingOut: boolean; }
interface Item { id: string; sale_id: string; product_id: string; quantity: number; base_price: number; subtotal: number; }
interface Sale { id: string; invoice_number: string; sale_date: string; }
interface Product { id: string; product_name: string; status: string; base_price: number; consumer_price: number; }
interface Payment { id: string; payment_number: string; payment_date: string; total_amount: number; payment_method: string | null; status: string; reference_number?: string | null; }
const money = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const count = new Intl.NumberFormat('id-ID');

export function MitraShellPage({ user, onLogout, isLoggingOut }: Props) {
  const [partner, setPartner] = useState<UmkmPartner | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    if (!supabase) { setError('Koneksi Supabase belum tersedia.'); setLoading(false); return; }
    setLoading(true); setError('');
    const partnerResult = await supabase.from('umkm_partners').select('*').eq('user_id', user.id).maybeSingle();
    if (partnerResult.error || !partnerResult.data) {
      setError(partnerResult.error?.message ?? 'Profil mitra untuk akun ini belum ditemukan.');
      setLoading(false); return;
    }
    const current = partnerResult.data as UmkmPartner;
    setPartner(current);
    const [itemResult, saleResult, productResult, paymentResult] = await Promise.all([
      supabase.from('sale_items').select('id, sale_id, product_id, quantity, base_price, subtotal').eq('partner_id', current.id),
      supabase.from('sales').select('id, invoice_number, sale_date').order('sale_date', { ascending: false }),
      supabase.from('products').select('id, product_name, status, base_price, consumer_price').eq('partner_id', current.id).order('product_name'),
      supabase.from('partner_payments').select('id, payment_number, payment_date, total_amount, payment_method, status, reference_number').eq('partner_id', current.id).order('payment_date', { ascending: false }),
    ]);
    const errors = [itemResult.error, saleResult.error, productResult.error, paymentResult.error].filter(Boolean).map(e => e!.message);
    if (errors.length) setError(errors.join(' · '));
    setItems((itemResult.data ?? []) as Item[]);
    setSales((saleResult.data ?? []) as Sale[]);
    setProducts((productResult.data ?? []) as Product[]);
    setPayments((paymentResult.data ?? []) as Payment[]);
    setLoading(false);
  }, [user.id]);
  useEffect(() => { void loadData(); }, [loadData]);

  const saleMap = useMemo(() => new Map(sales.map(s => [s.id, s])), [sales]);
  const productMap = useMemo(() => new Map(products.map(p => [p.id, p.product_name])), [products]);
  const earned = items.reduce((sum, item) => sum + Number(item.base_price || 0) * Number(item.quantity || 0), 0);
  const paid = payments.filter(p => p.status === 'approved').reduce((sum, p) => sum + Number(p.total_amount || 0), 0);
  const totalSales = items.reduce((sum, item) => sum + Number(item.subtotal || 0), 0);
  const units = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const balance = earned - paid;
  const printReport = () => window.print();

  return <div className="session-page">
    <header className="session-topbar"><div className="session-topbar-inner">
      <div className="setup-brand"><img src={APP_INFO.logoPath} alt={`Logo ${APP_INFO.organization}`} className="setup-brand-logo" referrerPolicy="no-referrer"/><span>{APP_INFO.name}</span></div>
      <span className="setup-stage-label">Dashboard Mitra UMKM</span>
    </div></header>
    <main className="session-main mitra-dashboard">
      <section className="stock-module">
        <div className="stock-heading"><div><p className="login-card-kicker">Informasi Mitra · Hanya Lihat</p><h1 className="stock-page-title">{partner?.business_name ?? 'Dashboard Mitra'}</h1><p className="stock-page-desc">{partner ? `Pemilik: ${partner.owner_name} · Status: ${partner.status}` : 'Ringkasan penjualan dan pembayaran usaha Anda.'}</p></div>
          <div className="mitra-heading-actions"><button type="button" className="admin-refresh-btn" onClick={printReport}><Printer size={15}/> Cetak / Simpan PDF</button><button type="button" className="admin-refresh-btn" onClick={() => void loadData()} disabled={loading}><RefreshCw size={15}/> {loading ? 'Memuat...' : 'Muat Ulang'}</button></div>
        </div>
        {error && <div className="stock-notice stock-notice--error" role="alert"><AlertCircle size={17}/><span>{error}</span></div>}
        <div className="stock-summary">
          <article className="kpi-card"><span className="kpi-card-label">Total Nilai Penjualan</span><strong className="kpi-card-value">{money.format(totalSales)}</strong><span className="kpi-card-note">Nilai produk terjual</span></article>
          <article className="kpi-card"><span className="kpi-card-label">Produk Terjual</span><strong className="kpi-card-value">{count.format(units)} unit</strong><span className="kpi-card-note">Jumlah seluruh produk terjual</span></article>
          <article className="kpi-card"><span className="kpi-card-label">Hak Pendapatan</span><strong className="kpi-card-value">{money.format(earned)}</strong><span className="kpi-card-note">Berdasarkan harga dasar produk</span></article>
          <article className="kpi-card"><span className="kpi-card-label">Sudah Dibayarkan</span><strong className="kpi-card-value">{money.format(paid)}</strong><span className="kpi-card-note">Pembayaran disahkan</span></article>
          <article className="kpi-card"><span className="kpi-card-label">Sisa Hak Pendapatan</span><strong className="kpi-card-value">{money.format(balance)}</strong><span className="kpi-card-note">Hak pendapatan dikurangi pembayaran</span></article>
        </div>
        <article className="dashboard-panel"><header className="dashboard-panel-header"><div><h2 className="dashboard-panel-title">Informasi Usaha</h2><p className="dashboard-panel-subtitle">Data profil usaha yang tercatat di koperasi.</p></div></header>
          {partner ? <div className="session-detail-list"><div className="session-detail-row"><span className="session-detail-label">Nama Usaha</span><span className="session-detail-value">{partner.business_name}</span></div><div className="session-detail-row"><span className="session-detail-label">Pemilik</span><span className="session-detail-value">{partner.owner_name}</span></div><div className="session-detail-row"><span className="session-detail-label">Jenis Usaha</span><span className="session-detail-value">{partner.business_type ?? '—'}</span></div><div className="session-detail-row"><span className="session-detail-label">Alamat</span><span className="session-detail-value">{partner.address ?? '—'}</span></div><div className="session-detail-row"><span className="session-detail-label">Email Akun</span><span className="session-detail-value">{user.email}</span></div></div> : <div className="empty-state">Memuat profil...</div>}
        </article>
        <article className="dashboard-panel"><header className="dashboard-panel-header"><div><h2 className="dashboard-panel-title">Daftar Produk</h2><p className="dashboard-panel-subtitle">Produk milik Anda yang terdaftar pada koperasi.</p></div></header>
          {loading ? <div className="empty-state">Memuat produk...</div> : products.length === 0 ? <div className="empty-state">Belum ada produk terdaftar.</div> : <div className="table-scroll"><table className="dashboard-table stock-table"><thead><tr><th>Produk</th><th>Status</th><th className="text-right">Harga Dasar</th><th className="text-right">Harga Jual</th></tr></thead><tbody>{products.map(p => <tr key={p.id}><td className="table-cell-primary">{p.product_name}</td><td>{p.status}</td><td className="text-right">{money.format(Number(p.base_price))}</td><td className="text-right">{money.format(Number(p.consumer_price))}</td></tr>)}</tbody></table></div>}
        </article>
        <article className="dashboard-panel"><header className="dashboard-panel-header"><div><h2 className="dashboard-panel-title">Rincian Produk Terjual</h2><p className="dashboard-panel-subtitle">Catatan penjualan produk titipan Anda.</p></div></header>
          {loading ? <div className="empty-state">Memuat penjualan...</div> : items.length === 0 ? <div className="empty-state"><ShoppingBag size={22}/><p>Belum ada produk terjual.</p></div> : <div className="table-scroll"><table className="dashboard-table stock-table"><thead><tr><th>Tanggal</th><th>Nomor Transaksi</th><th>Produk</th><th className="text-right">Jumlah</th><th className="text-right">Hak Pendapatan</th></tr></thead><tbody>{items.slice().sort((a,b)=>(saleMap.get(b.sale_id)?.sale_date ?? '').localeCompare(saleMap.get(a.sale_id)?.sale_date ?? '')).map(item => {const sale=saleMap.get(item.sale_id);return <tr key={item.id}><td>{sale?.sale_date ? new Date(sale.sale_date).toLocaleDateString('id-ID') : '—'}</td><td className="table-cell-primary">{sale?.invoice_number ?? '—'}</td><td>{productMap.get(item.product_id) ?? 'Produk'}</td><td className="text-right">{count.format(item.quantity)}</td><td className="text-right">{money.format(Number(item.base_price)*Number(item.quantity))}</td></tr>;})}</tbody></table></div>}
        </article>
        <article className="dashboard-panel"><header className="dashboard-panel-header"><div><h2 className="dashboard-panel-title">Riwayat Pembayaran</h2><p className="dashboard-panel-subtitle">Daftar pembayaran hak pendapatan yang diproses koperasi.</p></div></header>
          {loading ? <div className="empty-state">Memuat pembayaran...</div> : payments.length === 0 ? <div className="empty-state"><Wallet size={22}/><p>Belum ada pembayaran tercatat.</p></div> : <div className="table-scroll"><table className="dashboard-table stock-table"><thead><tr><th>Tanggal</th><th>Nomor Pembayaran</th><th>Metode</th><th>Status</th><th className="text-right">Jumlah</th></tr></thead><tbody>{payments.map(p => <tr key={p.id}><td>{new Date(p.payment_date).toLocaleDateString('id-ID')}</td><td className="table-cell-primary">{p.payment_number}</td><td>{p.payment_method ?? '—'}</td><td>{p.status === 'approved' ? 'Disahkan' : p.status === 'pending' ? 'Menunggu' : 'Ditolak'}</td><td className="text-right">{money.format(Number(p.total_amount))}</td></tr>)}</tbody></table></div>}
        </article>
        <p className="stock-page-desc">Informasi ini hanya menampilkan data usaha yang terhubung dengan akun mitra Anda. Jika ada perbedaan catatan, silakan hubungi petugas KDMP Tukum.</p>
      </section>
      <button type="button" className="session-logout-btn" onClick={onLogout} disabled={isLoggingOut}><LogOut size={16}/><span>{isLoggingOut ? 'Keluar...' : 'Keluar'}</span></button>
    </main>
    <style>{`.mitra-dashboard{width:100%;max-width:1180px;margin:0 auto;padding:28px 24px 40px;display:flex;flex-direction:column;gap:22px}
.mitra-dashboard .stock-module{gap:22px}
.mitra-dashboard .stock-heading{align-items:flex-start}
.mitra-dashboard .stock-summary{grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
.mitra-dashboard .kpi-card{min-height:126px;justify-content:space-between}
.mitra-dashboard .dashboard-panel{overflow:hidden}
.mitra-dashboard .session-detail-list{padding:4px 20px 14px}
.mitra-dashboard .session-detail-row{display:grid;grid-template-columns:minmax(130px,.7fr) minmax(0,1.3fr);gap:16px}
.mitra-dashboard .session-detail-value{text-align:right;overflow-wrap:anywhere}
.mitra-dashboard .stock-table{min-width:680px}
.mitra-dashboard .mitra-heading-actions{display:flex;gap:8px;flex-wrap:wrap}
@media(max-width:800px){.mitra-dashboard .stock-summary{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:600px){.mitra-dashboard{padding:18px 14px 28px;gap:16px}.mitra-dashboard .stock-heading{flex-direction:column;align-items:stretch}.mitra-dashboard .mitra-heading-actions{width:100%}.mitra-dashboard .mitra-heading-actions button{flex:1;justify-content:center}.mitra-dashboard .stock-summary{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.mitra-dashboard .kpi-card{min-height:112px;padding:14px}.mitra-dashboard .kpi-card-value{font-size:1.08rem}.mitra-dashboard .kpi-card-label{font-size:12px}.mitra-dashboard .session-detail-list{padding:2px 14px 12px}.mitra-dashboard .session-detail-row{grid-template-columns:1fr;gap:2px;padding:10px 0}.mitra-dashboard .session-detail-value{text-align:left}.mitra-dashboard .dashboard-panel-header{padding:16px}}
@media print{.session-topbar,.session-logout-btn,.admin-refresh-btn{display:none!important}.session-page,.session-main,.mitra-dashboard{background:white!important;padding:0!important;max-width:none!important}.dashboard-panel,.kpi-card{break-inside:avoid;box-shadow:none!important}body{background:white!important}}`}</style>
  </div>;
}
