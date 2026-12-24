-- IntentHarbour invoice email audit trail
-- Run once in Supabase SQL Editor. Safe to re-run.

create table if not exists public.supplier_invoice_email_logs (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.supplier_invoices(id) on delete cascade,
  recipient_email text not null,
  status text not null default 'pending'
    check (status in ('pending','sent','failed')),
  provider text not null default 'resend',
  provider_message_id text,
  error_message text,
  attempted_at timestamptz not null default now(),
  sent_at timestamptz
);

create index if not exists supplier_invoice_email_logs_invoice_idx
  on public.supplier_invoice_email_logs(invoice_id, attempted_at desc);

alter table public.supplier_invoice_email_logs enable row level security;
-- Admin API accesses this table using the service role key. No public policies.
