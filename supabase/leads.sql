-- IntentHarbour lead management schema upgrade
-- Safe to run against either the original leads table or a new installation.
-- Existing lead records and original columns are preserved.

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  website_id uuid references public.website_projects(id) on delete set null,
  customer_name text not null,
  business_name text,
  email text not null,
  phone text,
  service_required text,
  job_description text,
  location text,
  message text not null default '',
  source text not null default 'manual',
  status text not null default 'new',
  supplier_name text,
  estimated_value numeric(12,2),
  consent_to_share boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Add dashboard fields to an existing/original leads table without removing data.
alter table public.leads add column if not exists website_id uuid references public.website_projects(id) on delete set null;
alter table public.leads add column if not exists business_name text;
alter table public.leads add column if not exists service_required text;
alter table public.leads add column if not exists job_description text;
alter table public.leads add column if not exists message text not null default '';
alter table public.leads add column if not exists source text not null default 'website';
alter table public.leads add column if not exists supplier_name text;
alter table public.leads add column if not exists estimated_value numeric(12,2);
alter table public.leads add column if not exists updated_at timestamptz not null default now();

-- Backfill the new dashboard service field from the original required field.
update public.leads
set service_required = coalesce(nullif(trim(job_description), ''), 'Not specified')
where service_required is null or trim(service_required) = '';

-- Keep both the original required job_description and the dashboard service field
-- populated, so old and new lead-capture paths can coexist.
update public.leads
set job_description = coalesce(nullif(trim(service_required), ''), 'Not specified')
where job_description is null or trim(job_description) = '';

alter table public.leads alter column service_required set not null;

-- The original workflow and the newer HQ workflow are both accepted.
alter table public.leads drop constraint if exists leads_status_check;
alter table public.leads add constraint leads_status_check
check (status = any (array[
  'new','reviewing','contacted','qualified','assigned','sent_to_supplier',
  'converted','won','rejected','duplicate','lost'
]::text[]));

create index if not exists leads_created_at_idx on public.leads(created_at desc);
create index if not exists leads_website_id_idx on public.leads(website_id);
create index if not exists leads_status_idx on public.leads(status);

alter table public.leads enable row level security;
-- No public policies. Public enquiries are validated and inserted by the server endpoint.
-- Admin reads and updates go through the allowlisted server API using the service role.
