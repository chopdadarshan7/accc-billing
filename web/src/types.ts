export interface Customer {
  id: string;
  name: string;
  gst_number: string;
  address: string;
  created_at?: string;
}

export interface Product {
  id: string;
  name: string;
  unit: string;
  price: number;
  gst_percent: number;
  created_at?: string;
}

export interface TeamMember {
  id: string;
  name: string;
  role: string;
  created_at?: string;
}

export interface InvoiceItem {
  id?: string;
  invoice_id?: string;
  product_id: string;
  product_name: string;
  unit: string;
  quantity: number;
  unit_price: number;
  gst_percent: number;
  line_total: number;
}

export interface Invoice {
  id: string;
  invoice_number: string;
  customer_id: string;
  team_member_id: string;
  subtotal: number;
  gst_total: number;
  grand_total: number;
  created_at: string;
  items: InvoiceItem[];
}
