-- Stage before the updated contact page goes live. INSERT-only protection;
-- existing enquiries, ids, timestamps, view and read markers stay untouched.
-- Also protects old tabs still submitting directly to contact_submissions.
begin;

create schema if not exists cx_contact_private;
revoke all on schema cx_contact_private from public, anon, authenticated;

create index if not exists cx_contact_created_at_idx
  on public.contact_submissions (created_at desc);
create index if not exists cx_contact_email_recent_idx
  on public.contact_submissions (lower(btrim(email)), created_at desc);
create index if not exists cx_contact_phone_recent_idx
  on public.contact_submissions (regexp_replace(phone, '[^0-9]', '', 'g'), created_at desc);

-- The private trigger needs to compare recent submissions across visitors without
-- granting visitors SELECT. Its privileges and search path are deliberately fixed.
create or replace function cx_contact_private.guard_contact_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz;
  v_phone text;
  v_email text;
  v_services constant text[] := array[
    'Order processing and verification', 'Branding', 'Customer support',
    'Marketing and ads support', 'Complete E-Com Management', 'AI Ads Video',
    'Short / Reel Video Editing', 'Long Video Editing', 'Video Shoot & Editing'
  ];
begin
  new.name := btrim(new.name);
  new.business_name := btrim(new.business_name);
  new.email := btrim(new.email);
  new.phone := btrim(new.phone);
  new.message := btrim(new.message);
  new.online_selling_status := nullif(btrim(new.online_selling_status), '');
  new.business_type := nullif(btrim(new.business_type), '');
  new.store_url := nullif(btrim(new.store_url), '');
  v_phone := regexp_replace(new.phone, '[^0-9]', '', 'g');
  v_email := lower(new.email);

  if new.name is null or char_length(new.name) not between 1 and 120 or new.name ~ '[[:cntrl:]]'
     or new.business_name is null or char_length(new.business_name) not between 1 and 180 or new.business_name ~ '[[:cntrl:]]'
     or new.email is null or char_length(new.email) > 254 or new.email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
     or new.phone is null or char_length(new.phone) > 32 or new.phone !~ '^\+?[0-9().[:blank:]\-]+$'
     or char_length(v_phone) not between 7 and 15
     or new.message is null or char_length(new.message) not between 1 and 4000 or new.message !~ '[^[:space:]]'
     or new.services is null or cardinality(new.services) not between 1 and cardinality(v_services)
     or array_ndims(new.services) is distinct from 1
     or array_position(new.services, null) is not null or not (new.services <@ v_services)
     or (select count(distinct s) from unnest(new.services) s) <> cardinality(new.services)
     or new.online_selling_status is null or new.online_selling_status not in ('Own website', 'Marketplace or social media', 'Preparing to launch', 'Not an online seller')
     or new.business_type is null or new.business_type not in ('Dropshipping', 'Own brand / own products', 'E-commerce reseller', 'Offline business', 'Other')
     or (new.online_selling_status in ('Own website', 'Marketplace or social media') and new.store_url is null)
     or (new.store_url is not null and (char_length(new.store_url) > 2048 or new.store_url !~* '^https?://[^@[:space:]/?#]+\.[^@[:space:]/?#]+([/?#][^[:space:]]*)?$'))
  then
    raise exception using errcode='22023', message='Please check the enquiry fields and try again.';
  end if;

  -- Serialize the short check+insert section to make both duplicate detection
  -- and the high-volume safety ceiling consistent under concurrent requests.
  -- The lock exists only until the current transaction completes.
  perform pg_catalog.pg_advisory_xact_lock(1376805339, 20270102);
  v_now := pg_catalog.clock_timestamp();
  new.created_at := v_now; -- never accept a caller-supplied rate-limit timestamp

  -- Same UUID: safe replay of an uncertain connection (RPC returns the same
  -- generic acceptance, including historic rows; no stored data is returned).
  if exists (select 1 from public.contact_submissions c where c.id = new.id) then
    return null;
  end if;

  -- Also suppress identical enquiries from old tabs or a refreshed browser
  -- that lost its request UUID. Permit a genuinely changed enquiry.
  if exists (
    select 1 from public.contact_submissions c
    where c.created_at >= v_now - interval '10 minutes'
      and lower(btrim(c.email)) = v_email
      and regexp_replace(c.phone, '[^0-9]', '', 'g') = v_phone
      and btrim(c.name) = new.name and btrim(c.business_name) = new.business_name
      and btrim(c.message) = new.message
      and c.services @> new.services and new.services @> c.services
      and nullif(btrim(c.online_selling_status), '') is not distinct from new.online_selling_status
      and nullif(btrim(c.business_type), '') is not distinct from new.business_type
      and nullif(btrim(c.store_url), '') is not distinct from new.store_url
  ) then return null; end if;

  -- Five distinct enquiries per matching email/phone in an hour and twenty
  -- in a day. A generous global ceiling is a last-resort spam-volume guard.
  -- These limits do not require a CAPTCHA, third-party service, or IP storage.
  if (select count(*) from public.contact_submissions c
        where c.created_at >= v_now - interval '1 hour'
          and (lower(btrim(c.email)) = v_email or regexp_replace(c.phone, '[^0-9]', '', 'g') = v_phone)) >= 5
     or (select count(*) from public.contact_submissions c
        where c.created_at >= v_now - interval '24 hours'
          and (lower(btrim(c.email)) = v_email or regexp_replace(c.phone, '[^0-9]', '', 'g') = v_phone)) >= 20
     or (select count(*) from public.contact_submissions c
        where c.created_at >= v_now - interval '10 minutes') >= 300
  then
    raise exception using errcode='PT429', message='Too many enquiries. Please wait a while before sending another.';
  end if;

  return new;
