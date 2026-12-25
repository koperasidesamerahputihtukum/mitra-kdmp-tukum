import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, ClipboardList, RefreshCw, Wallet } from 'lucide-react';
import { fetchAllPartners } from '../lib/products';
import { supabase } from '../lib/supabase';
import type { UmkmPartner } from '../types/mitra';

interface SaleItem { id: string; sale_id: string; partner_id: string; quantity: number; base_price: number; }
interface SaleStatus { id: string; status: 'completed' | 'voided'; }
interface Payment { id: string; partner_id: string; payment_number: string; total_amount: number; payment_date: string; payment_method: string | null; reference_number: string | null; status: 'pending' | 'approved' | 'rejected'; notes: string | null; created_at: string; }
interface PartnerBalance { partner: UmkmPartner; earned: number; paid: number; remaining: number; units: number; }
const money = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const number = new Intl.NumberFormat('id-ID');
const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);
const methodLabel = (method: string | null) => ({ cash: 'Tunai', transfer: 'Transfer', qris: 'QRIS', other: 'Lainnya' }[method ?? ''] ?? method ?? '—');

export function AdminPaymentsPage() {
  const [partners, setPartners] = useState<UmkmPartner[]>([]);
  const [items, setItems] = useState<SaleItem[]>([]);
  const [sales, setSales] = useState<SaleStatus[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [partnerId, setPartnerId] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(today());
  const [paymentMethod, setPaymentMethod] = useState('transfer');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [tab, setTab] = useState<'balances' | 'record' | 'history'>('balances');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    if (!supabase) { setNotice({ type: 'error', text: 'Koneksi Supabase belum tersedia.' }); setLoading(false); return; }
    setLoading(true);
    const [partnerResult, itemResult, saleResult, paymentResult] = await Promise.all([
      fetchAllPartners(),
      supabase.from('sale_items').select('id, sale_id, partner_id, quantity, base_price'),
      supabase.from('sales').select('id, status'),
      supabase.from('partner_payments').select('id, partner_id, payment_number, total_amount, payment_date, payment_method, reference_number, status, notes, created_at').order('payment_date', { ascending: false }).order('created_at', { ascending: false }),
    ]);
    const errors = [itemResult.error, paymentResult.error, saleResult.error].filter(Boolean);
    if (!partnerResult.ok) setNotice({ type: 'error', text: partnerResult.message });
    else setPartners(partnerResult.data);
    if (errors.length) setNotice({ type: 'error', text: errors.map(e => e?.message).join(' · ') });
    if (!itemResult.error) setItems((itemResult.data ?? []) as SaleItem[]);
    if (!saleResult.error) setSales((saleResult.data ?? []) as SaleStatus[]);
    if (!paymentResult.error) setPayments((paymentResult.data ?? []) as Payment[]);
    setLoading(false);
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);

  const activeSaleIds = new Set(sales.filter(sale => sale.status === 'completed').map(sale => sale.id));
  const balances = useMemo<PartnerBalance[]>(() => partners.map(partner => {
    const ownItems = items.filter(item => item.partner_id === partner.id && activeSaleIds.has(item.sale_id));
    const earned = ownItems.reduce((sum, item) => sum + Number(item.base_price || 0) * Number(item.quantity || 0), 0);
    const paid = payments.filter(payment => payment.partner_id === partner.id && payment.status === 'approved').reduce((sum, payment) => sum + Number(payment.total_amount || 0), 0);
    return { partner, earned, paid, remaining: earned - paid, units: ownItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0) };
  }).sort((a, b) => b.remaining - a.remaining), [partners, items, payments, activeSaleIds]);

  const selected = balances.find(row => row.partner.id === partnerId);
  const totalEarned = balances.reduce((sum, row) => sum + row.earned, 0);
  const totalPaid = balances.reduce((sum, row) => sum + row.paid, 0);
  const totalRemaining = balances.reduce((sum, row) => sum + row.remaining, 0);
  const parsedAmount = Number(amount);

  const printPayment = (payment: Payment) => {
    const partner = partners.find(entry => entry.id === payment.partner_id);
    const status = payment.status === 'approved' ? 'Disahkan' : payment.status === 'pending' ? 'Menunggu' : 'Ditolak';
    const popup = window.open('', '_blank', 'width=900,height=720');
    if (!popup) { setNotice({type:'error',text:'Jendela cetak diblokir. Izinkan pop-up lalu coba lagi.'}); return; }
    popup.document.write('<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Bukti '+escapeHtml(payment.payment_number)+'</title><style>*{box-sizing:border-box}body{font:12px Arial;color:#183326;padding:34px}.head{border-bottom:3px solid #16834a;padding-bottom:16px;margin-bottom:22px}.brand{font-size:19px;font-weight:800;color:#126b3c}h1{font-size:21px}.meta{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:18px 0}.meta div{padding:10px;background:#f3f8f4;border:1px solid #dce9df}.meta b{display:block;color:#607267;font-size:10px;margin-bottom:4px}.amount{text-align:center;padding:22px;background:#f3f8f4;margin:22px 0}.amount strong{display:block;font-size:24px;color:#126b3c;margin-top:8px}.sign{display:grid;grid-template-columns:1fr 1fr;gap:45px;text-align:center;margin-top:45px}.line{border-top:1px solid #6b7d70;margin:50px 18px 7px}.foot{text-align:center;margin-top:30px;color:#718078}@media print{body{padding:12mm}@page{size:A4;margin:10mm}}</style></head><body><div class="head"><div class="brand">KOPERASI DESA MERAH PUTIH TUKUM</div><div>Bukti administrasi pembayaran hak mitra UMKM</div></div><h1>BUKTI PEMBAYARAN MITRA</h1><div class="meta"><div><b>Nomor Pembayaran</b>'+escapeHtml(payment.payment_number)+'</div><div><b>Tanggal</b>'+new Date(payment.payment_date).toLocaleDateString('id-ID')+'</div><div><b>Nama Usaha</b>'+escapeHtml(partner?.business_name||'—')+'</div><div><b>Nama Pemilik</b>'+escapeHtml(partner?.owner_name||'—')+'</div><div><b>Metode</b>'+escapeHtml(methodLabel(payment.payment_method))+'</div><div><b>Status</b>'+status+'</div><div><b>No. Referensi</b>'+escapeHtml(payment.reference_number||'—')+'</div></div><div class="amount">JUMLAH DIBAYARKAN<strong>'+money.format(Number(payment.total_amount||0))+'</strong></div><p><b>Catatan:</b> '+escapeHtml(payment.notes||'Tidak ada catatan.')+'</p><div class="sign"><div>Diterima oleh<div class="line"></div><b>'+escapeHtml(partner?.owner_name||'Mitra UMKM')+'</b></div><div>Dibayarkan oleh<div class="line"></div><b>Petugas KDMP</b></div></div><div class="foot">Dicetak '+new Date().toLocaleString('id-ID')+'</div><script>window.onload=()=>{window.focus();window.print()}</script></body></html>');
    popup.document.close();
  };
  const correctPayment = async (payment: Payment) => {
    if (!supabase || saving) return;
    const reason = window.prompt('Tuliskan alasan koreksi pembayaran (minimal 10 karakter). Riwayat transaksi tidak akan dihapus:');
    if (reason === null) return;
    if (reason.trim().length < 10) {
      setNotice({ type: 'error', text: 'Alasan koreksi wajib minimal 10 karakter.' });
      return;
    }
    const confirmed = window.confirm(`Koreksi pembayaran ${payment.payment_number}? Statusnya akan diubah menjadi Ditolak dan saldo mitra dihitung ulang.`);
    if (!confirmed) return;
    setSaving(true); setNotice(null);
    const { error } = await supabase.rpc('void_approved_partner_payment', {
      p_payment_id: payment.id,
      p_reason: reason.trim(),
    });
    if (error) {
      setNotice({ type: 'error', text: `Gagal mengoreksi pembayaran. ${error.message}. Pastikan skrip koreksi pembayaran sudah dijalankan di Supabase.` });
      setSaving(false);
      return;
    }
    setNotice({ type: 'success', text: `Pembayaran ${payment.payment_number} dikoreksi. Riwayat tetap tersimpan dan saldo mitra diperbarui.` });
    await loadData();
    setSaving(false);
  };

  const submitPayment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || !selected) return;
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setNotice({ type: 'error', text: 'Nominal pembayaran harus lebih dari Rp0.' }); return;
    }
    if (parsedAmount > selected.remaining) {
      setNotice({ type: 'error', text: `Nominal melebihi saldo mitra. Saldo tersedia ${money.format(selected.remaining)}.` }); return;
    }
    setSaving(true); setNotice(null);
    const { data, error } = await supabase.rpc('record_partner_payment', {
      p_partner_id: partnerId,
      p_amount: parsedAmount,
      p_payment_method: paymentMethod,
      p_reference_number: reference.trim() || null,
      p_notes: notes.trim() || null,
      p_payment_date: paymentDate,
    });
    if (error) {
      setNotice({ type: 'error', text: `Gagal mencatat pembayaran. ${error.message}` });
      setSaving(false); return;
    }
    const result = Array.isArray(data) ? data[0] : data;
    setNotice({ type: 'success', text: `Pembayaran berhasil dicatat dan disahkan. Sisa saldo mitra ${money.format(Number(result?.remaining_balance ?? selected.remaining - parsedAmount))}.` });
    setAmount(''); setReference(''); setNotes(''); setPaymentDate(today());
    await loadData();
    setTab('history');
    setSaving(false);
  };

  return <section className="stock-module">
    <div className="stock-heading"><div><h2 className="stock-page-title">Pembayaran Mitra</h2><p className="stock-page-desc">Catat pembayaran hak pendapatan mitra dan pantau saldo yang belum dibayarkan.</p></div>
      <button type="button" className="admin-refresh-btn" onClick={() => void loadData()} disabled={loading}><RefreshCw size={15}/> {loading ? 'Memuat...' : 'Muat Ulang'}</button>
    </div>
    {notice && <div className={notice.type === 'error' ? 'stock-notice stock-notice--error' : 'stock-notice stock-notice--success'} role="status">
      {notice.type === 'error' ? <AlertCircle size={17}/> : <CheckCircle2 size={17}/>}<span>{notice.text}</span><button type="button" onClick={() => setNotice(null)} aria-label="Tutup pemberitahuan">×</button>
    </div>}
    <div className="stock-summary">
      <article className="kpi-card"><span className="kpi-card-label">Total Hak Mitra</span><strong className="kpi-card-value">{money.format(totalEarned)}</strong><span className="kpi-card-note">Dari seluruh barang terjual</span></article>
      <article className="kpi-card"><span className="kpi-card-label">Sudah Dibayarkan</span><strong className="kpi-card-value">{money.format(totalPaid)}</strong><span className="kpi-card-note">Akumulasi pembayaran tercatat</span></article>
      <article className="kpi-card"><span className="kpi-card-label">Belum Dibayarkan</span><strong className="kpi-card-value">{money.format(totalRemaining)}</strong><span className="kpi-card-note">Sisa kewajiban kepada mitra</span></article>
    </div>
    <div className="stock-tabs" role="tablist" aria-label="Bagian pembayaran mitra">
      <button type="button" role="tab" aria-selected={tab === 'balances'} className={tab === 'balances' ? 'stock-tab stock-tab--active' : 'stock-tab'} onClick={() => setTab('balances')}><Wallet size={16}/> Rekap Saldo</button>
      <button type="button" role="tab" aria-selected={tab === 'record'} className={tab === 'record' ? 'stock-tab stock-tab--active' : 'stock-tab'} onClick={() => setTab('record')}>Catat Pembayaran</button>
      <button type="button" role="tab" aria-selected={tab === 'history'} className={tab === 'history' ? 'stock-tab stock-tab--active' : 'stock-tab'} onClick={() => setTab('history')}><ClipboardList size={16}/> Riwayat Pembayaran</button>
    </div>
    {tab === 'balances' && <article className="dashboard-panel">
      <header className="dashboard-panel-header"><div><h3 className="dashboard-panel-title">Saldo Pendapatan per Mitra</h3><p className="dashboard-panel-subtitle">Saldo dihitung dari hak pendapatan dikurangi pembayaran disahkan. Saldo negatif menjadi tanda untuk pemeriksaan.</p></div></header>
      {loading ? <div className="empty-state">Memuat saldo mitra...</div> : balances.length === 0 ? <div className="empty-state"><Wallet size={24} className="empty-state-icon"/><p className="empty-state-title">Belum ada mitra aktif</p></div> :
      <div className="table-scroll"><table className="dashboard-table stock-table"><thead><tr><th>Mitra UMKM</th><th className="text-right">Unit Terjual</th><th className="text-right">Hak Mitra</th><th className="text-right">Sudah Dibayar</th><th className="text-right">Sisa Saldo</th></tr></thead><tbody>
        {balances.map(row => <tr key={row.partner.id}><td className="table-cell-primary">{row.partner.business_name}<br/><small>{row.partner.owner_name}</small></td><td className="text-right tabular-nums">{number.format(row.units)}</td><td className="text-right tabular-nums">{money.format(row.earned)}</td><td className="text-right tabular-nums">{money.format(row.paid)}</td><td className="text-right tabular-nums"><strong>{money.format(row.remaining)}</strong></td></tr>)}
      </tbody></table></div>}
    </article>}
    {tab === 'record' && <article className="dashboard-panel">
      <header className="dashboard-panel-header"><div><h3 className="dashboard-panel-title">Pencatatan Pembayaran Baru</h3><p className="dashboard-panel-subtitle">Pembayaran boleh dilakukan sebagian atau sekaligus sesuai saldo yang tersedia.</p></div></header>
      <form className="stock-form" onSubmit={submitPayment}>
        <label className="stock-field stock-field--wide"><span>Mitra UMKM *</span><select required value={partnerId} onChange={e => setPartnerId(e.target.value)} disabled={loading}><option value="">Pilih mitra</option>{balances.map(row => <option key={row.partner.id} value={row.partner.id} disabled={row.remaining <= 0}>{row.partner.business_name} — {row.remaining > 0 ? `saldo ${money.format(row.remaining)}` : `belum ada saldo (${money.format(row.remaining)})`}</option>)}</select></label>
        {selected && <div className="stock-product-hint stock-field--wide">Hak mitra: <strong>{money.format(selected.earned)}</strong> · Sudah dibayar: <strong>{money.format(selected.paid)}</strong> · Sisa: <strong>{money.format(selected.remaining)}</strong></div>}
        <label className="stock-field"><span>Nominal Dibayarkan *</span><input type="number" required min="1" max={selected?.remaining ?? undefined} step="0.01" value={amount} onChange={e => setAmount(e.target.value)} placeholder="Masukkan nominal"/></label>
        <label className="stock-field"><span>Tanggal Pembayaran *</span><input type="date" required value={paymentDate} onChange={e => setPaymentDate(e.target.value)}/></label>
        <label className="stock-field"><span>Metode Pembayaran *</span><select required value={paymentMethod} onChange={e => setPaymentMethod(e.target.value)}><option value="transfer">Transfer</option><option value="cash">Tunai</option><option value="qris">QRIS</option><option value="other">Lainnya</option></select></label>
        <label className="stock-field"><span>No. Referensi</span><input value={reference} onChange={e => setReference(e.target.value)} placeholder="Nomor bukti transfer (opsional)"/></label>
        <label className="stock-field stock-field--wide"><span>Catatan</span><textarea rows={3} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Catatan pembayaran (opsional)"/></label>
        <div className="stock-form-actions stock-field--wide"><button type="submit" className="module-placeholder-btn" disabled={saving || loading || !selected || parsedAmount <= 0 || parsedAmount > (selected?.remaining ?? 0)}>{saving ? 'Menyimpan...' : 'Simpan Pembayaran'}</button></div>
      </form>
    </article>}
    {tab === 'history' && <article className="dashboard-panel">
      <header className="dashboard-panel-header"><div><h3 className="dashboard-panel-title">Riwayat Pembayaran Mitra</h3><p className="dashboard-panel-subtitle">Seluruh pembayaran yang pernah dicatat oleh Admin KDMP.</p></div></header>
      {loading ? <div className="empty-state">Memuat riwayat pembayaran...</div> : payments.length === 0 ? <div className="empty-state"><ClipboardList size={24} className="empty-state-icon"/><p className="empty-state-title">Belum ada pembayaran</p></div> :
      <div className="table-scroll"><table className="dashboard-table stock-table"><thead><tr><th>Tanggal</th><th>No. Pembayaran</th><th>Mitra</th><th>Metode</th><th>Status</th><th>No. Referensi</th><th>Catatan</th><th className="text-right">Nominal</th><th>Aksi</th></tr></thead><tbody>
        {payments.map(payment => <tr key={payment.id}><td>{new Date(payment.payment_date).toLocaleDateString('id-ID')}</td><td>{payment.payment_number}</td><td className="table-cell-primary">{partners.find(p => p.id === payment.partner_id)?.business_name ?? 'Mitra'}</td><td>{methodLabel(payment.payment_method)}</td><td>{payment.status === 'approved' ? 'Disahkan' : payment.status === 'pending' ? 'Menunggu' : 'Ditolak'}</td><td>{payment.reference_number ?? '—'}</td><td>{payment.notes ?? '—'}</td><td className="text-right tabular-nums"><strong>{money.format(Number(payment.total_amount || 0))}</strong></td><td><div className="stock-form-actions"><button type="button" className="admin-refresh-btn" onClick={() => printPayment(payment)}>Cetak Bukti</button>{payment.status === 'approved' && <button type="button" className="admin-refresh-btn" onClick={() => void correctPayment(payment)} disabled={saving}>Koreksi</button>}</div></td></tr>)}
      </tbody></table></div>}
    </article>}
  </section>;
};
