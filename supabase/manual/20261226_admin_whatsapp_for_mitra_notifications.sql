-- Izinkan akun mitra mengambil hanya nomor WhatsApp resmi admin untuk tautan notifikasi pengajuan.
create or replace function public.get_admin_whatsapp_phone()
returns text
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select nullif(btrim(phone), '')
  from public.admin_contact_profile
  where id = 1
  limit 1;
$$;

revoke all on function public.get_admin_whatsapp_phone() from public;
revoke all on function public.get_admin_whatsapp_phone() from anon;
grant execute on function public.get_admin_whatsapp_phone() to authenticated;
