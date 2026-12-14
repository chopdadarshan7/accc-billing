-- Billing & Invoice Management Schema for Supabase (PostgreSQL)
-- Run this in your Supabase SQL Editor.

create extension if not exists "pgcrypto";

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  gst_number text not null default '',
  address text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  unit text not null default 'pcs',
  price numeric(12, 2) not null default 0,
  gst_percent numeric(5, 2) not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.team_members (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  role text not null default 'Staff',
  created_at timestamptz not null default now()
);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  customer_id uuid not null references public.customers(id) on delete restrict,
  team_member_id uuid not null references public.team_members(id) on delete restrict,
  subtotal numeric(12, 2) not null default 0,
  gst_total numeric(12, 2) not null default 0,
  grand_total numeric(12, 2) not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  product_name text not null,
  unit text not null,
  quantity numeric(12, 2) not null,
  unit_price numeric(12, 2) not null,
  gst_percent numeric(5, 2) not null default 0,
  line_total numeric(12, 2) not null
);

-- Enable RLS with open policies (tighten for production auth)
alter table public.customers enable row level security;
alter table public.products enable row level security;
alter table public.team_members enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;

create policy "Allow all on customers" on public.customers for all using (true) with check (true);
create policy "Allow all on products" on public.products for all using (true) with check (true);
create policy "Allow all on team_members" on public.team_members for all using (true) with check (true);
create policy "Allow all on invoices" on public.invoices for all using (true) with check (true);
create policy "Allow all on invoice_items" on public.invoice_items for all using (true) with check (true);
