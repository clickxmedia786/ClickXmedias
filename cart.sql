-- Run once AFTER upi.sql. No updates to existing receipts or accounts.
begin;
create table public.cart_orders(
 id uuid primary key default gen_random_uuid(), customer_id uuid not null references auth.users(id),
 request_id uuid not null, unique(customer_id,request_id),
 items jsonb not null, subtotal numeric(14,2) not null, discount numeric(14,2) not null,
 coupon text, amount numeric(14,2) not null check(amount>0 and amount=subtotal-discount),
 status text not null default 'awaiting' check(status in ('awaiting','pending','confirmed','rejected','cancelled')),
 receipt_id uuid unique references public.upi_payments(id), transaction_id text unique,
 proof text, reason text, reviewed_by uuid, created_at timestamptz not null default now(),
 submitted_at timestamptz, reviewed_at timestamptz, verified_at timestamptz);
create index cart_customer_time on public.cart_orders(customer_id,created_at desc);
alter table public.cart_orders enable row level security;
revoke all on public.cart_orders from public,anon,authenticated;
grant select on public.cart_orders to authenticated;
create policy cart_visibility on public.cart_orders for select to authenticated using(customer_id=auth.uid() or public.cx_is_admin());
create policy review_cart_proof on storage.objects for select to authenticated using(
 bucket_id='payment-screenshots' and public.cx_is_admin() and exists(select from public.cart_orders o where o.proof=storage.objects.name));
create table public.cart_refs(ref text primary key);
alter table public.cart_refs enable row level security;
revoke all on public.cart_refs from public,anon,authenticated;

create function public.cart_guard_ref() returns trigger language plpgsql security definer set search_path='' as $$
begin

 if tg_op='UPDATE' and upper(trim(old.transaction_id))=upper(trim(new.transaction_id)) then return new; end if;
 if tg_table_name='customer_payments' and tg_op='INSERT' and public.cx_is_admin() and new.status='confirmed' and exists(select from public.upi_payments u where u.customer_id=new.customer_id and u.transaction_id=new.transaction_id and u.status='confirmed') then return new; end if;
 if exists(select 1 from public.customer_payments p where upper(trim(p.transaction_id))=upper(trim(new.transaction_id))) then
 raise exception 'This UTR has already been submitted.';
 end if;
 if tg_op='UPDATE' then
 insert into public.cart_refs values(upper(trim(old.transaction_id))) on conflict do nothing;
 end if;
 insert into public.cart_refs values(upper(trim(new.transaction_id)));
 return new;
exception when unique_violation then raise exception 'This UTR has already been submitted.';
end $$;
create trigger cart_legacy_ref before insert or update on public.customer_payments for each row execute function public.cart_guard_ref();
create trigger cart_upi_ref before insert or update on public.upi_payments for each row execute function public.cart_guard_ref();

create function public.cart_price(basket jsonb, promo text) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.coupons; line jsonb; p public.upi_plans; qty int; monthly int:=0; seen int[]:='{}'; lines jsonb:='[]'; sub numeric:=0; eligible numeric:=0; d numeric:=0; code_in text:=upper(trim(coalesce(promo,'')));
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 if jsonb_typeof(basket) is distinct from 'array' or jsonb_array_length(basket) not between 1 and 6 then raise exception 'Choose at least one service'; end if;
 if code_in<>'' then
 select * into c from public.coupons where code=code_in and active;
 if not found or c.expiry_date<(now() at time zone 'Asia/Kolkata')::date or c.times_used>=c.usage_limit then raise exception 'Coupon invalid, expired or used up'; end if;
 end if;
 for line in select value from jsonb_array_elements(basket) loop
 if not coalesce((line->>'id') ~ '^[0-5]$' and (line->>'qty') ~ '^[1-9][0-9]{0,5}$',false) then raise exception 'Invalid service or quantity'; end if;
 select * into strict p from public.upi_plans where id=(line->>'id')::int;
 qty:=(line->>'qty')::int;
 if p.id=any(seen) or p.price<=0 then raise exception 'Invalid service'; end if;
 seen:=array_append(seen,p.id);
 if p.id<2 then monthly:=monthly+qty; end if;
 if monthly>1 then raise exception 'Choose only one monthly plan'; end if;
 sub:=sub+p.price*qty;
 if c.service_restriction is null or c.service_restriction=p.service or (c.service_restriction='video' and p.id>=2) then eligible:=eligible+p.price*qty; end if;
 lines:=lines||jsonb_build_object('id',p.id,'name',case when p.id=1 then 'Complete A-to-Z E-Commerce Management' else p.service end,'qty',qty,'unit',p.price,'period',case when p.id<2 then 'month' when p.id=5 then 'project' else 'video' end,'subtotal',p.price*qty);
 end loop;
 if code_in<>'' then
 if eligible=0 then raise exception 'Coupon does not apply to these services'; end if;
 if eligible<c.min_amount then raise exception 'Minimum eligible spend is INR %',c.min_amount; end if;
 d:=least(eligible,round(case when c.type='percent' then eligible*c.value/100 else c.value end,2));
 if d<=0 or d>=sub then raise exception 'Coupon unavailable for this total'; end if;
 end if;
 if sub-d>9999999999.99 then raise exception 'Order exceeds supported total'; end if;
 return jsonb_build_object('items',lines,'subtotal',sub,'amount',sub-d,'discount',d,'coupon',nullif(code_in,''));
