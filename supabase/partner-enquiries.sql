-- IntentHarbour partnership enquiry form.
-- Safe to run against an existing partner_enquiries table.
create extension if not exists pgcrypto;

create table if not exists public.partner_enquiries (
  id uuid primary key default gen_random_uuid(),
  contact_name text not null default '',
  business_name text not null default '',
  email text not null,
  phone text,
  industry_services text not null default '',
  message text not null default '',
  source text not null default 'intentharbour-homepage',
  status text not null default 'new' check (status in ('new','contacted','qualified','closed')),
  created_at timestamptz not null default now()
);

alter table public.partner_enquiries
  add column if not exists contact_name text not null default '',
  add column if not exists business_name text not null default '',
  add column if not exists phone text,
  add column if not exists industry_services text not null default '',
  add column if not exists message text not null default '';

alter table public.partner_enquiries enable row level security;

-- Public submissions are inserted only by the server API using the
-- Supabase service-role key. Do not add an anonymous insert policy.
