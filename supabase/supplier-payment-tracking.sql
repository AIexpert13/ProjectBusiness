-- IntentHarbour supplier payment tracking
-- Run once in Supabase SQL Editor. Safe to re-run.

alter table public.supplier_invoices
  add column if not exists amount_paid numeric(12,2) not null default 0;

-- Preserve the meaning of invoices already marked paid before this feature.
update public.supplier_invoices
set amount_paid = total
where status = 'paid'
  and amount_paid = 0;

alter table public.supplier_invoices
  add column if not exists balance_due numeric(12,2)
  generated always as (greatest(total - amount_paid, 0)) stored;

create table if not exists public.supplier_invoice_payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.supplier_invoices(id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  payment_date date not null default current_date,
  payment_method text not null default 'bank_transfer'
    check (payment_method in ('bank_transfer','cash','card','direct_debit','other')),
  payment_reference text,
  notes text,
  recorded_by text,
  created_at timestamptz not null default now()
);

create index if not exists supplier_invoice_payments_invoice_date_idx
  on public.supplier_invoice_payments(invoice_id, payment_date desc);

alter table public.supplier_invoice_payments enable row level security;
-- Payment records are managed only through the authenticated admin API
-- using the Supabase service role key. No public policies are created.

create or replace function public.record_supplier_invoice_payment(
  p_invoice_id uuid,
  p_amount numeric,
  p_payment_date date default current_date,
  p_payment_method text default 'bank_transfer',
  p_payment_reference text default null,
  p_notes text default null,
  p_recorded_by text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invoice public.supplier_invoices%rowtype;
  v_payment_id uuid;
  v_new_paid numeric(12,2);
  v_new_status text;
  v_now timestamptz := now();
begin
  if p_amount is null or p_amount <= 0 or round(p_amount, 2) <> p_amount then
    raise exception 'Enter a payment amount greater than zero with no more than two decimal places.';
  end if;

  if p_payment_date is null then
    raise exception 'Choose a payment date.';
  end if;

  if p_payment_method not in ('bank_transfer','cash','card','direct_debit','other') then
    raise exception 'Choose a valid payment method.';
  end if;

  select * into v_invoice
  from public.supplier_invoices
  where id = p_invoice_id
  for update;

  if not found then
    raise exception 'Invoice not found.';
  end if;

  if v_invoice.status not in ('issued','overdue') then
    raise exception 'Payments can only be recorded against issued or overdue invoices.';
  end if;

  if p_amount > greatest(v_invoice.total - v_invoice.amount_paid, 0) then
    raise exception 'Payment exceeds the outstanding invoice balance.';
  end if;

  insert into public.supplier_invoice_payments (
    invoice_id, amount, payment_date, payment_method,
    payment_reference, notes, recorded_by
  ) values (
    p_invoice_id, p_amount, p_payment_date, p_payment_method,
    nullif(trim(p_payment_reference), ''),
    nullif(trim(p_notes), ''),
    nullif(trim(p_recorded_by), '')
  ) returning id into v_payment_id;

  v_new_paid := v_invoice.amount_paid + p_amount;
  v_new_status := case
    when v_new_paid >= v_invoice.total then 'paid'
    else v_invoice.status
  end;

  update public.supplier_invoices
  set amount_paid = v_new_paid,
      status = v_new_status,
      paid_at = case when v_new_status = 'paid' then v_now else paid_at end,
      updated_at = v_now
  where id = p_invoice_id;

  return jsonb_build_object(
    'payment_id', v_payment_id,
    'invoice_id', p_invoice_id,
    'amount_paid', v_new_paid,
    'balance_due', greatest(v_invoice.total - v_new_paid, 0),
    'status', v_new_status
  );
end;
$$;

revoke all on function public.record_supplier_invoice_payment(uuid, numeric, date, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.record_supplier_invoice_payment(uuid, numeric, date, text, text, text, text)
  to service_role;
