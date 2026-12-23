-- IntentHarbour supplier lead progress tracking
-- Run once in Supabase SQL Editor. Safe to re-run.

create table if not exists public.supplier_lead_tracking (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null unique references public.leads(id) on delete cascade,
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  status text not null default 'received',
  supplier_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint supplier_lead_tracking_status_check
    check (status = any (array['received','contacted','quotation_sent','won','lost']::text[]))
);

create index if not exists supplier_lead_tracking_supplier_idx
  on public.supplier_lead_tracking(supplier_id);

create index if not exists supplier_lead_tracking_status_idx
  on public.supplier_lead_tracking(status);

alter table public.supplier_lead_tracking enable row level security;
-- No direct client policies. All access is through authenticated server routes.
