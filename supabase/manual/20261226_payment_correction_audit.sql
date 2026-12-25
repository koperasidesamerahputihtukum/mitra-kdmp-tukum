-- Koreksi pembayaran mitra dengan jejak audit.
-- Jalankan sekali di Supabase SQL Editor sebelum menggunakan tombol koreksi di aplikasi.

begin;

create table if not exists public.partner_payment_audit (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.partner_payments(id) on delete restrict,
  action text not null check (action in ('void_approved_payment')),
  old_status text not null,
  new_status text not null,
  reason text not null check (length(btrim(reason)) >= 10),
  performed_by uuid not null references auth.users(id),
  performed_at timestamptz not null default now()
);

alter table public.partner_payment_audit enable row level security;
revoke all on public.partner_payment_audit from anon;
revoke all on public.partner_payment_audit from authenticated;
grant select on public.partner_payment_audit to authenticated;

drop policy if exists admin_select_partner_payment_audit on public.partner_payment_audit;
create policy admin_select_partner_payment_audit
on public.partner_payment_audit
for select to authenticated
using (
  exists (
    select 1 from public.user_roles ur
    where ur.user_id = auth.uid()
      and ur.role = 'admin_kdmp'
  )
);

create or replace function public.void_approved_partner_payment(
  p_payment_id uuid,
  p_reason text
)
returns table(payment_id uuid, payment_number text, new_status text)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_payment public.partner_payments%rowtype;
begin
  if auth.uid() is null or not exists (
    select 1 from public.user_roles ur
    where ur.user_id = auth.uid()
      and ur.role = 'admin_kdmp'
  ) then
    raise exception 'Akses ditolak: hanya Admin KDMP yang dapat mengoreksi pembayaran.';
  end if;

  if p_reason is null or length(btrim(p_reason)) < 10 then
    raise exception 'Alasan koreksi wajib diisi minimal 10 karakter.';
  end if;

  select * into v_payment
  from public.partner_payments
  where id = p_payment_id
  for update;

  if not found then
    raise exception 'Data pembayaran tidak ditemukan.';
  end if;

  if v_payment.status <> 'approved' then
    raise exception 'Hanya pembayaran berstatus Disahkan yang dapat dikoreksi.';
  end if;

  update public.partner_payments
  set status = 'rejected',
      notes = concat_ws(E'\\n', nullif(notes, ''), '[KOREKSI] ' || btrim(p_reason))
  where id = p_payment_id;

  insert into public.partner_payment_audit (
    payment_id, action, old_status, new_status, reason, performed_by
  ) values (
    p_payment_id, 'void_approved_payment', v_payment.status, 'rejected',
    btrim(p_reason), auth.uid()
  );

  return query select v_payment.id, v_payment.payment_number, 'rejected'::text;
end;
$$;

revoke all on function public.void_approved_partner_payment(uuid, text) from public;
revoke all on function public.void_approved_partner_payment(uuid, text) from anon;
grant execute on function public.void_approved_partner_payment(uuid, text) to authenticated;

commit;
