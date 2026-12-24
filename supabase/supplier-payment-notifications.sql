-- IntentHarbour supplier payment notification audit
-- Run once in Supabase SQL Editor. Safe to re-run.

create table if not exists public.supplier_invoice_payment_notification_logs (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.supplier_invoice_payments(id) on delete cascade,
  invoice_id uuid not null references public.supplier_invoices(id) on delete cascade,
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  recipient_email text not null,
  status text not null default 'pending'
    check (status in ('pending','sent','failed')),
  provider_message_id text,
  error_message text,
  attempted_at timestamptz not null default now(),
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  constraint supplier_invoice_payment_notification_once unique (payment_id)
);

create index if not exists supplier_invoice_payment_notification_invoice_idx
  on public.supplier_invoice_payment_notification_logs(invoice_id, attempted_at desc);

alter table public.supplier_invoice_payment_notification_logs enable row level security;
revoke all on public.supplier_invoice_payment_notification_logs from anon, authenticated;
