import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, ClipboardList, ImagePlus, RefreshCw, Send, Upload, X } from 'lucide-react';
import { supabase } from '../lib/supabase';

type ApplicationStatus = 'submitted' | 'reviewing' | 'survey' | 'eligible' | 'rejected';
type HalalStatus = 'certified' | 'not_yet' | 'in_process';
interface Application {
  id: string; partner_id: string; product_name: string; category: string | null;
  description: string | null; proposed_base_price: number; halal_status: HalalStatus;
  halal_certificate_number: string | null; photo_path: string | null; status: ApplicationStatus;
  admin_notes: string | null; survey_notes: string | null; created_at: string; updated_at: string;
  umkm_partners?: { business_name: string; owner_name: string; phone: string | null } | null;
}
interface Props { partnerId?: string; adminMode?: boolean; }
const STATUS_LABEL: Record<ApplicationStatus,string> = { submitted:'Diajukan', reviewing:'Ditinjau', survey:'Survei', eligible:'Layak', rejected:'Ditolak' };
const HALAL_LABEL: Record<HalalStatus,string> = { certified:'Sudah bersertifikat', not_yet:'Belum bersertifikat', in_process:'Dalam proses' };
const money = new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0});
const date = (v:string) => new Date(v).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short'});

async function compressImage(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('File harus berupa gambar.');
  if (file.size > 10 * 1024 * 1024) throw new Error('Ukuran foto asli maksimal 10 MB.');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Browser tidak dapat memproses foto.');
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob>((resolve,reject) => canvas.toBlob(v => v ? resolve(v) : reject(new Error('Gagal mengompres foto.')), 'image/webp', 0.72));
  return blob;
}
function statusClass(status:ApplicationStatus) {
  return status === 'eligible' ? 'pa-status pa-status--good' : status === 'rejected' ? 'pa-status pa-status--bad' : status === 'survey' ? 'pa-status pa-status--survey' : 'pa-status';
}

