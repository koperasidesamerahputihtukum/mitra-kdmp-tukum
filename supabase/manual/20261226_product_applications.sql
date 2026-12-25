-- Modul Pengajuan Produk Mitra UMKM KDMP Tukum
-- Jalankan sekali di Supabase SQL Editor sebelum mengaktifkan menu.

CREATE TABLE IF NOT EXISTS public.product_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.umkm_partners(id) ON DELETE RESTRICT,
  product_name text NOT NULL CHECK (char_length(trim(product_name)) BETWEEN 2 AND 120),
  category text,
  description text,
  proposed_base_price numeric(14,2) NOT NULL CHECK (proposed_base_price > 0),
  halal_status text NOT NULL DEFAULT 'not_yet' CHECK (halal_status IN ('certified','not_yet','in_process')),
  halal_certificate_number text,
  photo_path text,
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','reviewing','survey','eligible','rejected')),
  admin_notes text,
  survey_notes text,
  reviewed_by uuid REFERENCES auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_applications_halal_number_check CHECK (halal_status <> 'certified' OR nullif(trim(halal_certificate_number),'') IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS product_applications_partner_created_idx
  ON public.product_applications(partner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS product_applications_status_created_idx
  ON public.product_applications(status, created_at DESC);

ALTER TABLE public.product_applications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.product_applications FROM anon;
GRANT SELECT, INSERT ON public.product_applications TO authenticated;
GRANT UPDATE ON public.product_applications TO authenticated;

DROP POLICY IF EXISTS product_applications_partner_select ON public.product_applications;
CREATE POLICY product_applications_partner_select ON public.product_applications
FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.umkm_partners p WHERE p.id = partner_id AND p.user_id = auth.uid())
  OR EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'admin_kdmp')
);

DROP POLICY IF EXISTS product_applications_partner_insert ON public.product_applications;
CREATE POLICY product_applications_partner_insert ON public.product_applications
FOR INSERT TO authenticated WITH CHECK (
  status = 'submitted'
  AND admin_notes IS NULL AND survey_notes IS NULL AND reviewed_by IS NULL
  AND EXISTS (SELECT 1 FROM public.umkm_partners p WHERE p.id = partner_id AND p.user_id = auth.uid() AND p.status = 'active')
);

DROP POLICY IF EXISTS product_applications_admin_update ON public.product_applications;
CREATE POLICY product_applications_admin_update ON public.product_applications
FOR UPDATE TO authenticated USING (
  EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'admin_kdmp')
) WITH CHECK (
  EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'admin_kdmp')
);

-- Foto produk bersifat publik (hanya foto produk, bukan dokumen pribadi).
-- Upload hanya diizinkan ke folder UUID mitra yang sedang login.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('product-application-photos','product-application-photos',true,10485760,ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO UPDATE SET public = true, file_size_limit = 10485760,
  allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp'];

DROP POLICY IF EXISTS product_application_photo_upload ON storage.objects;
CREATE POLICY product_application_photo_upload ON storage.objects
FOR INSERT TO authenticated WITH CHECK (
  bucket_id = 'product-application-photos'
  AND EXISTS (
    SELECT 1 FROM public.umkm_partners p
    WHERE p.id::text = (storage.foldername(name))[1]
      AND p.user_id = auth.uid() AND p.status = 'active'
  )
);

DROP POLICY IF EXISTS product_application_photo_admin_delete ON storage.objects;
CREATE POLICY product_application_photo_admin_delete ON storage.objects
FOR DELETE TO authenticated USING (
  bucket_id = 'product-application-photos'
  AND EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'admin_kdmp')
);

-- Tidak memberi mitra hak UPDATE/DELETE pada pengajuan yang sudah dikirim.
