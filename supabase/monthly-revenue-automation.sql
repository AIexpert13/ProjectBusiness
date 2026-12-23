-- IntentHarbour monthly supplier fee automation
-- Run once in Supabase SQL Editor. Safe to re-run.
-- One monthly_fee entry per supplier and calendar month prevents duplicate charges.

create unique index if not exists supplier_revenue_one_monthly_charge
  on public.supplier_revenue_entries(supplier_id, period_start)
  where entry_type = 'monthly_fee';

