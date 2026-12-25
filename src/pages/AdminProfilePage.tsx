import { useEffect, useState, type FormEvent } from 'react';
import { Save, RefreshCw, UserRound, Phone, Mail, Building2 } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface Profile { id:number; admin_name:string; admin_title:string; phone:string; email:string; organization_name:string; }
const EMPTY:Profile={id:1,admin_name:'Admin KDMP Tukum',admin_title:'Petugas Koperasi',phone:'',email:'',organization_name:'Koperasi Desa Merah Putih Tukum'};
export function AdminProfilePage(){
 const [form,setForm]=useState<Profile>(EMPTY); const [loading,setLoading]=useState(true); const [saving,setSaving]=useState(false); const [notice,setNotice]=useState('');
 const load=async()=>{if(!supabase)return;setLoading(true);const {data,error}=await supabase.from('admin_contact_profile').select('*').eq('id',1).maybeSingle();if(error)setNotice(error.message);else if(data)setForm({...EMPTY,...data});setLoading(false);};
 useEffect(()=>{void load();},[]);
 const submit=async(e:FormEvent)=>{e.preventDefault();if(!supabase)return;if(!form.admin_name.trim()||!form.phone.trim()){setNotice('Nama petugas dan nomor WhatsApp wajib diisi.');return;}setSaving(true);setNotice('');const {error}=await supabase.from('admin_contact_profile').upsert({...form,id:1,updated_at:new Date().toISOString()},{onConflict:'id'});setSaving(false);setNotice(error?error.message:'Profil admin berhasil disimpan. Semua tautan WhatsApp akan memakai nomor terbaru.');};
 return <section className="dashboard-panel"><header className="dashboard-panel-header"><div><h2 className="dashboard-panel-title">Profil Admin & Kontak</h2><p className="dashboard-panel-subtitle">Identitas petugas yang digunakan pada pesan WhatsApp kepada mitra.</p></div><button type="button" className="admin-refresh-btn" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/>{loading?'Memuat...':'Muat Ulang'}</button></header>
 <form onSubmit={submit}><div className="modal-body"><div className="modal-form-grid">
 <label className="form-field"><span className="form-label"><UserRound size={14}/> Nama Admin / Petugas *</span><input className="form-input" value={form.admin_name} onChange={e=>setForm({...form,admin_name:e.target.value})} required maxLength={100}/></label>
 <label className="form-field"><span className="form-label">Jabatan</span><input className="form-input" value={form.admin_title} onChange={e=>setForm({...form,admin_title:e.target.value})} maxLength={100}/></label>
 <label className="form-field"><span className="form-label"><Phone size={14}/> Nomor WhatsApp *</span><input className="form-input" type="tel" placeholder="08xxxxxxxxxx" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} required maxLength={25}/><small>Nomor ini menjadi identitas kontak resmi pada pesan WhatsApp.</small></label>
 <label className="form-field"><span className="form-label"><Mail size={14}/> Email Kontak</span><input className="form-input" type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} maxLength={150}/></label>
 <label className="form-field modal-field-full"><span className="form-label"><Building2 size={14}/> Nama Koperasi / Instansi</span><input className="form-input" value={form.organization_name} onChange={e=>setForm({...form,organization_name:e.target.value})} maxLength={150}/></label>
 </div>{notice&&<p className="stock-notice">{notice}</p>}</div><footer className="modal-footer"><button className="btn-primary" type="submit" disabled={saving||loading}><Save size={15}/>{saving?'Menyimpan...':'Simpan Profil Admin'}</button></footer></form>
 </section>;
}
