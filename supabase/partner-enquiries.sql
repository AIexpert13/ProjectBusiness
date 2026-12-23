create table if not exists public.partner_enquiries (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  source text not null default 'intentharbour-homepage',
  status text not null default 'new' check (status in ('new','contacted','qualified','closed')),
  created_at timestamptz not null default now()
);
alter table public.partner_enquiries enable row level security;
-- Inserts are performed by the server API using the service-role key.