end $$;
revoke all on function cx_contact_private.guard_contact_insert() from public, anon, authenticated;

-- Use the trigger rather than new constraints that could invalidate existing
-- records. It runs for every insert, including existing Data API callers.
create trigger cx_contact_insert_guard
before insert on public.contact_submissions
for each row execute function cx_contact_private.guard_contact_insert();

-- Public, deliberately anonymous write-only RPC. Invoker rights are enough:
-- no lookup or RETURNING of private rows is needed in the function itself.
-- The private trigger performs replay suppression and validates all paths.
create or replace function public.submit_contact_enquiry(
  submission_id uuid, payload jsonb, website_extra text default ''
) returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if submission_id is null or jsonb_typeof(payload) is distinct from 'object'
     or octet_length(payload::text) > 24000
     or coalesce(website_extra, '') <> ''
     or jsonb_typeof(payload->'services') is distinct from 'array'
     or exists (select 1 from unnest(array['name','business_name','email','phone','message','online_selling_status','business_type']) key where jsonb_typeof(payload->key) is distinct from 'string')
     or (payload ? 'store_url' and jsonb_typeof(payload->'store_url') not in ('string','null'))
  then
    raise exception using errcode='22023', message='Please check the enquiry fields and try again.';
  end if;
  if exists (select 1 from jsonb_array_elements(payload->'services') value where jsonb_typeof(value) is distinct from 'string') then
    raise exception using errcode='22023', message='Please check the enquiry fields and try again.';
  end if;
  insert into public.contact_submissions (
    id, name, business_name, email, phone, services, message,
    online_selling_status, business_type, store_url
  ) values (
    submission_id, payload->>'name', payload->>'business_name', payload->>'email', payload->>'phone',
    array(select jsonb_array_elements_text(payload->'services')), payload->>'message',
    payload->>'online_selling_status', payload->>'business_type', payload->>'store_url'
  );
  return true; -- identical response for accepted or already-saved requests
end $$;
revoke all on function public.submit_contact_enquiry(uuid,jsonb,text) from public, anon, authenticated;
grant execute on function public.submit_contact_enquiry(uuid,jsonb,text) to anon, authenticated;
-- Existing RLS controls INSERT and read access. Contact rows are not returned.
commit;
