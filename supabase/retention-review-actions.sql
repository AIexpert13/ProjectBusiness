-- IntentHarbour manual data-retention review register
-- Run once in Supabase SQL Editor. Safe to re-run.
-- This records administrator decisions only. It does not alter or delete source records.

create table if not exists public.retention_review_actions (
  id uuid primary key default gen_random_uuid(),
  record_type text not null
    check (record_type in ('customer_enquiry', 'partnership_enquiry', 'supplier_prospect')),
  record_id uuid not null,
  decision text not null
    check (decision in ('retain', 'approved_for_anonymisation', 'legal_hold')),
  reason text not null,
  reviewed_by text not null,
  reviewed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists retention_review_actions_record_idx
  on public.retention_review_actions(record_type, record_id, reviewed_at desc);

create index if not exists retention_review_actions_reviewed_at_idx
  on public.retention_review_actions(reviewed_at desc);

alter table public.retention_review_actions enable row level security;

-- No direct access for anon or authenticated users.
-- The admin API writes and reads this register using the server-side service role.
revoke all on table public.retention_review_actions from public, anon, authenticated;
grant select, insert on table public.retention_review_actions to service_role;
