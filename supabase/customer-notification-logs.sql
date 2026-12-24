-- Customer enquiry confirmation email audit trail
create table if not exists public.customer_notification_logs (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  recipient_email text not null,
  status text not null default 'pending'
    check (status in ('pending','sent','failed')),
  provider_message_id text,
  error_message text,
  attempted_at timestamptz not null default now(),
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  constraint customer_notification_logs_lead_unique unique (lead_id)
);

create index if not exists customer_notification_logs_created_idx
  on public.customer_notification_logs (created_at desc);

alter table public.customer_notification_logs enable row level security;
revoke all on public.customer_notification_logs from anon, authenticated;