end $$;

create function public.cart_create(basket jsonb,promo text,request_id_in uuid,expected numeric) returns public.cart_orders language plpgsql security definer set search_path='' as $$
declare r public.cart_orders; q jsonb;
begin
 if auth.uid() is null or public.cx_is_admin() then raise exception 'Customer account required'; end if;
 perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
 select * into r from public.cart_orders where customer_id=auth.uid() and request_id=request_id_in;
 if found then return r; end if;
 perform 1 from public.coupons where code=upper(trim(promo)) for update;
 q:=public.cart_price(basket,promo);
 if expected is distinct from (q->>'amount')::numeric then raise exception 'Total changed. Review your cart again.'; end if;
 insert into public.cart_orders(customer_id,request_id,items,subtotal,discount,coupon,amount)
 values(auth.uid(),request_id_in,q->'items',(q->>'subtotal')::numeric,(q->>'discount')::numeric,q->>'coupon',expected) returning * into r;
 update public.coupons set times_used=times_used+1 where code=r.coupon;
 return r;
end $$;

create function public.cart_cancel(oid uuid) returns void language plpgsql security definer set search_path='' as $$
declare promo text;
begin
 update public.cart_orders set status='cancelled' where id=oid and customer_id=auth.uid() and status='awaiting' returning coupon into promo;
 if not found then raise exception 'Order no longer cancellable'; end if;
 update public.coupons set times_used=greatest(0,times_used-1) where code=promo;
end $$;

create function public.cart_submit(oid uuid,utr text,proof_path text,customer text,mobile text,paid date,notes text) returns void language plpgsql security definer set search_path='' as $$
declare r public.cart_orders; rid uuid; ref text:=upper(trim(utr));
begin
 select * into r from public.cart_orders where id=oid and customer_id=auth.uid() for update;
 if not found then raise exception 'Order unavailable'; end if;
 if r.status='pending' and r.transaction_id=ref then return; end if;
 if r.status<>'awaiting' then raise exception 'Order already closed or submitted'; end if;
 if ref is null or ref !~ '^[A-Z0-9]{6,35}$' or paid is null or paid>(now() at time zone 'Asia/Kolkata')::date then raise exception 'Check transaction ID and date'; end if;
 if proof_path is not null and (split_part(proof_path,'/',1)<>auth.uid()::text or split_part(proof_path,'/',2)<>oid::text or not exists(select from storage.objects where bucket_id='payment-screenshots' and name=proof_path)) then raise exception 'Invalid payment proof'; end if;
 insert into public.upi_payments(customer_id,email,full_name,phone,service_name,original_amount,coupon_code,discount,amount,paid_at,transaction_id,screenshot_path,customer_notes)
 values(auth.uid(),(select email from auth.users where id=auth.uid()),customer,mobile,left((select string_agg((i->>'name')||' × '||(i->>'qty'),', ') from jsonb_array_elements(r.items) i),180),r.subtotal,r.coupon,r.discount,r.amount,paid,ref,proof_path,notes) returning id into rid;
 update public.cart_orders set status='pending',transaction_id=ref,receipt_id=rid,proof=proof_path,submitted_at=now() where id=oid;
end $$;

