-- Keep the revenue ledger aligned when an invoice is fully settled.
-- Run after supplier-payment-tracking.sql.

create or replace function public.sync_paid_supplier_invoice_to_ledger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'paid' and old.status is distinct from new.status then
    update public.supplier_revenue_entries
    set entry_status = 'paid',
        updated_at = now()
    where invoice_id = new.id
      and entry_status <> 'void';
  end if;
  return new;
end;
$$;

drop trigger if exists supplier_invoice_paid_ledger_sync on public.supplier_invoices;
create trigger supplier_invoice_paid_ledger_sync
after update of status on public.supplier_invoices
for each row
execute function public.sync_paid_supplier_invoice_to_ledger();
