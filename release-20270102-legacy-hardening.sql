-- Apply only after reviewing this file and the matching Company dashboard UI.
-- Existing legacy rows, UPI orders/receipts, coupons, and portal access are unchanged.
-- Public client roles can read their scoped history; new payments use the UPI cart.
begin;

-- The former API granted column-specific write access. Removing only table-level
-- grants would leave those grants in effect.
revoke insert, update, delete, truncate on public.customer_payments from public, anon, authenticated;
revoke insert (
  customer_id, full_name, email, phone, service_name, amount, currency, transaction_id,
  paid_at, customer_notes, status, rejection_reason, verified_at, verified_by, created_at, updated_at
), update (
  customer_id, full_name, email, phone, service_name, amount, currency, transaction_id,
  paid_at, customer_notes, status, rejection_reason, verified_at, verified_by, created_at, updated_at
) on public.customer_payments from public, anon, authenticated;

drop policy if exists customer_payments_insert_self on public.customer_payments;
drop policy if exists customer_payments_update_self_pending on public.customer_payments;

-- cart_review() deliberately stays unchanged: its guarded SECURITY DEFINER path
-- may create the first confirmed legacy parent needed for sheets/chat foreign keys.
-- All historical pending/rejected reviews now use this specific admin-only RPC.
create or replace function public.legacy_payment_review(
  customer_id_in uuid,
  expected_status text,
  expected_reference text,
  expected_updated_at timestamptz,
  approve_in boolean,
  bank_ref_in text,
  credited_in numeric,
  bank_checked_in boolean,
  reason_in text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  r public.customer_payments;
  reviewed_at timestamptz;
begin
  if auth.uid() is null or not public.cx_is_admin() then
    raise exception 'Admin only';
  end if;
  if customer_id_in = auth.uid() then
    raise exception 'You cannot review your own payment';
  end if;
  if approve_in is null or expected_status is null or expected_reference is null
    or expected_updated_at is null or expected_status not in ('pending', 'rejected') then
    raise exception 'Refresh the legacy payment before reviewing';
  end if;
  select * into r
  from public.customer_payments
  where customer_id = customer_id_in
  for update;
  if not found or r.status not in ('pending','rejected')
    or r.status is distinct from expected_status
    or r.transaction_id is distinct from expected_reference
    or r.updated_at is distinct from expected_updated_at then
    raise exception 'This payment was already processed or changed. Refresh the customer list.';
  end if;

  if approve_in then
    if bank_checked_in is distinct from true
      or coalesce(length(trim(bank_ref_in)),0) = 0
      or upper(trim(bank_ref_in)) is distinct from upper(trim(r.transaction_id))
      or credited_in is distinct from r.amount then
      raise exception 'Bank reference and credited amount must match the legacy payment exactly';
    end if;
    reviewed_at := now();
    update public.customer_payments
      set status='confirmed', rejection_reason=null,
          verified_at=reviewed_at, verified_by=auth.uid()
      where customer_id=customer_id_in;
    return jsonb_build_object('status','confirmed','verified_at',reviewed_at);
  else
    if coalesce(length(trim(reason_in)),0) not between 1 and 1000 then
      raise exception 'Enter a rejection reason (up to 1000 characters)';
    end if;
    update public.customer_payments
      set status='rejected', rejection_reason=trim(reason_in), verified_at=null, verified_by=null
      where customer_id=customer_id_in;
    return jsonb_build_object('status','rejected','verified_at',null);
  end if;
end
$function$;

revoke all on function public.legacy_payment_review(uuid,text,text,timestamptz,boolean,text,numeric,boolean,text) from public, anon, authenticated;
grant execute on function public.legacy_payment_review(uuid,text,text,timestamptz,boolean,text,numeric,boolean,text) to authenticated;

commit;
