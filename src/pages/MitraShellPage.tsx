import { useCallback, useEffect, useMemo, useState } from 'react';
import { LogOut, RefreshCw, Wallet, ShoppingBag, Printer, AlertCircle, LayoutDashboard, ClipboardList, Package, ReceiptText, UserRound, HandCoins } from 'lucide-react';
import { APP_INFO } from '../config/navigation';
import { supabase } from '../lib/supabase';
import type { AuthenticatedUser } from '../types/app';
import type { UmkmPartner } from '../types/mitra';
import { ProductApplicationsPage } from './ProductApplicationsPage';

interface Props { user: AuthenticatedUser; onLogout: () => Promise<void>; isLoggingOut: boolean; }
interface Item { id: string; sale_id: string; product_id: string; quantity: number; base_price: number; subtotal: number; }
interface Sale { id: string; invoice_number: string; sale_date: string; status: 'completed' | 'voided'; }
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
  const [activeMenu, setActiveMenu] = useState<'beranda' | 'pengajuan' | 'produk' | 'penjualan' | 'pendapatan' | 'profil'>('beranda');
  const [editingProfile, setEditingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({business_name:'',owner_name:'',phone:'',business_type:'',address:''});
  const [profileNotice, setProfileNotice] = useState('');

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
    setProfileForm({business_name:current.business_name,owner_name:current.owner_name,phone:current.phone??'',business_type:current.business_type??'',address:current.address??''});
    const [itemResult, saleResult, productResult, paymentResult] = await Promise.all([
      supabase.from('sale_items').select('id, sale_id, product_id, quantity, base_price, subtotal').eq('partner_id', current.id),
      supabase.from('sales').select('id, invoice_number, sale_date, status').order('sale_date', { ascending: false }),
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
  const activeItems = items.filter(item => saleMap.get(item.sale_id)?.status === 'completed');
  const earned = activeItems.reduce((sum, item) => sum + Number(item.base_price || 0) * Number(item.quantity || 0), 0);
  const paid = payments.filter(p => p.status === 'approved').reduce((sum, p) => sum + Number(p.total_amount || 0), 0);
  const totalSales = activeItems.reduce((sum, item) => sum + Number(item.subtotal || 0), 0);
  const units = activeItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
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
          <div className="mitra-hero-illustration" aria-hidden="true"><svg viewBox="0 0 230 160" role="img" focusable="false"><defs><linearGradient id="mitraShopGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f8d987"/><stop offset="1" stop-color="#bd963b"/></linearGradient></defs><path d="M15 143 Q35 122 55 140 T95 140 T135 140 T175 140 T215 135" fill="none" stroke="url(#mitraShopGold)" stroke-width="3"/><path d="M30 143 Q45 95 62 117 Q75 91 87 130" fill="none" stroke="#71965d" stroke-width="5" stroke-linecap="round"/><path d="M42 122 Q23 106 20 121 Q32 137 48 132 M62 119 Q62 99 77 103 Q79 120 65 129" fill="#8eae72"/><path d="M178 143 Q188 104 204 116 Q217 96 224 119" fill="none" stroke="#71965d" stroke-width="5" stroke-linecap="round"/><path d="M190 121 Q176 103 169 117 Q179 132 193 130 M207 115 Q211 98 222 104 Q223 119 210 126" fill="#8eae72"/><rect x="67" y="65" width="112" height="76" rx="5" fill="#fffaf0" stroke="#9a632f" stroke-width="3"/><path d="M59 67 L72 29 Q73 25 78 25 H169 Q174 25 176 30 L188 67Z" fill="#b4232d" stroke="#8d2028" stroke-width="3"/><path d="M69 58 H181 L187 75 H63Z" fill="#fffaf0" stroke="#a56b35" stroke-width="2"/><path d="M67 59 H86 L89 74 H63Z M91 59 H110 L111 74 H88Z M114 59 H133 L133 74 H111Z M137 59 H156 L155 74 H133Z M160 59 H178 L183 74 H155Z" fill="#b4232d"/><rect x="82" y="84" width="42" height="35" rx="2" fill="#a8d7e8" stroke="#9a632f" stroke-width="3"/><path d="M103 84 V119 M82 101 H124" stroke="#fffaf0" stroke-width="3"/><rect x="139" y="82" width="25" height="59" rx="3" fill="#8c512d" stroke="#714022" stroke-width="3"/><circle cx="158" cy="112" r="2" fill="#f4d17c"/><path d="M58 143 H188" stroke="#9a632f" stroke-width="4" stroke-linecap="round"/><path d="M31 45 l4 9 9 4 -9 4 -4 9 -4 -9 -9 -4 9 -4z M197 38 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3z" fill="#d5a943"/><circle cx="47" cy="24" r="3" fill="#d5a943"/><circle cx="211" cy="74" r="3" fill="#d5a943"/></svg></div>
          <div className="mitra-heading-actions"><button type="button" className="admin-refresh-btn" onClick={printReport}><Printer size={15}/> Cetak / Simpan PDF</button><button type="button" className="admin-refresh-btn" onClick={() => void loadData()} disabled={loading}><RefreshCw size={15}/> {loading ? 'Memuat...' : 'Muat Ulang'}</button></div>
        </div>
        <nav className="mitra-menu" aria-label="Menu dashboard mitra">
          {[
            { id: 'beranda', label: 'Beranda', icon: <LayoutDashboard size={17}/> },
            { id: 'pengajuan', label: 'Pengajuan Produk', icon: <ClipboardList size={17}/> },
            { id: 'produk', label: 'Produk Saya', icon: <Package size={17}/> },
            { id: 'penjualan', label: 'Riwayat Penjualan', icon: <ReceiptText size={17}/> },
            { id: 'pendapatan', label: 'Pendapatan & Pembayaran', icon: <HandCoins size={17}/> },
            { id: 'profil', label: 'Profil Usaha', icon: <UserRound size={17}/> },
          ].map(item => <button key={item.id} type="button" className={`mitra-menu-btn ${activeMenu === item.id ? 'mitra-menu-btn--active' : ''}`} onClick={() => setActiveMenu(item.id as typeof activeMenu)}>{item.icon}<span>{item.label}</span></button>)}
        </nav>
        {error && <div className="stock-notice stock-notice--error" role="alert"><AlertCircle size={17}/><span>{error}</span></div>}
        {activeMenu === 'beranda' && <div className="stock-summary">
          <article className="kpi-card"><span className="kpi-card-label">Total Nilai Penjualan</span><strong className="kpi-card-value">{money.format(totalSales)}</strong><span className="kpi-card-note">Nilai produk terjual</span></article>
          <article className="kpi-card"><span className="kpi-card-label">Produk Terjual</span><strong className="kpi-card-value">{count.format(units)} unit</strong><span className="kpi-card-note">Jumlah seluruh produk terjual</span></article>
          <article className="kpi-card"><span className="kpi-card-label">Hak Pendapatan</span><strong className="kpi-card-value">{money.format(earned)}</strong><span className="kpi-card-note">Berdasarkan harga dasar produk</span></article>
          <article className="kpi-card"><span className="kpi-card-label">Sudah Dibayarkan</span><strong className="kpi-card-value">{money.format(paid)}</strong><span className="kpi-card-note">Pembayaran disahkan</span></article>
          <article className="kpi-card"><span className="kpi-card-label">Sisa Hak Pendapatan</span><strong className="kpi-card-value">{money.format(balance)}</strong><span className="kpi-card-note">Hak pendapatan dikurangi pembayaran</span></article>
        </div>}
        {activeMenu === 'profil' && <article className="dashboard-panel"><header className="dashboard-panel-header"><div><h2 className="dashboard-panel-title">Profil Usaha</h2><p className="dashboard-panel-subtitle">Perbarui informasi usaha dan nomor WhatsApp yang digunakan koperasi untuk menghubungi Anda.</p></div><button type="button" className="admin-refresh-btn" onClick={()=>{setProfileNotice('');setEditingProfile(v=>!v);}}>{editingProfile?'Batal':'Edit Profil'}</button></header>
          {partner ? editingProfile ? <form className="pa-form" onSubmit={async e=>{e.preventDefault();if(!supabase||!partner)return;setSavingProfile(true);setProfileNotice('');const {data,error}=await supabase.from('umkm_partners').update({business_name:profileForm.business_name.trim(),owner_name:profileForm.owner_name.trim(),phone:profileForm.phone.trim()||null,business_type:profileForm.business_type.trim()||null,address:profileForm.address.trim()||null,updated_at:new Date().toISOString()}).eq('id',partner.id).select('*').single();setSavingProfile(false);if(error){setProfileNotice(error.message);return;}setPartner(data as UmkmPartner);setEditingProfile(false);setProfileNotice('Profil usaha berhasil diperbarui.');}}>
            <div className="pa-form-grid"><label className="stock-field">Nama Usaha *<input required maxLength={150} value={profileForm.business_name} onChange={e=>setProfileForm({...profileForm,business_name:e.target.value})}/></label><label className="stock-field">Nama Pemilik *<input required maxLength={150} value={profileForm.owner_name} onChange={e=>setProfileForm({...profileForm,owner_name:e.target.value})}/></label><label className="stock-field">Nomor WhatsApp / HP<input type="tel" maxLength={25} placeholder="08xxxxxxxxxx" value={profileForm.phone} onChange={e=>setProfileForm({...profileForm,phone:e.target.value})}/></label><label className="stock-field">Jenis Usaha<input maxLength={100} value={profileForm.business_type} onChange={e=>setProfileForm({...profileForm,business_type:e.target.value})}/></label><label className="stock-field pa-wide">Alamat Usaha<textarea rows={3} value={profileForm.address} onChange={e=>setProfileForm({...profileForm,address:e.target.value})}/></label></div>
            <div className="pa-form-footer"><span>Email akun: {user.email} (perubahan email melalui pengaturan akun).</span><button type="submit" className="btn-primary" disabled={savingProfile}>{savingProfile?'Menyimpan...':'Simpan Profil'}</button></div>
          </form> : <div className="session-detail-list"><div className="session-detail-row"><span className="session-detail-label">Nama Usaha</span><span className="session-detail-value">{partner.business_name}</span></div><div className="session-detail-row"><span className="session-detail-label">Pemilik</span><span className="session-detail-value">{partner.owner_name}</span></div><div className="session-detail-row"><span className="session-detail-label">WhatsApp / HP</span><span className="session-detail-value">{partner.phone ?? '—'}</span></div><div className="session-detail-row"><span className="session-detail-label">Jenis Usaha</span><span className="session-detail-value">{partner.business_type ?? '—'}</span></div><div className="session-detail-row"><span className="session-detail-label">Alamat</span><span className="session-detail-value">{partner.address ?? '—'}</span></div><div className="session-detail-row"><span className="session-detail-label">Email Akun</span><span className="session-detail-value">{user.email}</span></div></div> : <div className="empty-state">Memuat profil...</div>}
          {profileNotice&&<p className="stock-notice stock-notice--success">{profileNotice}</p>}
        </article>}
        {activeMenu === 'produk' && <article className="dashboard-panel"><header className="dashboard-panel-header"><div><h2 className="dashboard-panel-title">Daftar Produk</h2><p className="dashboard-panel-subtitle">Produk milik Anda yang terdaftar pada koperasi.</p></div></header>
          {loading ? <div className="empty-state">Memuat produk...</div> : products.length === 0 ? <div className="empty-state">Belum ada produk terdaftar.</div> : <div className="table-scroll"><table className="dashboard-table stock-table"><thead><tr><th>Produk</th><th>Status</th><th className="text-right">Harga Dasar</th><th className="text-right">Harga Jual</th></tr></thead><tbody>{products.map(p => <tr key={p.id}><td className="table-cell-primary">{p.product_name}</td><td>{p.status}</td><td className="text-right">{money.format(Number(p.base_price))}</td><td className="text-right">{money.format(Number(p.consumer_price))}</td></tr>)}</tbody></table></div>}
        </article>}
        {activeMenu === 'pengajuan' && (partner ? <ProductApplicationsPage partnerId={partner.id} /> : null)}
        {activeMenu === 'penjualan' && <article className="dashboard-panel"><header className="dashboard-panel-header"><div><h2 className="dashboard-panel-title">Rincian Produk Terjual</h2><p className="dashboard-panel-subtitle">Catatan penjualan produk titipan Anda.</p></div></header>
          {loading ? <div className="empty-state">Memuat penjualan...</div> : activeItems.length === 0 ? <div className="empty-state"><ShoppingBag size={22}/><p>Belum ada produk terjual.</p></div> : <div className="table-scroll"><table className="dashboard-table stock-table"><thead><tr><th>Tanggal</th><th>Nomor Transaksi</th><th>Produk</th><th className="text-right">Jumlah</th><th className="text-right">Hak Pendapatan</th></tr></thead><tbody>{activeItems.slice().sort((a,b)=>(saleMap.get(b.sale_id)?.sale_date ?? '').localeCompare(saleMap.get(a.sale_id)?.sale_date ?? '')).map(item => {const sale=saleMap.get(item.sale_id);return <tr key={item.id}><td>{sale?.sale_date ? new Date(sale.sale_date).toLocaleDateString('id-ID') : '—'}</td><td className="table-cell-primary">{sale?.invoice_number ?? '—'}</td><td>{productMap.get(item.product_id) ?? 'Produk'}</td><td className="text-right">{count.format(item.quantity)}</td><td className="text-right">{money.format(Number(item.base_price)*Number(item.quantity))}</td></tr>;})}</tbody></table></div>}
        </article>}
        {activeMenu === 'pendapatan' && <><div className="stock-summary mitra-income-summary"><article className="kpi-card"><span className="kpi-card-label">Hak Pendapatan</span><strong className="kpi-card-value">{money.format(earned)}</strong><span className="kpi-card-note">Berdasarkan harga dasar produk</span></article><article className="kpi-card"><span className="kpi-card-label">Sudah Dibayarkan</span><strong className="kpi-card-value">{money.format(paid)}</strong><span className="kpi-card-note">Pembayaran disahkan</span></article><article className="kpi-card"><span className="kpi-card-label">Sisa Hak Pendapatan</span><strong className="kpi-card-value">{money.format(balance)}</strong><span className="kpi-card-note">Hak pendapatan dikurangi pembayaran</span></article></div><article className="dashboard-panel"><header className="dashboard-panel-header"><div><h2 className="dashboard-panel-title">Riwayat Pembayaran</h2><p className="dashboard-panel-subtitle">Daftar pembayaran hak pendapatan yang diproses koperasi.</p></div></header>
          {loading ? <div className="empty-state">Memuat pembayaran...</div> : payments.length === 0 ? <div className="empty-state"><Wallet size={22}/><p>Belum ada pembayaran tercatat.</p></div> : <div className="table-scroll"><table className="dashboard-table stock-table"><thead><tr><th>Tanggal</th><th>Nomor Pembayaran</th><th>Metode</th><th>Status</th><th className="text-right">Jumlah</th></tr></thead><tbody>{payments.map(p => <tr key={p.id}><td>{new Date(p.payment_date).toLocaleDateString('id-ID')}</td><td className="table-cell-primary">{p.payment_number}</td><td>{p.payment_method ?? '—'}</td><td>{p.status === 'approved' ? 'Disahkan' : p.status === 'pending' ? 'Menunggu' : 'Ditolak'}</td><td className="text-right">{money.format(Number(p.total_amount))}</td></tr>)}</tbody></table></div>}
        </article>
        </>}
        <p className="stock-page-desc">Informasi ini hanya menampilkan data usaha yang terhubung dengan akun mitra Anda. Jika ada perbedaan catatan, silakan hubungi petugas KDMP Tukum.</p>
      </section>
      <button type="button" className="session-logout-btn" onClick={onLogout} disabled={isLoggingOut}><LogOut size={16}/><span>{isLoggingOut ? 'Keluar...' : 'Keluar'}</span></button>
    </main>
    <style>{`.mitra-dashboard{width:100%;max-width:1180px;margin:0 auto;padding:28px 24px 40px;display:flex;flex-direction:column;gap:22px}
.mitra-dashboard .stock-module{gap:22px}
.mitra-dashboard .stock-heading{align-items:center;padding:24px 26px;border:1px solid #e7d7ad;border-left:5px solid #b4232d;border-radius:16px;background:linear-gradient(120deg,#fff4f2 0%,#fff 68%,#fff5f5 100%);box-shadow:0 5px 18px rgba(21,107,66,.07)}
.mitra-dashboard .stock-heading .login-card-kicker{color:#b4232d;font-weight:800;letter-spacing:.08em;text-transform:uppercase}
.mitra-dashboard .stock-page-title{font-size:clamp(22px,3vw,29px);letter-spacing:-.03em;color:#292b30}
.mitra-dashboard .stock-page-desc{line-height:1.6}
.mitra-menu{display:flex;gap:7px;padding:7px;border:1px solid #d7e5dc;border-radius:14px;background:#fff;overflow-x:auto;scrollbar-width:thin}
.mitra-menu-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:42px;padding:0 13px;border:1px solid transparent;border-radius:9px;background:transparent;color:#53685c;font-size:12.5px;font-weight:700;white-space:nowrap;cursor:pointer;transition:all .16s ease}
.mitra-menu-btn:hover{background:#fff7e8;color:#941b24}
.mitra-menu-btn--active{background:#fbf5e7;border-color:#e7d7ad;color:#9a762d;box-shadow:0 2px 6px rgba(21,107,66,.07)}
.mitra-income-summary{grid-template-columns:repeat(3,minmax(0,1fr))}
.mitra-dashboard .stock-summary{grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
.mitra-dashboard .kpi-card{position:relative;min-height:132px;justify-content:space-between;overflow:hidden;border:1px solid #e7d7ad;border-radius:14px;background:linear-gradient(145deg,#fff 0%,#f7fbf8 100%);box-shadow:0 3px 12px rgba(20,55,35,.055);transition:transform .18s ease,box-shadow .18s ease}
.mitra-dashboard .kpi-card:before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:#bd963b}
.mitra-dashboard .kpi-card:nth-child(2):before{background:#bd963b}.mitra-dashboard .kpi-card:nth-child(3):before{background:#bd963b}.mitra-dashboard .kpi-card:nth-child(4):before{background:#bd963b}.mitra-dashboard .kpi-card:nth-child(5):before{background:#b4232d}
.mitra-dashboard .kpi-card:hover{transform:translateY(-2px);box-shadow:0 8px 20px rgba(20,55,35,.09)}
.mitra-dashboard .kpi-card-label{font-weight:700;color:#53685c}
.mitra-dashboard .kpi-card-value{font-size:clamp(1.18rem,1.8vw,1.55rem);color:#292b30}
.mitra-dashboard .kpi-card-note{color:#718278}
.mitra-dashboard .dashboard-panel{min-width:0;width:100%;overflow:hidden;border:1px solid #dce6df;border-radius:14px;box-shadow:0 3px 13px rgba(20,55,35,.045);background:#fff}
.mitra-dashboard .dashboard-panel-header{padding:18px 22px;background:linear-gradient(90deg,#edf6f0,#fbfdfb);border-bottom:1px solid #e7d7ad;border-left:4px solid #28764d}
.mitra-dashboard .dashboard-panel-title{color:#8d2028;font-size:16px}
.mitra-dashboard .dashboard-panel-subtitle{color:#6b7d72}
.mitra-dashboard .session-detail-list{padding:6px 22px 16px}
.mitra-dashboard .session-detail-row{display:grid;grid-template-columns:minmax(130px,.7fr) minmax(0,1.3fr);gap:16px;padding:13px 0;border-bottom:1px solid #edf1ee}
.mitra-dashboard .session-detail-row:last-child{border-bottom:0}
.mitra-dashboard .session-detail-label{color:#708077;font-weight:600}
.mitra-dashboard .session-detail-value{text-align:right;overflow-wrap:anywhere;color:#203b2c;font-weight:600}
.mitra-dashboard .table-scroll{display:block;width:100%;max-width:100%;min-width:0;overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain}
.mitra-dashboard .stock-table{width:100%;min-width:680px;max-width:none;table-layout:auto}
.mitra-dashboard .stock-table th,.mitra-dashboard .stock-table td{white-space:normal;overflow-wrap:anywhere}
.mitra-dashboard .stock-table .text-right{white-space:nowrap}
.mitra-dashboard .stock-module,.mitra-dashboard .dashboard-panel-header{min-width:0;max-width:100%}
.mitra-dashboard .dashboard-table th{background:#fbf5e7;color:#705c34;border-bottom-color:#e7d7ad}
.mitra-dashboard .dashboard-table td{border-bottom-color:#edf1ee}
.mitra-dashboard .dashboard-table tbody tr:nth-child(even) td{background:#fbfdfb}
.mitra-dashboard .dashboard-table tbody tr:hover td{background:#fff7e8}
.mitra-dashboard .dashboard-table .table-cell-primary{color:#8d2028}
.mitra-dashboard .mitra-heading-actions{display:flex;gap:8px;flex-wrap:wrap}
.mitra-dashboard .mitra-heading-actions .admin-refresh-btn{border-color:#e7d7ad;background:#fff;color:#941b24;border-radius:9px}
.mitra-dashboard .mitra-heading-actions .admin-refresh-btn:hover{background:#fbf5e7;border-color:#d4b86f}
.mitra-dashboard .stock-notice--error{border-radius:12px}
.mitra-dashboard>.session-logout-btn{align-self:flex-end;max-width:180px;border-radius:10px}
@media(max-width:800px){.mitra-dashboard .stock-summary{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:600px){.mitra-dashboard{padding:16px 12px 26px;gap:16px}.mitra-menu{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));overflow:visible}.mitra-menu-btn{justify-content:flex-start;padding:0 10px;font-size:11.5px}.mitra-income-summary{grid-template-columns:repeat(2,minmax(0,1fr))}.mitra-dashboard .stock-heading{flex-direction:column;align-items:stretch;padding:18px 16px}.mitra-dashboard .mitra-heading-actions{width:100%}.mitra-dashboard .mitra-heading-actions button{flex:1;justify-content:center}.mitra-dashboard .stock-summary{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.mitra-dashboard .kpi-card{min-height:112px;padding:14px}.mitra-dashboard .kpi-card-value{font-size:1.02rem}.mitra-dashboard .kpi-card-label{font-size:12px}.mitra-dashboard .session-detail-list{padding:2px 14px 12px}.mitra-dashboard .session-detail-row{grid-template-columns:1fr;gap:3px;padding:11px 0}.mitra-dashboard .session-detail-value{text-align:left}.mitra-dashboard .dashboard-panel-header{padding:15px 16px}.mitra-dashboard>.session-logout-btn{align-self:stretch;max-width:none}}
@media print{.session-topbar,.session-logout-btn,.admin-refresh-btn{display:none!important}.session-page,.session-main,.mitra-dashboard{background:white!important;padding:0!important;max-width:none!important}.dashboard-panel,.kpi-card{break-inside:avoid;box-shadow:none!important}.mitra-dashboard .stock-heading,.mitra-dashboard .dashboard-panel-header{background:white!important}}
/* Penyegaran visual khusus dashboard mitra */
.session-page:has(.mitra-dashboard){background:radial-gradient(ellipse at 12% 0%,rgba(180,35,45,.07),transparent 34%),linear-gradient(180deg,#fbf8f3 0%,#f5f3ef 100%)}
.session-page:has(.mitra-dashboard) .session-topbar{background:rgba(255,255,255,.94);border-bottom:1px solid #eadfc6;box-shadow:0 5px 22px rgba(72,44,26,.045);backdrop-filter:blur(12px)}
.mitra-dashboard{max-width:1240px;padding-top:30px;gap:24px}
.mitra-dashboard .stock-heading{position:relative;isolation:isolate;overflow:hidden;min-height:154px;padding:28px 30px;border:1px solid #e7d7ad;border-left:5px solid #b4232d;border-radius:20px;background:linear-gradient(115deg,#fff 0%,#fff8f5 58%,#fbf3df 100%);box-shadow:0 12px 32px rgba(87,48,37,.07)}
.mitra-dashboard .stock-heading:after{content:"";position:absolute;z-index:-1;width:230px;height:230px;right:5%;top:-125px;border:1px solid rgba(189,150,59,.25);border-radius:50%;box-shadow:0 0 0 18px rgba(189,150,59,.045),0 0 0 38px rgba(189,150,59,.035)}
.mitra-dashboard .mitra-hero-illustration{position:absolute;right:8%;bottom:0;width:210px;height:148px;z-index:0;opacity:.98;pointer-events:none;user-select:none;filter:drop-shadow(0 8px 7px rgba(120,72,32,.13))}
.mitra-dashboard .mitra-hero-illustration svg{display:block;width:100%;height:100%;overflow:visible}
.mitra-dashboard .stock-heading:before{content:"✦  ·  ✧";position:absolute;right:8%;top:17px;color:#bd963b;font-size:23px;letter-spacing:9px;opacity:.75;pointer-events:none}
.mitra-dashboard .stock-heading>*{position:relative;z-index:1}
.mitra-dashboard .stock-heading .mitra-hero-illustration{z-index:0}
@media(max-width:700px){.mitra-dashboard .mitra-hero-illustration{right:4px;bottom:0;width:112px;height:84px;opacity:.32}.mitra-dashboard .stock-heading:before{right:12px;top:8px;font-size:17px;letter-spacing:5px}}
.mitra-dashboard .stock-heading .login-card-kicker{display:inline-flex;align-items:center;gap:8px;margin-bottom:9px;padding:6px 10px;border:1px solid #ead9b3;border-radius:999px;background:#fffaf0;color:#9a762d;font-size:10.5px;letter-spacing:.12em}
.mitra-dashboard .stock-page-title{font-size:clamp(25px,3.2vw,34px);font-weight:800;letter-spacing:-.045em;color:#61232a;line-height:1.15}
.mitra-dashboard .stock-page-desc{color:#776c65;font-size:13px}
.mitra-dashboard .mitra-heading-actions{position:relative;z-index:1}
.mitra-dashboard .mitra-heading-actions .admin-refresh-btn{height:40px;padding:0 14px;border:1px solid #e7d7ad;border-radius:11px;background:rgba(255,255,255,.88);color:#86232b;font-weight:700;box-shadow:0 3px 10px rgba(82,47,29,.04)}
.mitra-dashboard .mitra-heading-actions .admin-refresh-btn:hover{transform:translateY(-1px);background:#fff8e9;border-color:#c9a85e}
.mitra-menu{position:sticky;top:8px;z-index:10;display:flex;gap:6px;padding:7px;border:1px solid #e9dfcb;border-radius:16px;background:rgba(255,255,255,.93);box-shadow:0 8px 22px rgba(65,45,32,.055);backdrop-filter:blur(12px)}
.mitra-menu-btn{position:relative;min-height:46px;padding:0 15px;border-radius:11px;color:#74665e;font-size:12.5px;font-weight:700}
.mitra-menu-btn svg{color:#a17c37;transition:transform .18s ease}
.mitra-menu-btn:hover{background:#fff7eb;color:#8e2029}
.mitra-menu-btn:hover svg{transform:translateY(-1px)}
.mitra-menu-btn--active{background:linear-gradient(135deg,#fff3ee,#fbf3df);border-color:#ead7ad;color:#8d2028;box-shadow:inset 0 -2px 0 #bd963b,0 3px 9px rgba(100,53,35,.05)}
.mitra-menu-btn--active svg{color:#a77e2e}
.mitra-dashboard .stock-summary{gap:15px}
.mitra-dashboard .kpi-card{min-height:142px;padding:19px 18px 17px 21px;border:1px solid #e9dfcb;border-radius:17px;background:linear-gradient(145deg,#fff 0%,#fffdfa 72%,#fbf5e8 100%);box-shadow:0 7px 20px rgba(68,47,33,.045)}
.mitra-dashboard .kpi-card:before{width:4px;background:linear-gradient(180deg,#b4232d,#bd963b)}
.mitra-dashboard .kpi-card-label{font-size:12px;letter-spacing:.015em;color:#806d60}
.mitra-dashboard .kpi-card-value{font-size:clamp(1.12rem,1.8vw,1.55rem);font-weight:800;letter-spacing:-.035em;color:#57272b}
.mitra-dashboard .kpi-card-note{font-size:11.5px;color:#9a887b;line-height:1.4}
.mitra-dashboard .kpi-card:hover{transform:translateY(-3px);border-color:#d9c18b;box-shadow:0 13px 26px rgba(68,47,33,.085)}
.mitra-dashboard .dashboard-panel{border:1px solid #e9dfcb;border-radius:18px;box-shadow:0 8px 24px rgba(68,47,33,.045)}
.mitra-dashboard .dashboard-panel-header{padding:19px 22px;background:linear-gradient(100deg,#fff8f0,#fff 78%);border-bottom:1px solid #eee3d1;border-left:4px solid #bd963b}
.mitra-dashboard .dashboard-panel-title{font-size:16px;font-weight:800;color:#76262d}
.mitra-dashboard .dashboard-panel-subtitle{color:#928176}
.mitra-dashboard .dashboard-table th{padding-top:13px;padding-bottom:13px;background:#fbf5e9;color:#806a43}
.mitra-dashboard .dashboard-table td{padding-top:14px;padding-bottom:14px}
.mitra-dashboard .dashboard-table tbody tr:nth-child(even) td{background:#fffdfa}
.mitra-dashboard .dashboard-table tbody tr:hover td{background:#fff7eb}
.mitra-dashboard .dashboard-table .table-cell-primary{color:#8c2830;font-weight:750}
.mitra-dashboard .pa-form{border-color:#eadbb9;border-radius:17px;background:linear-gradient(135deg,#fff9f1,#fff 75%);box-shadow:0 6px 18px rgba(68,47,33,.035)}
.mitra-dashboard .pa-card{border-color:#eee2cd;border-radius:15px;box-shadow:0 3px 12px rgba(68,47,33,.025)}
.mitra-dashboard .session-logout-btn{border:1px solid #e8d6d0;border-radius:12px;background:#fff;color:#8d2830;transition:all .18s ease}
.mitra-dashboard .session-logout-btn:hover{background:#fff3f1;border-color:#d8a9a5;transform:translateY(-1px)}
.mitra-dashboard .empty-state{color:#8c7b70}
@media(max-width:900px){.mitra-menu{position:static;flex-wrap:nowrap}.mitra-menu-btn{flex:0 0 auto}}
@media(max-width:600px){
 .mitra-dashboard{padding:15px 12px 24px;gap:15px}
 .mitra-dashboard .stock-heading{min-height:0;padding:21px 17px;border-radius:17px}
 .mitra-dashboard .stock-heading:after{right:-95px;top:-145px}
 .mitra-dashboard .stock-page-title{font-size:25px}
 .mitra-dashboard .mitra-heading-actions{display:grid;grid-template-columns:1fr 1fr}
 .mitra-dashboard .mitra-heading-actions button{min-width:0;padding:0 8px;font-size:11.5px}
 .mitra-menu{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;padding:6px;border-radius:14px}
 .mitra-menu-btn{min-height:43px;justify-content:flex-start;padding:0 9px;font-size:11px;gap:7px}
 .mitra-menu-btn svg{width:15px;height:15px;flex-shrink:0}
 .mitra-dashboard .stock-summary{gap:9px}
 .mitra-dashboard .kpi-card{min-height:112px;padding:14px 12px 13px 15px;border-radius:14px;gap:8px}
 .mitra-dashboard .kpi-card-value{font-size:clamp(.91rem,4vw,1.08rem)}
 .mitra-dashboard .kpi-card-note{font-size:10.5px}
 .mitra-dashboard .dashboard-panel{border-radius:15px}
 .mitra-dashboard .dashboard-panel-header{padding:15px 16px}
}
@media(prefers-reduced-motion:reduce){.mitra-dashboard *, .mitra-menu-btn,.mitra-dashboard .kpi-card{transition:none!important}}
`}</style>
  </div>;
}
