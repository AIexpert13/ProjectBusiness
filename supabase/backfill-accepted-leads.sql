-- Backfill pending charges for supplier-accepted genuine and usable leads.
-- Safe to run more than once. Existing qualified-lead entries are never duplicated.
-- Only active commercial terms with a positive fee are included.

insert into public.supplier_revenue_entries (
  supplier_id,
  lead_id,
  entry_type,
  description,
  amount,
  currency,
  entry_status
)
select
  terms.supplier_id,
  tracking.lead_id,
  'qualified_lead',
  'Supplier-accepted genuine and usable lead',
  terms.qualified_lead_fee,
  terms.currency,
  'pending'
from public.supplier_lead_tracking as tracking
join public.leads as leads
  on leads.id = tracking.lead_id
 and leads.supplier_id = tracking.supplier_id
join public.supplier_commercial_terms as terms
  on terms.supplier_id = tracking.supplier_id
where tracking.supplier_accepted = true
  and leads.consent_to_share = true
  and leads.status = 'sent_to_supplier'
  and terms.billing_status = 'active'
  and terms.qualified_lead_fee > 0
on conflict (lead_id) where entry_type = 'qualified_lead'
do nothing;

-- Review the pending and existing qualified-lead ledger entries.
select
  supplier_id,
  lead_id,
  entry_type,
  description,
  amount,
  currency,
  entry_status,
  created_at
from public.supplier_revenue_entries
where entry_type = 'qualified_lead'
order by created_at desc;
