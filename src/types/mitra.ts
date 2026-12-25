export type PartnerStatus = 'pending' | 'active' | 'rejected' | 'inactive';

export interface UmkmPartner {
  id: string;
  user_id: string | null;
  business_name: string;
  owner_name: string;
  email: string;
  phone: string | null;
  address: string | null;
  business_type: string | null;
  status: PartnerStatus;
  rejection_reason: string | null;
  status_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface PartnerFormValues {
  business_name: string;
  owner_name: string;
  email: string;
  phone: string;
  address: string;
  business_type: string;
}
