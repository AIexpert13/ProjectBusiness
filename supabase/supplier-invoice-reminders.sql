-- IntentHarbour supplier invoice reminder audit
create table if not exists public.supplier_invoice_reminder_logs (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.supplier_invoices(id) on delete cascade,
  recipient_email text not null,
  status text not null default 'pending'
    check (status in ('pending','sent','failed')),
  attempted_at timestamptz not null default now(),
  sent_at timestamptz,
  provider_message_id text,
  error_message text,
  created_at timestamptz not null default now()
);

create index if not exists supplier_invoice_reminder_logs_invoice_idx
  on public.supplier_invoice_reminder_logs(invoice_id, attempted_at desc);

alter table public.supplier_invoice_reminder_logs enable row level security;

revoke all on public.supplier_invoice_reminder_logs from anon, authenticated;
grant all on public.supplier_invoice_reminder_logs to service_role;
