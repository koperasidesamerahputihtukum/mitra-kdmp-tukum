export type ProductStatus = 'pending' | 'approved' | 'rejected';
export type ProductMarginType = 'fixed' | 'percentage';

export interface ProductRecord {
  id: string;
  partner_id: string;
  product_name: string;
  category: string | null;
  description: string | null;
  base_price: number;
  margin_type: ProductMarginType;
  margin_value: number;
  consumer_price: number | null;
  status: ProductStatus;
  created_at: string;
  updated_at: string;
}

export interface ProductFormValues {
  partner_id: string;
  product_name: string;
  category: string;
  description: string;
  base_price: string;
  margin_type: ProductMarginType;
  margin_value: string;
}

export interface ProductPartnerOption {
  id: string;
  business_name: string;
}
