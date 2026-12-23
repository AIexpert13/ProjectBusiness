-- IntentHarbour website portfolio
-- Run once in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.website_projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  industry text not null,
  domain text,
  target_locations text not null default '',
  status text not null default 'planning' check (status in ('planning','active','paused')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.website_projects enable row level security;
-- Access is through the authenticated, allowlisted server API using service role.
-- Do not add public or anonymous policies.