create policy cart_admin_receipts on public.upi_payments for select to authenticated using(public.cx_is_admin() and exists(select from public.cart_orders where receipt_id=upi_payments.id));
create function public.cart_review(oid uuid,approve boolean,reason_in text,bank_ref text,credited numeric) returns void language plpgsql security definer set search_path='' as $$
declare r public.cart_orders;
begin
 if auth.uid() is null or not public.cx_is_admin() then raise exception 'Admin only'; end if;
 select * into r from public.cart_orders where id=oid and status='pending' for update;
 if not found or r.customer_id=auth.uid() then raise exception 'Pending order required'; end if;
 if approve is null or coalesce(length(trim(reason_in)),0) not between 1 and 500 then raise exception 'Review reason required'; end if;
 if approve and (upper(trim(bank_ref)) is distinct from r.transaction_id or credited is distinct from r.amount) then raise exception 'Bank reference or credit does not match'; end if;
 update public.upi_payments set status=case when approve then 'confirmed' else 'rejected' end where id=r.receipt_id and status='pending';
 if not found then raise exception 'Receipt changed. Refresh before reviewing.'; end if;
 -- Only the first approval needs a parent for legacy foreign keys.
 if approve and not exists(select from public.customer_payments where customer_id=r.customer_id) then
 insert into public.customer_payments(customer_id,full_name,email,phone,service_name,amount,currency,transaction_id,paid_at,customer_notes,status,verified_at,verified_by)
 select customer_id,full_name,email,phone,service_name,amount,'INR',transaction_id,paid_at,customer_notes,'confirmed',now(),auth.uid()
 from public.upi_payments where id=r.receipt_id
 on conflict(customer_id) do nothing;
 end if;
 update public.cart_orders set status=case when approve then 'confirmed' else 'rejected' end,reason=trim(reason_in),reviewed_by=auth.uid(),reviewed_at=now(),verified_at=case when approve then now() end where id=oid;
end $$;
revoke all on function public.cart_guard_ref(),public.cart_price(jsonb,text),public.cart_create(jsonb,text,uuid,numeric),public.cart_cancel(uuid),public.cart_submit(uuid,text,text,text,text,date,text),public.cart_review(uuid,boolean,text,text,numeric) from public,anon,authenticated;
grant execute on function public.cart_price(jsonb,text),public.cart_create(jsonb,text,uuid,numeric),public.cart_cancel(uuid),public.cart_submit(uuid,text,text,text,text,date,text),public.cart_review(uuid,boolean,text,text,numeric) to authenticated;

create function public.portal_submit(plan int,promo text,expected numeric,customer text,mobile text,utr text,paid date,notes text,proof text)
returns uuid language plpgsql security definer set search_path='' as $$
declare purchase public.cart_orders;
begin
 if proof is not null and (split_part(proof,'/',1)<>auth.uid()::text or not exists(select from storage.objects where bucket_id='payment-screenshots' and name=proof)) then
 raise exception 'Invalid payment proof';
 end if;
 purchase:=public.cart_create(jsonb_build_array(jsonb_build_object('id',plan,'qty',1)),promo,gen_random_uuid(),expected);
 perform public.cart_submit(purchase.id,utr,null,customer,mobile,paid,notes);
 if proof is not null then
 update public.cart_orders set proof=portal_submit.proof where id=purchase.id;
 update public.upi_payments set screenshot_path=portal_submit.proof where id=(select receipt_id from public.cart_orders where id=purchase.id);
 end if;
 return purchase.id;
end $$;
revoke all on function public.portal_submit(int,text,numeric,text,text,text,date,text,text) from public,anon;
grant execute on function public.portal_submit(int,text,numeric,text,text,text,date,text,text) to authenticated;
-- Keep existing customer_payments unchanged. RLS applies to each source.
create view public.portal_payments with (security_invoker=true) as
with latest as (
 select distinct on (o.customer_id) u.customer_id,u.full_name,u.email,u.phone,u.service_name,u.amount,'INR'::text currency,u.transaction_id,u.paid_at,u.customer_notes,o.status,null::text rejection_reason,o.verified_at,o.created_at
 from public.cart_orders o join public.upi_payments u on u.id=o.receipt_id and u.customer_id=o.customer_id
 where o.status='confirmed' and u.status='confirmed'
 order by o.customer_id,o.verified_at desc,o.id desc
)
select * from latest union all
select p.customer_id,p.full_name,p.email,p.phone,p.service_name,p.amount,p.currency,p.transaction_id,p.paid_at,p.customer_notes,p.status,p.rejection_reason,p.verified_at,p.created_at
from public.customer_payments p where not exists(select from latest where customer_id=p.customer_id);
revoke all on public.portal_payments from public,anon,authenticated;
grant select on public.portal_payments to authenticated;
create policy cart_sheet_read on public.customer_sheets for select to authenticated using (customer_id=auth.uid() and exists(select 1 from public.cart_orders o where o.customer_id=auth.uid() and o.status='confirmed'));
create policy cart_chat_read on public.customer_messages for select to authenticated using (customer_id=auth.uid() and exists(select 1 from public.cart_orders o where o.customer_id=auth.uid() and o.status='confirmed'));
create policy cart_chat_send on public.customer_messages for insert to authenticated with check (sender_id=auth.uid() and customer_id=auth.uid() and exists(select 1 from public.cart_orders o where o.customer_id=auth.uid() and o.status='confirmed'));
commit;
