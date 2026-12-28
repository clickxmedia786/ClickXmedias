-- Apply after customer-portal-schema.sql, as postgres. Review payments in upi_payments.
begin;
create table public.coupons(
 code text primary key check(code ~ '^[A-Z0-9_-]{1,30}$'), type text not null check(type in ('flat','percent')),
 value numeric(12,2) not null check(value>0), min_amount numeric default 0 not null,
 service_restriction text, expiry_date date, usage_limit integer, times_used integer default 0 not null, active boolean default true not null);
insert into public.coupons(code,type,value,min_amount,service_restriction) values
 ('FIRST10','percent',10,0,null),('WELCOME500','flat',500,1500,null),('VIDEO20','percent',20,0,'video');
create table public.upi_plans(id int primary key,service text not null,price numeric not null);
insert into public.upi_plans values (0,'Shopify Management + Order Verification',5000),
(1,'A-to-Z E-Com Management',8000),
(2,'AI Ads Video',1500),
(3,'Short / Reel Video Editing',2000),
(4,'Long Video Editing',5000),
(5,'Video Shoot & Editing',25000);
create table public.upi_payments(
 id uuid primary key default gen_random_uuid(),customer_id uuid not null references auth.users(id) on delete cascade,
 email text not null, full_name text not null check(length(trim(full_name)) between 1 and 160),
 phone text not null check(length(trim(phone)) between 1 and 40),service_name text not null,
 original_amount numeric not null,coupon_code text,discount numeric not null,amount numeric not null check(amount>0),
 paid_at date not null, transaction_id text not null unique check(transaction_id ~ '^[A-Z0-9_-]{1,160}$'),
 screenshot_path text,customer_notes text check(length(customer_notes)<=2000),
 status text not null default 'pending' check(status in ('pending','confirmed','rejected')),
 created_at timestamptz not null default now());
alter table public.upi_plans enable row level security;
alter table public.upi_payments enable row level security;
alter table public.coupons enable row level security;
revoke all on public.upi_plans,public.coupons,public.upi_payments from public,anon,authenticated;
grant select on public.coupons,public.upi_payments to authenticated;
create policy own_receipts on public.upi_payments for select to authenticated using(customer_id=auth.uid());
create policy valid_codes on public.coupons for select to authenticated using(active and (expiry_date is null or expiry_date >= (now() at time zone 'Asia/Kolkata')::date) and (usage_limit is null or times_used<usage_limit));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('payment-screenshots','payment-screenshots',false,5242880,array['image/jpeg','image/png','image/webp'])
 on conflict(id) do nothing;
do $$ begin
 if not exists(select from storage.buckets where id='payment-screenshots' and public=false and file_size_limit=5242880 and allowed_mime_types @> array['image/jpeg','image/png','image/webp'] and allowed_mime_types <@ array['image/jpeg','image/png','image/webp']) then raise exception 'Existing proof bucket incompatible'; end if;
end $$;
create policy own_proofs_insert on storage.objects for insert to authenticated with check(bucket_id='payment-screenshots' and split_part(name,'/',1)=auth.uid()::text and name ~ '[.](jpeg|jpg|webp|png)$');
create policy own_proofs_read on storage.objects for select to authenticated using(bucket_id='payment-screenshots' and split_part(name,'/',1)=auth.uid()::text);
create function public.upi_quote(plan int,promo text) returns numeric language plpgsql security definer set search_path='' as $$
declare p public.upi_plans; c public.coupons; d numeric;
begin
 select * into strict p from public.upi_plans where id=plan;
 if coalesce(promo,'')='' then return 0; end if;
 select * into c from public.coupons where code=promo and active;
 if not found or c.expiry_date < (now() at time zone 'Asia/Kolkata')::date or c.times_used>=c.usage_limit then raise exception 'Invalid, expired or exhausted coupon'; end if;
 if p.price<c.min_amount then raise exception 'Minimum payment is ₹%',c.min_amount; end if;
 if c.service_restriction is not null and c.service_restriction<>p.service and not(c.service_restriction='video' and plan between 2 and 5) then raise exception 'Coupon not valid for this service'; end if;
 d:=round(case when c.type='percent' then p.price*c.value/100 else c.value end,2);
 if d<=0 or d>=p.price then raise exception 'Coupon unavailable'; end if;
 return d;
end $$;
revoke all on function public.upi_quote(int,text) from public,anon;
grant execute on function public.upi_quote(int,text) to authenticated;
commit;
