-- IntentHarbour supplier invoicing
-- Run once in Supabase SQL Editor. Safe to re-run.

create sequence if not exists public.supplier_invoice_number_seq;

alter table public.supplier_revenue_entries
  add column if not exists invoice_id uuid;

create table if not exists public.supplier_invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  supplier_name text not null,
  supplier_email text,
  invoice_date date not null default current_date,
  due_date date not null,
  currency text not null default 'GBP',
  subtotal numeric(12,2) not null default 0 check (subtotal >= 0),
  total numeric(12,2) not null default 0 check (total >= 0),
  status text not null default 'draft'
    check (status in ('draft','issued','paid','overdue','void')),
  notes text,
  issued_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.supplier_invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.supplier_invoices(id) on delete cascade,
  revenue_entry_id uuid references public.supplier_revenue_entries(id) on delete set null,
  description text not null,
  quantity numeric(12,2) not null default 1 check (quantity > 0),
  unit_amount numeric(12,2) not null check (unit_amount >= 0),
  line_total numeric(12,2) not null check (line_total >= 0),
  created_at timestamptz not null default now(),
  unique (revenue_entry_id)
);

alter table public.supplier_revenue_entries
  drop constraint if exists supplier_revenue_entries_invoice_id_fkey;
alter table public.supplier_revenue_entries
  add constraint supplier_revenue_entries_invoice_id_fkey
  foreign key (invoice_id) references public.supplier_invoices(id) on delete set null;

create index if not exists supplier_invoices_supplier_date_idx
  on public.supplier_invoices(supplier_id, invoice_date desc);
create index if not exists supplier_invoices_status_idx
  on public.supplier_invoices(status);
create index if not exists supplier_invoice_items_invoice_idx
  on public.supplier_invoice_items(invoice_id);
create index if not exists supplier_revenue_entries_invoice_idx
  on public.supplier_revenue_entries(invoice_id);

alter table public.supplier_invoices enable row level security;
alter table public.supplier_invoice_items enable row level security;
-- Access is through the authenticated admin API using the service role key.
-- No public or supplier direct-access policies are created.

create or replace function public.create_supplier_invoice(
  p_supplier_id uuid,
  p_due_date date
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invoice_id uuid;
  v_invoice_number text;
  v_supplier_name text;
  v_supplier_email text;
  v_total numeric(12,2);
begin
  select company_name, email
    into v_supplier_name, v_supplier_email
  from public.suppliers
  where id = p_supplier_id;

  if v_supplier_name is null then
    raise exception 'Supplier not found.';
  end if;

  if p_due_date is null or p_due_date < current_date then
    raise exception 'Choose a due date today or later.';
  end if;

  if not exists (
    select 1 from public.supplier_revenue_entries
    where supplier_id = p_supplier_id
      and entry_status = 'pending'
      and invoice_id is null
  ) then
    raise exception 'There are no uninvoiced pending charges for this supplier.';
  end if;

  v_invoice_number := 'IH-' || to_char(current_date, 'YYYY') || '-' ||
    lpad(nextval('public.supplier_invoice_number_seq')::text, 6, '0');

  insert into public.supplier_invoices (
    invoice_number, supplier_id, supplier_name, supplier_email, invoice_date, due_date, status
  ) values (
    v_invoice_number, p_supplier_id, v_supplier_name, v_supplier_email, current_date, p_due_date, 'draft'
  ) returning id into v_invoice_id;

  insert into public.supplier_invoice_items (
    invoice_id, revenue_entry_id, description, quantity, unit_amount, line_total
  )
  select v_invoice_id, id, description, 1, amount, amount
  from public.supplier_revenue_entries
  where supplier_id = p_supplier_id
    and entry_status = 'pending'
    and invoice_id is null
  for update;

  update public.supplier_revenue_entries
  set invoice_id = v_invoice_id, updated_at = now()
  where supplier_id = p_supplier_id
    and entry_status = 'pending'
    and invoice_id is null;

  select coalesce(sum(line_total), 0) into v_total
  from public.supplier_invoice_items
  where invoice_id = v_invoice_id;

  update public.supplier_invoices
  set subtotal = v_total, total = v_total, updated_at = now()
  where id = v_invoice_id;

  return v_invoice_id;
end;
$$;

revoke all on function public.create_supplier_invoice(uuid, date) from public, anon, authenticated;
grant execute on function public.create_supplier_invoice(uuid, date) to service_role;

grant usage, select on sequence public.supplier_invoice_number_seq to service_role;
