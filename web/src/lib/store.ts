import { supabase } from './supabase';
import type { Customer, Invoice, InvoiceItem, Product, TeamMember } from '../types';

const LS_KEY = 'accc_billing_v1';

interface LocalDb {
  customers: Customer[];
  products: Product[];
  teamMembers: TeamMember[];
  invoices: Invoice[];
}

function readLocal(): LocalDb {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) return JSON.parse(raw) as LocalDb;
  } catch {
    // ignore corrupt localStorage
  }
  return { customers: [], products: [], teamMembers: [], invoices: [] };
}

function writeLocal(db: LocalDb): void {
  localStorage.setItem(LS_KEY, JSON.stringify(db));
}

export async function fetchAllData(): Promise<LocalDb> {
  if (!supabase) return readLocal();

  const [cRes, pRes, tRes, iRes, itemRes] = await Promise.all([
    supabase.from('customers').select('*').order('created_at', { ascending: false }),
    supabase.from('products').select('*').order('created_at', { ascending: false }),
    supabase.from('team_members').select('*').order('created_at', { ascending: false }),
    supabase.from('invoices').select('*').order('created_at', { ascending: false }),
    supabase.from('invoice_items').select('*'),
  ]);

  if (cRes.error) throw cRes.error;
  if (pRes.error) throw pRes.error;
  if (tRes.error) throw tRes.error;
  if (iRes.error) throw iRes.error;
  if (itemRes.error) throw itemRes.error;

  const itemsByInvoice = new Map<string, InvoiceItem[]>();
  for (const item of itemRes.data ?? []) {
    const list = itemsByInvoice.get(item.invoice_id) ?? [];
    list.push(item as InvoiceItem);
    itemsByInvoice.set(item.invoice_id, list);
  }

  return {
    customers: (cRes.data ?? []) as Customer[],
    products: (pRes.data ?? []) as Product[],
    teamMembers: (tRes.data ?? []) as TeamMember[],
    invoices: (iRes.data ?? []).map((inv) => ({
      ...(inv as Omit<Invoice, 'items'>),
      items: itemsByInvoice.get(inv.id) ?? [],
    })),
  };
}

export async function addCustomer(input: Omit<Customer, 'id' | 'created_at'>): Promise<Customer> {
  if (!supabase) {
    const db = readLocal();
    const row: Customer = { ...input, id: crypto.randomUUID(), created_at: new Date().toISOString() };
    db.customers.unshift(row);
    writeLocal(db);
    return row;
  }
  const { data, error } = await supabase.from('customers').insert(input).select().single();
  if (error) throw error;
  return data as Customer;
}

export async function deleteCustomer(id: string): Promise<void> {
  if (!supabase) {
    const db = readLocal();
    db.customers = db.customers.filter((c) => c.id !== id);
    writeLocal(db);
    return;
  }
  const { error } = await supabase.from('customers').delete().eq('id', id);
  if (error) throw error;
}

export async function addProduct(input: Omit<Product, 'id' | 'created_at'>): Promise<Product> {
  if (!supabase) {
    const db = readLocal();
    const row: Product = { ...input, id: crypto.randomUUID(), created_at: new Date().toISOString() };
    db.products.unshift(row);
    writeLocal(db);
    return row;
  }
  const { data, error } = await supabase.from('products').insert(input).select().single();
  if (error) throw error;
  return data as Product;
}

export async function deleteProduct(id: string): Promise<void> {
  if (!supabase) {
    const db = readLocal();
    db.products = db.products.filter((p) => p.id !== id);
    writeLocal(db);
    return;
  }
  const { error } = await supabase.from('products').delete().eq('id', id);
  if (error) throw error;
}

export async function addTeamMember(input: Omit<TeamMember, 'id' | 'created_at'>): Promise<TeamMember> {
  if (!supabase) {
    const db = readLocal();
    const row: TeamMember = { ...input, id: crypto.randomUUID(), created_at: new Date().toISOString() };
    db.teamMembers.unshift(row);
    writeLocal(db);
    return row;
  }
  const { data, error } = await supabase.from('team_members').insert(input).select().single();
  if (error) throw error;
  return data as TeamMember;
}

export async function deleteTeamMember(id: string): Promise<void> {
  if (!supabase) {
    const db = readLocal();
    db.teamMembers = db.teamMembers.filter((t) => t.id !== id);
    writeLocal(db);
    return;
  }
  const { error } = await supabase.from('team_members').delete().eq('id', id);
  if (error) throw error;
}

export async function createInvoice(input: {
  customer_id: string;
  team_member_id: string;
  items: InvoiceItem[];
  subtotal: number;
  gst_total: number;
  grand_total: number;
}): Promise<Invoice> {
  const invoice_number = `INV-${Date.now().toString().slice(-6)}`;

  if (!supabase) {
    const db = readLocal();
    const invoice: Invoice = {
      id: crypto.randomUUID(),
      invoice_number,
      customer_id: input.customer_id,
      team_member_id: input.team_member_id,
      subtotal: input.subtotal,
      gst_total: input.gst_total,
      grand_total: input.grand_total,
      created_at: new Date().toISOString(),
      items: input.items,
    };
    db.invoices.unshift(invoice);
    writeLocal(db);
    return invoice;
  }

  const { data: inv, error: invErr } = await supabase
    .from('invoices')
    .insert({
      invoice_number,
      customer_id: input.customer_id,
      team_member_id: input.team_member_id,
      subtotal: input.subtotal,
      gst_total: input.gst_total,
      grand_total: input.grand_total,
    })
    .select()
    .single();
  if (invErr) throw invErr;

  const itemRows = input.items.map((it) => ({ ...it, invoice_id: inv.id }));
  const { data: savedItems, error: itemErr } = await supabase
    .from('invoice_items')
    .insert(itemRows)
    .select();
  if (itemErr) throw itemErr;

  return { ...(inv as Omit<Invoice, 'items'>), items: (savedItems ?? []) as InvoiceItem[] };
}

export async function seedSampleData(): Promise<LocalDb> {
  const sampleCustomers = [
    { name: 'Patel Enterprises', gst_number: '24AABCP1234F1Z5', address: '12 GIDC Estate, Ahmedabad, Gujarat' },
    { name: 'Shreeji Hardware & Co.', gst_number: '24AADCS5678K1Z2', address: '45 Ring Road, Surat, Gujarat' },
  ];
  const sampleProducts = [
    { name: 'Industrial Lubricant Oil', unit: 'liter', price: 320, gst_percent: 18 },
    { name: 'Heavy Duty Bearing', unit: 'pcs', price: 450, gst_percent: 18 },
    { name: 'Packaging Stretch Film', unit: 'box', price: 1200, gst_percent: 12 },
  ];
  const sampleTeam = [
    { name: 'Rahul Shah', role: 'Senior Sales' },
    { name: 'Priya Mehta', role: 'Account Manager' },
  ];

  await Promise.all([
    ...sampleCustomers.map((c) => addCustomer(c)),
    ...sampleProducts.map((p) => addProduct(p)),
    ...sampleTeam.map((t) => addTeamMember(t)),
  ]);
  return fetchAllData();
}
