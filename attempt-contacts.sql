-- Preserve historic orders and payment records; capture contact at the start of new checkout attempts.
create table public.cart_attempt_contacts (
  order_id uuid primary key references public.cart_orders(id) on delete cascade,
  customer_id uuid not null references auth.users(id),
  full_name text not null check(char_length(full_name) between 1 and 120),
  phone text not null check(phone ~ '^[+]?[0-9]{7,15}$')
);
alter table public.cart_attempt_contacts enable row level security;
revoke all on public.cart_attempt_contacts from public,anon,authenticated;
grant select on public.cart_attempt_contacts to authenticated;
create policy cart_attempt_contact_read on public.cart_attempt_contacts for select to authenticated
using(customer_id=(select auth.uid()) or (select public.cx_is_admin()));

create function public.cart_create_with_contact(basket jsonb,promo text,request_id_in uuid,expected numeric,contact_name text,contact_phone text)
returns public.cart_orders
language plpgsql security definer set search_path='' as $$
declare r public.cart_orders; n text:=trim(contact_name); p text:=regexp_replace(trim(contact_phone),'[ ()-]','','g');
begin
 if auth.uid() is null or public.cx_is_admin() then raise exception 'Customer account required'; end if;
 if n is null or char_length(n) not between 1 and 120 or p is null or p !~ '^[+]?[0-9]{7,15}$' then
  raise exception 'Enter your name and a valid phone number';
 end if;
 r:=public.cart_create(basket,promo,request_id_in,expected);
 if r.customer_id is distinct from auth.uid() then raise exception 'Order unavailable'; end if;
 if r.status='awaiting' then
  insert into public.cart_attempt_contacts(order_id,customer_id,full_name,phone) values(r.id,r.customer_id,n,p)
  on conflict(order_id) do nothing;
 end if;
 return r;
end $$;
revoke all on function public.cart_create_with_contact(jsonb,text,uuid,numeric,text,text) from public,anon,authenticated;
grant execute on function public.cart_create_with_contact(jsonb,text,uuid,numeric,text,text) to authenticated;

-- Only company admins can resolve contacts for incomplete/cancelled checkout orders.
-- Older orders may have an account name, but no recorded number. Do not invent one.
create function public.cart_attempt_contacts_admin()
returns table(order_id uuid,full_name text,phone text,contact_source text)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.cx_is_admin() then raise exception 'Admin only'; end if;
 return query
 select o.id,
   coalesce(c.full_name,nullif(trim(a.raw_user_meta_data->>'full_name'),''),prior.full_name,legacy.full_name),
   coalesce(c.phone,nullif(a.phone,''),prior.phone,legacy.phone),
   case when c.order_id is not null then 'Checkout contact' else 'Account contact (if available)' end
 from public.cart_orders o
 join auth.users a on a.id=o.customer_id
 left join public.cart_attempt_contacts c on c.order_id=o.id
 left join lateral (
   select u.full_name,u.phone from public.upi_payments u where u.customer_id=o.customer_id
   order by u.created_at desc limit 1
 ) prior on c.order_id is null
 left join public.customer_payments legacy on legacy.customer_id=o.customer_id and c.order_id is null
 where o.status in ('awaiting','cancelled')
 order by o.created_at desc;
end $$;
revoke all on function public.cart_attempt_contacts_admin() from public,anon,authenticated;
grant execute on function public.cart_attempt_contacts_admin() to authenticated;
