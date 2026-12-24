-- Supplier notification audit trail
create table if not exists public.supplier_notification_logs (
  id uuid primary key default gen_random_uuid(),
  notification_type text not null,
  lead_id uuid not null references public.leads(id) on delete cascade,
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  recipient_email text not null,
  status text not null default 'pending'
    check (status in ('pending','sent','failed')),
  provider_message_id text,
  error_message text,
  attempted_at timestamptz not null default now(),
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  constraint supplier_notification_logs_unique
    unique (notification_type, lead_id, supplier_id)
);

create index if not exists supplier_notification_logs_supplier_created_idx
  on public.supplier_notification_logs (supplier_id, created_at desc);

alter table public.supplier_notification_logs enable row level security;
revoke all on public.supplier_notification_logs from anon, authenticated;
