-- IntentHarbour initial multi-site schema
create extension if not exists pgcrypto;

create table if not exists public.industries (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  industry_id uuid not null references public.industries(id) on delete restrict,
  name text not null,
  slug text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(industry_id, slug)
);

create table if not exists public.sites (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  domain text unique,
  slug text not null unique,
  country_code text not null default 'GB',
  status text not null default 'draft' check (status in ('draft','active','paused','archived')),
  created_at timestamptz not null default now()
);

create table if not exists public.site_services (
  site_id uuid not null references public.sites(id) on delete cascade,
  service_id uuid not null references public.services(id) on delete cascade,
  primary key(site_id, service_id)
);

create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  company_name text not null,
  contact_name text,
  email text not null,
  phone text,
  website text,
  status text not null default 'prospect' check (status in ('prospect','onboarding','active','paused','rejected')),
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.supplier_coverage (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  service_id uuid not null references public.services(id) on delete cascade,
  postcode_prefix text,
  town text,
  exclusive boolean not null default false,
  unique(supplier_id, service_id, postcode_prefix, town)
);

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites(id) on delete set null,
  service_id uuid references public.services(id) on delete set null,
  customer_name text not null,
  email text not null,
  phone text,
  postcode text,
  location text,
  job_description text not null,
  preferred_timing text,
  consent_to_share boolean not null default false,
  consent_text_version text,
  source_url text,
  status text not null default 'new' check (status in ('new','reviewing','qualified','assigned','converted','rejected','duplicate')),
  created_at timestamptz not null default now()
);

create table if not exists public.lead_assignments (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  status text not null default 'offered' check (status in ('offered','accepted','declined','delivered','disputed','refunded')),
  price_gbp numeric(10,2),
  offered_at timestamptz not null default now(),
  responded_at timestamptz,
  unique(lead_id, supplier_id)
);

create table if not exists public.commercial_agreements (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  service_id uuid references public.services(id) on delete set null,
  site_id uuid references public.sites(id) on delete set null,
  model text not null check (model in ('per_lead','monthly','hybrid')),
  monthly_fee_gbp numeric(10,2) not null default 0,
  lead_fee_gbp numeric(10,2) not null default 0,
  starts_on date,
  ends_on date,
  status text not null default 'draft' check (status in ('draft','active','ended')),
  created_at timestamptz not null default now()
);

create table if not exists public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  agent_name text not null,
  task_type text not null,
  status text not null default 'queued' check (status in ('queued','running','needs_approval','completed','failed','cancelled')),
  input_summary jsonb not null default '{}'::jsonb,
  output_summary jsonb not null default '{}'::jsonb,
  requires_human_approval boolean not null default true,
  approved_by uuid references auth.users(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

-- Public website submissions are accepted through a server-side route.
-- Keep all operational tables private to authenticated administrators.
alter table public.industries enable row level security;
alter table public.services enable row level security;
alter table public.sites enable row level security;
alter table public.site_services enable row level security;
alter table public.suppliers enable row level security;
alter table public.supplier_coverage enable row level security;
alter table public.leads enable row level security;
alter table public.lead_assignments enable row level security;
alter table public.commercial_agreements enable row level security;
alter table public.agent_runs enable row level security;

-- No anon policies are intentionally created. Server-side service-role access
-- is required for ingestion; never expose SUPABASE_SERVICE_ROLE_KEY to clients.
