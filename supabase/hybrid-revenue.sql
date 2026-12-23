-- IntentHarbour hybrid supplier revenue foundation
-- Run in Supabase SQL Editor. Safe to re-run.
-- A lead is billable only after the supplier explicitly accepts it as genuine and usable.

create table if not exists public.supplier_commercial_terms (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null unique references public.suppliers(id) on delete cascade,
  monthly_fee numeric(12,2) not null default 0 check (monthly_fee >= 0),
  qualified_lead_fee numeric(12,2) not null default 0 check (qualified_lead_fee >= 0),
  currency text not null default 'GBP' check (currency = 'GBP'),
  billing_start_date date,
  billing_status text not null default 'active'
    check (billing_status = any (array['active','paused','ended']::text[])),
  billing_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.supplier_lead_tracking
  add column if not exists supplier_accepted boolean not null default false,
  add column if not exists accepted_at timestamptz,
  add column if not exists acceptance_note text;

create table if not exists public.supplier_revenue_entries (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  lead_id uuid references public.leads(id) on delete restrict,
  entry_type text not null check (entry_type = any (array['qualified_lead','monthly_fee']::text[])),
  description text not null,
  amount numeric(12,2) not null check (amount >= 0),
  currency text not null default 'GBP' check (currency = 'GBP'),
  period_start date,
  period_end date,
  entry_status text not null default 'pending'
    check (entry_status = any (array['pending','invoiced','paid','void']::text[])),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint supplier_revenue_lead_required
    check (entry_type <> 'qualified_lead' or lead_id is not null)
);

create unique index if not exists supplier_revenue_one_lead_charge
  on public.supplier_revenue_entries(lead_id)
  where entry_type = 'qualified_lead';

create index if not exists supplier_revenue_supplier_idx
  on public.supplier_revenue_entries(supplier_id, created_at desc);
create index if not exists supplier_revenue_status_idx
  on public.supplier_revenue_entries(entry_status);

alter table public.supplier_commercial_terms enable row level security;
alter table public.supplier_revenue_entries enable row level security;
-- No direct client policies. Access will be restricted to authenticated server-side admin routes.
