begin;
-- Existing immutable primary key only. No contact rows or grants change.
do $$ begin
 if not exists(select from pg_constraint where conrelid='public.contact_submissions'::regclass and contype='p' and conkey=array[(select attnum from pg_attribute where attrelid='public.contact_submissions'::regclass and attname='id')]) then raise exception 'Verify contact primary key before migration'; end if;
end $$;
create table public.enquiry_reads(entry text primary key,read_at timestamptz not null default now());
alter table public.enquiry_reads enable row level security;
revoke all on public.enquiry_reads from public,anon,authenticated;
create view public.company_enquiries with(security_barrier=true) as
 select c.id::text as enquiry_key,c.created_at,c.name,c.phone,c.email,c.business_name,c.services,c.online_selling_status,c.business_type,c.store_url,c.message,r.read_at
 from public.contact_submissions c left join public.enquiry_reads r on r.entry=c.id::text
 where public.cx_is_admin() and auth.uid() is not null;
revoke all on public.company_enquiries from public,anon,authenticated;
grant select on public.company_enquiries to authenticated;
create function public.enquiry_count() returns bigint language sql security invoker set search_path='' as $$
 select count(*) from public.company_enquiries where read_at is null
$$;
create function public.enquiry_read(entry text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.cx_is_admin() then raise exception 'Company login required'; end if;
 insert into public.enquiry_reads(entry) select c.id::text from public.contact_submissions c where c.id::text=$1 on conflict do nothing;
 return found;
end $$;
revoke all on function public.enquiry_read(text),public.enquiry_count() from public,anon;
grant execute on function public.enquiry_read(text),public.enquiry_count() to authenticated;
commit;