export function ProductApplicationsPage({ partnerId, adminMode = false }: Props) {
  const [rows,setRows] = useState<Application[]>([]);
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [notice,setNotice] = useState<{ok:boolean;text:string}|null>(null);
  const [photo,setPhoto] = useState<File|null>(null);
  const [photoPreview,setPhotoPreview] = useState('');
  const [form,setForm] = useState({product_name:'',category:'Makanan',description:'',proposed_base_price:'',halal_status:'not_yet' as HalalStatus,halal_certificate_number:''});
  const needsHalal = form.category === 'Makanan' || form.category === 'Minuman';
  const rowNeedsHalal = (category:string|null) => category === 'Makanan' || category === 'Minuman';
  const [drafts,setDrafts] = useState<Record<string,{status:ApplicationStatus;admin_notes:string;survey_notes:string}>>({});
  const [whatsappUrl,setWhatsappUrl] = useState('');

  const load = useCallback(async () => {
    if (!supabase) { setNotice({ok:false,text:'Koneksi Supabase belum tersedia.'}); setLoading(false); return; }
    setLoading(true);
    let query = supabase.from('product_applications').select('*, umkm_partners(business_name,owner_name,phone)').order('created_at',{ascending:false});
    if (!adminMode && partnerId) query = query.eq('partner_id',partnerId);
    const {data,error} = await query;
    if (error) setNotice({ok:false,text:error.message});
    const result = (data ?? []) as Application[];
    setRows(result);
    setDrafts(Object.fromEntries(result.map(r=>[r.id,{status:r.status,admin_notes:r.admin_notes ?? '',survey_notes:r.survey_notes ?? ''}])));
    setLoading(false);
  },[adminMode,partnerId]);
  useEffect(()=>{void load();},[load]);

  const onPhoto = (event:ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setPhoto(file);
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoPreview(file ? URL.createObjectURL(file) : '');
  };

  const submit = async (event:FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || !partnerId) return;
    const price = Number(form.proposed_base_price);
    if (!form.product_name.trim()) return setNotice({ok:false,text:'Nama produk wajib diisi.'});
    if (!Number.isFinite(price) || price <= 0) return setNotice({ok:false,text:'Harga dasar harus lebih dari nol.'});
    if (!photo) return setNotice({ok:false,text:'Foto produk wajib dilampirkan.'});
    if (needsHalal && form.halal_status === 'certified' && !form.halal_certificate_number.trim()) return setNotice({ok:false,text:'Isi nomor sertifikat halal.'});
    setSaving(true); setNotice(null); setWhatsappUrl('');
    let uploadedPath:string|null = null;
    try {
      const compressed = await compressImage(photo);
      const fileName = `${partnerId}/${crypto.randomUUID()}.webp`;
      const {error:uploadError} = await supabase.storage.from('product-application-photos').upload(fileName,compressed,{contentType:'image/webp',upsert:false});
      if (uploadError) throw uploadError;
      uploadedPath = fileName;
      const {error} = await supabase.from('product_applications').insert({
        partner_id:partnerId,product_name:form.product_name.trim(),category:form.category.trim()||null,
        description:form.description.trim()||null,proposed_base_price:price,halal_status:needsHalal?form.halal_status:'not_yet',
        halal_certificate_number:needsHalal && form.halal_status==='certified'?form.halal_certificate_number.trim():null,
        photo_path:uploadedPath,status:'submitted'
      });
      if (error) throw error;
      const [{data:adminPhone},{data:partnerInfo}] = await Promise.all([
        supabase.rpc('get_admin_whatsapp_phone'),
        supabase.from('umkm_partners').select('business_name,owner_name').eq('id',partnerId).maybeSingle()
      ]);
      if (adminPhone && partnerInfo) {
        const digits = String(adminPhone).replace(/\D/g, '');
        const number = digits.startsWith('0') ? `62${digits.slice(1)}` : digits.startsWith('8') ? `62${digits}` : digits;
        const message = `Halo Admin KDMP Tukum, saya ${partnerInfo.owner_name} dari usaha ${partnerInfo.business_name}. Saya telah melakukan pengajuan produk "${form.product_name.trim()}" melalui sistem Mitra UMKM. Mohon pengajuan saya dapat diperiksa. Terima kasih.\n\nSalam, ${partnerInfo.owner_name}`;
        setWhatsappUrl(`https://wa.me/${number}?text=${encodeURIComponent(message)}`);
      }
      setForm({product_name:'',category:'Makanan',description:'',proposed_base_price:'',halal_status:'not_yet',halal_certificate_number:''});
      setPhoto(null); if(photoPreview) URL.revokeObjectURL(photoPreview); setPhotoPreview('');
      setNotice({ok:true,text:'Pengajuan produk berhasil dikirim ke Admin KDMP.'});
      await load();
    } catch (error) {
      if (uploadedPath) await supabase.storage.from('product-application-photos').remove([uploadedPath]);
      setNotice({ok:false,text:error instanceof Error?error.message:'Pengajuan gagal disimpan.'});
    } finally { setSaving(false); }
  };

  const saveReview = async (row:Application) => {
    if (!supabase) return;
    const draft = drafts[row.id];
    if (!draft) return;
    if (draft.status === 'rejected' && draft.admin_notes.trim().length < 5) {
      setNotice({ok:false,text:'Tuliskan alasan penolakan minimal 5 karakter.'}); return;
    }
    setSaving(true); setNotice(null);
    const {data:userData} = await supabase.auth.getUser();
    const {error} = await supabase.from('product_applications').update({
      status:draft.status,admin_notes:draft.admin_notes.trim()||null,
      survey_notes:draft.survey_notes.trim()||null,reviewed_by:userData.user?.id ?? null,
      reviewed_at:new Date().toISOString(),updated_at:new Date().toISOString()
    }).eq('id',row.id);
    setSaving(false);
    if(error) setNotice({ok:false,text:error.message});
    else { setNotice({ok:true,text:`Status pengajuan “${row.product_name}” diperbarui.`}); await load(); }
  };

  const photoUrl = (path:string|null) => path && supabase ? supabase.storage.from('product-application-photos').getPublicUrl(path).data.publicUrl : '';

  return <section className="product-applications">
    <div className="pa-heading">
      <div><p className="login-card-kicker">{adminMode?'Pemeriksaan Produk UMKM':'Layanan Mitra UMKM'}</p><h2 className="dashboard-panel-title">{adminMode?'Pengajuan Produk Mitra':'Ajukan Produk Baru'}</h2><p className="dashboard-panel-subtitle">{adminMode?'Tinjau kelengkapan, catat survei, dan tetapkan keputusan.':'Ajukan produk untuk ditinjau dan disurvei oleh Admin KDMP Tukum.'}</p></div>
      <button type="button" className="admin-refresh-btn" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/>{loading?'Memuat...':'Muat Ulang'}</button>
    </div>
    {notice && <div className={notice.ok?'stock-notice stock-notice--success':'stock-notice stock-notice--error'} role="status">{notice.ok?<CheckCircle2 size={17}/>:<AlertCircle size={17}/>}<span>{notice.text}</span><button type="button" onClick={()=>setNotice(null)} aria-label="Tutup"><X size={15}/></button></div>}
    {!adminMode && whatsappUrl && <div className="stock-notice stock-notice--success" role="status">
      <CheckCircle2 size={17}/>
      <span>Pengajuan sudah tersimpan. Klik untuk mengirim pemberitahuan kepada Admin KDMP melalui WhatsApp.</span>
      <a className="btn-primary" href={whatsappUrl} target="_blank" rel="noreferrer">Buka WhatsApp & Kirim Pesan</a>
    </div>}

    {!adminMode && <form className="pa-form" onSubmit={submit}>
      <div className="pa-form-grid">
        <label className="stock-field">Nama Produk *<input value={form.product_name} onChange={e=>setForm({...form,product_name:e.target.value})} placeholder="Contoh: Keripik Pisang" maxLength={120} required/></label>
        <label className="stock-field">Kategori Produk *<select value={form.category} onChange={e=>setForm({...form,category:e.target.value,halal_status:'not_yet',halal_certificate_number:''})}><option value="Makanan">Makanan</option><option value="Minuman">Minuman</option><option value="Kerajinan dan Hiasan">Kerajinan dan Hiasan</option><option value="Fashion dan Aksesori">Fashion dan Aksesori</option><option value="Kecantikan dan Perawatan">Kecantikan dan Perawatan</option><option value="Pertanian dan Hasil Bumi">Pertanian dan Hasil Bumi</option><option value="Kebutuhan Rumah Tangga">Kebutuhan Rumah Tangga</option><option value="Lainnya">Lainnya</option></select></label>
        <label className="stock-field">Harga Dasar yang Diajukan (Rp) *<input type="number" min="1" step="1" value={form.proposed_base_price} onChange={e=>setForm({...form,proposed_base_price:e.target.value})} placeholder="15000" required/></label>
        {needsHalal && <><label className="stock-field">Status Sertifikat Halal *<select value={form.halal_status} onChange={e=>setForm({...form,halal_status:e.target.value as HalalStatus})}><option value="not_yet">Belum bersertifikat</option><option value="certified">Sudah bersertifikat</option><option value="in_process">Dalam proses</option></select></label>
        {form.halal_status==='certified' && <label className="stock-field pa-wide">Nomor Sertifikat Halal *<input value={form.halal_certificate_number} onChange={e=>setForm({...form,halal_certificate_number:e.target.value})} placeholder="Nomor sertifikat"/></label>}</>}
        <label className="stock-field pa-wide">Deskripsi / Komposisi / Proses Pembuatan<textarea rows={3} value={form.description} onChange={e=>setForm({...form,description:e.target.value})} placeholder="Jelaskan bahan, komposisi, cara produksi, ukuran/berat, dan informasi penting lainnya."/></label>
        <div className="stock-field pa-wide">Foto Produk *<label className="pa-upload"><ImagePlus size={22}/><span>{photo?photo.name:'Pilih foto produk'}</span><small>Otomatis diubah ke WebP, maksimal 1.200 px dan dikompres sebelum upload.</small><input type="file" accept="image/*" onChange={onPhoto}/></label>
          {photoPreview && <img className="pa-preview" src={photoPreview} alt="Pratinjau foto produk"/>}
        </div>
      </div>
      <div className="pa-form-footer"><span>Foto asli maksimal 10 MB. Foto yang tersimpan ditargetkan sekitar 100–200 KB.</span><button type="submit" className="btn-primary" disabled={saving}><Send size={15}/>{saving?'Mengirim...':'Selesaikan Pengajuan'}</button></div>
    </form>}

    <div className="dashboard-panel">
      <header className="dashboard-panel-header"><div><h3 className="dashboard-panel-title">{adminMode?'Daftar Pengajuan Masuk':'Riwayat Pengajuan Saya'}</h3><p className="dashboard-panel-subtitle">{rows.length} pengajuan tercatat</p></div></header>
      {loading?<div className="empty-state">Memuat pengajuan...</div>:rows.length===0?<div className="empty-state"><ClipboardList size={25}/><p>{adminMode?'Belum ada pengajuan produk dari mitra.':'Belum ada pengajuan produk. Silakan isi formulir di atas.'}</p></div>:
      <div className="pa-list">{rows.map(row=><article className="pa-card" key={row.id}>
        <div className="pa-card-main">
          {row.photo_path && <a href={photoUrl(row.photo_path)} target="_blank" rel="noreferrer"><img className="pa-thumb" src={photoUrl(row.photo_path)} alt={row.product_name}/></a>}
          <div className="pa-card-copy"><div className="pa-title-line"><h4>{row.product_name}</h4><span className={statusClass(row.status)}>{STATUS_LABEL[row.status]}</span></div>
            {adminMode && <div className="pa-partner-contact">
              <p className="pa-partner">{row.umkm_partners?.business_name ?? 'Mitra'} · {row.umkm_partners?.owner_name ?? ''}</p>
              {row.umkm_partners?.phone?.trim() ? <a className="btn-secondary" href={(() => {
                const digits = row.umkm_partners.phone!.replace(/\D/g, '');
                const number = digits.startsWith('0') ? `62${digits.slice(1)}` : digits.startsWith('8') ? `62${digits}` : digits;
                const message = `Halo ${row.umkm_partners?.owner_name ?? ''}, saya Admin KDMP Tukum. Kami menghubungi terkait pengajuan produk ${row.product_name} dari usaha ${row.umkm_partners?.business_name ?? ''}. Terima kasih.`;
                return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
              })()} target="_blank" rel="noreferrer">Hubungi Mitra via WhatsApp</a> : <small className="pa-meta">Nomor WhatsApp mitra belum tersedia.</small>}
            </div>}
            <p className="pa-meta">{row.category||'Tanpa kategori'} · Harga diajukan {money.format(Number(row.proposed_base_price))}</p>
            {rowNeedsHalal(row.category) && <p className="pa-meta">Halal: {HALAL_LABEL[row.halal_status]}{row.halal_certificate_number? ` · ${row.halal_certificate_number}`:''}</p>}
            {row.description && <p className="pa-description">{row.description}</p>}
            <small className="pa-date">Diajukan {date(row.created_at)}</small>
            {row.admin_notes && <p className="pa-note"><strong>Catatan admin:</strong> {row.admin_notes}</p>}
            {row.survey_notes && <p className="pa-note"><strong>Catatan survei:</strong> {row.survey_notes}</p>}
          </div>
        </div>
        {adminMode && <div className="pa-review">
          <label className="stock-field">Perkembangan<select value={drafts[row.id]?.status??row.status} onChange={e=>setDrafts(prev=>({...prev,[row.id]:{...prev[row.id],status:e.target.value as ApplicationStatus}}))}><option value="submitted">Diajukan</option><option value="reviewing">Ditinjau</option><option value="survey">Survei</option><option value="eligible">Layak</option><option value="rejected">Ditolak</option></select></label>
          <label className="stock-field">Catatan Admin / Alasan Keputusan<textarea rows={2} value={drafts[row.id]?.admin_notes??''} onChange={e=>setDrafts(prev=>({...prev,[row.id]:{...prev[row.id],admin_notes:e.target.value}}))} placeholder="Catatan untuk mitra..."/></label>
          <label className="stock-field">Hasil / Catatan Survei<textarea rows={2} value={drafts[row.id]?.survey_notes??''} onChange={e=>setDrafts(prev=>({...prev,[row.id]:{...prev[row.id],survey_notes:e.target.value}}))} placeholder="Temuan survei, kelayakan tempat produksi, kebersihan, dan sebagainya."/></label>
          <button type="button" className="btn-primary" onClick={()=>void saveReview(row)} disabled={saving}><Upload size={15}/>Simpan Perkembangan</button>
        </div>}
      </article>)}</div>}
    </div>
    {!adminMode && <p className="pa-footnote">Status pengajuan dapat dipantau di halaman ini. Produk yang dinyatakan layak belum otomatis masuk ke daftar produk aktif; admin akan mencatatnya setelah proses pemeriksaan dan penerimaan barang.</p>}
  </section>;
}
