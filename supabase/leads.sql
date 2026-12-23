-- IntentHarbour lead management
-- Run in Supabase SQL Editor after website-projects.sql.

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  website_id uuid references public.website_projects(id) on delete set null,
  customer_name text not null,
  business_name text,
  email text not null,
  phone text,
  service_required text not null,
  location text,
  message text not null default '',
  source text not null default 'manual',
  status text not null default 'new' check (status in ('new','contacted','qualified','sent_to_supplier','won','lost')),
  supplier_name text,
  estimated_value numeric(12,2),
  consent_to_share boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists leads_created_at_idx on public.leads(created_at desc);
create index if not exists leads_website_id_idx on public.leads(website_id);
create index if not exists leads_status_idx on public.leads(status);

alter table public.leads enable row level security;
-- No public policies. Public enquiries are validated and inserted by the server endpoint.
-- Admin reads and updates go through the allowlisted server API using the service role.
