-- Profil kontak admin terpusat dan izin edit profil mitra yang aman.
create table if not exists public.admin_contact_profile (
  id integer primary key default 1 check (id = 1),
  admin_name text not null default 'Admin KDMP Tukum',
  admin_title text not null default 'Petugas Koperasi',
  phone text not null default '',
  email text,
  organization_name text not null default 'Koperasi Desa Merah Putih Tukum',
  updated_at timestamptz not null default now()
);
insert into public.admin_contact_profile (id) values (1) on conflict (id) do nothing;
alter table public.admin_contact_profile enable row level security;
revoke all on public.admin_contact_profile from anon;
grant select, insert, update on public.admin_contact_profile to authenticated;
drop policy if exists admin_contact_profile_admin_all on public.admin_contact_profile;
create policy admin_contact_profile_admin_all on public.admin_contact_profile
for all to authenticated
using (exists (select 1 from public.user_roles r where r.user_id=auth.uid() and r.role='admin_kdmp'))
with check (exists (select 1 from public.user_roles r where r.user_id=auth.uid() and r.role='admin_kdmp'));

drop policy if exists mitra_update_own_profile on public.umkm_partners;
create policy mitra_update_own_profile on public.umkm_partners
for update to authenticated
using (user_id=auth.uid() and exists (select 1 from public.user_roles r where r.user_id=auth.uid() and r.role='mitra_umkm'))
with check (user_id=auth.uid() and exists (select 1 from public.user_roles r where r.user_id=auth.uid() and r.role='mitra_umkm'));

create or replace function public.protect_mitra_partner_profile()
returns trigger language plpgsql security definer set search_path=pg_catalog,public
as $$
begin
 if exists (select 1 from public.user_roles r where r.user_id=auth.uid() and r.role='mitra_umkm')
    and not exists (select 1 from public.user_roles r where r.user_id=auth.uid() and r.role='admin_kdmp') then
   if old.user_id is distinct from new.user_id
      or old.status is distinct from new.status
      or old.status_reason is distinct from new.status_reason
      or old.rejection_reason is distinct from new.rejection_reason
      or old.email is distinct from new.email
      or old.created_at is distinct from new.created_at then
     raise exception 'Mitra hanya boleh mengubah informasi profil usaha, bukan status atau data akun.';
   end if;
   if old.id is distinct from new.id then raise exception 'ID mitra tidak boleh diubah.'; end if;
   new.updated_at := now();
 end if;
 return new;
end;
$$;
drop trigger if exists protect_mitra_partner_profile_trigger on public.umkm_partners;
create trigger protect_mitra_partner_profile_trigger before update on public.umkm_partners
for each row execute function public.protect_mitra_partner_profile();
