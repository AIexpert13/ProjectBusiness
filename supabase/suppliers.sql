-- IntentHarbour supplier management
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  company_name text not null,
  contact_name text not null,
  email text not null,
  phone text,
  website_url text,
  services text not null default '',
  locations text not null default '',
  status text not null default 'prospect' check (status in ('prospect','active','paused','inactive')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.supplier_websites (
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  website_id uuid not null references public.website_projects(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (supplier_id, website_id)
);
alter table public.leads add column if not exists supplier_id uuid references public.suppliers(id) on delete set null;
create index if not exists suppliers_status_idx on public.suppliers(status);
create index if not exists supplier_websites_website_idx on public.supplier_websites(website_id);
create index if not exists leads_supplier_id_idx on public.leads(supplier_id);
alter table public.suppliers enable row level security;
alter table public.supplier_websites enable row level security;
-- Access is through authenticated admin API using the server-side service role.
