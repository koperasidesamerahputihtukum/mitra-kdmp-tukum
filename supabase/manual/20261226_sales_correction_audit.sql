ALTER TABLE public.sales ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'completed';
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='sales_status_check' AND conrelid='public.sales'::regclass) THEN
  ALTER TABLE public.sales ADD CONSTRAINT sales_status_check CHECK (status IN ('completed','voided'));
 END IF;
END $$;
CREATE TABLE IF NOT EXISTS public.sale_audit (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 sale_id uuid NOT NULL REFERENCES public.sales(id) ON DELETE RESTRICT,
 action text NOT NULL CHECK (action='void_sale'),
 invoice_number text NOT NULL, old_status text NOT NULL, new_status text NOT NULL,
 reason text NOT NULL CHECK (char_length(btrim(reason))>=10),
 sale_snapshot jsonb NOT NULL, items_snapshot jsonb NOT NULL,
 performed_by uuid NOT NULL REFERENCES auth.users(id), performed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.sale_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sale_audit FROM anon, authenticated;
GRANT SELECT ON public.sale_audit TO authenticated;
DROP POLICY IF EXISTS admin_select_sale_audit ON public.sale_audit;
CREATE POLICY admin_select_sale_audit ON public.sale_audit FOR SELECT TO authenticated
 USING (EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND role='admin_kdmp'));

CREATE OR REPLACE FUNCTION public.void_sale_with_audit(p_sale_id uuid,p_reason text)
RETURNS TABLE(sale_id uuid,invoice_number text,new_status text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog','public'
AS $function$
DECLARE v_sale public.sales%ROWTYPE; v_items jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND role='admin_kdmp') THEN
  RAISE EXCEPTION 'Hanya admin KDMP yang dapat mengoreksi penjualan.';
 END IF;
 IF p_reason IS NULL OR char_length(btrim(p_reason))<10 THEN RAISE EXCEPTION 'Alasan koreksi wajib minimal 10 karakter.'; END IF;
 SELECT * INTO v_sale FROM public.sales WHERE id=p_sale_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Transaksi penjualan tidak ditemukan.'; END IF;
 IF v_sale.status<>'completed' THEN RAISE EXCEPTION 'Hanya penjualan berstatus selesai yang dapat dikoreksi.'; END IF;
 SELECT COALESCE(jsonb_agg(to_jsonb(si) ORDER BY si.created_at,si.id),'[]'::jsonb) INTO v_items
 FROM public.sale_items si WHERE si.sale_id=p_sale_id;
 UPDATE public.sales SET status='voided',notes=concat_ws(E'\\n',NULLIF(notes,''),'[KOREKSI PEMBATALAN] '||btrim(p_reason)) WHERE id=p_sale_id;
 INSERT INTO public.sale_audit(sale_id,action,invoice_number,old_status,new_status,reason,sale_snapshot,items_snapshot,performed_by)
 VALUES(v_sale.id,'void_sale',v_sale.invoice_number,v_sale.status,'voided',btrim(p_reason),to_jsonb(v_sale),v_items,auth.uid());
 RETURN QUERY SELECT v_sale.id,v_sale.invoice_number,'voided'::text;
END;$function$;
REVOKE ALL ON FUNCTION public.void_sale_with_audit(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.void_sale_with_audit(uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.record_partner_payment(
 p_partner_id uuid,p_amount numeric,p_payment_method text DEFAULT NULL,
 p_reference_number text DEFAULT NULL,p_notes text DEFAULT NULL,p_payment_date date DEFAULT CURRENT_DATE
) RETURNS TABLE(payment_id uuid,remaining_balance numeric)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog','public'
AS $function$
DECLARE v_income numeric:=0; v_paid numeric:=0; v_remaining numeric:=0; v_payment_id uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND role='admin_kdmp') THEN
  RAISE EXCEPTION 'Hanya admin KDMP yang dapat mencatat pembayaran.';
 END IF;
 IF p_amount IS NULL OR p_amount<=0 THEN RAISE EXCEPTION 'Nominal pembayaran harus lebih dari 0.'; END IF;
 PERFORM 1 FROM public.umkm_partners WHERE id=p_partner_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Mitra tidak ditemukan.'; END IF;
 SELECT COALESCE(SUM(si.base_price*si.quantity),0) INTO v_income
 FROM public.sale_items si JOIN public.sales s ON s.id=si.sale_id
 WHERE si.partner_id=p_partner_id AND s.status='completed';
 SELECT COALESCE(SUM(total_amount),0) INTO v_paid FROM public.partner_payments
 WHERE partner_id=p_partner_id AND status='approved';
 v_remaining:=v_income-v_paid;
 IF p_amount>v_remaining THEN RAISE EXCEPTION 'Pembayaran melebihi saldo. Saldo tersedia: %',v_remaining; END IF;
 INSERT INTO public.partner_payments(partner_id,payment_number,total_amount,payment_date,payment_method,reference_number,status,notes,approved_by)
 VALUES(p_partner_id,'PAY-'||TO_CHAR(CURRENT_DATE,'YYYYMMDD')||'-'||UPPER(SUBSTRING(REPLACE(gen_random_uuid()::TEXT,'-','') FROM 1 FOR 8)),
 p_amount,COALESCE(p_payment_date,CURRENT_DATE)::timestamptz,p_payment_method,p_reference_number,'approved',p_notes,auth.uid())
 RETURNING id INTO v_payment_id;
 RETURN QUERY SELECT v_payment_id,v_remaining-p_amount;
END;$function$;
REVOKE ALL ON FUNCTION public.record_partner_payment(uuid,numeric,text,text,text,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.record_partner_payment(uuid,numeric,text,text,text,date) TO authenticated;
