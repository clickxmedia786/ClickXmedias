-- Run this in the Supabase SQL Editor before publishing.
-- Public visitors may submit inquiries; reading stored inquiries remains disabled.

ALTER TABLE public.contact_submissions ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  existing_policy RECORD;
  submission_sequence TEXT;
BEGIN
  FOR existing_policy IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'contact_submissions'
  LOOP
    EXECUTE format(
      'DROP POLICY %I ON public.contact_submissions',
      existing_policy.policyname
    );
  END LOOP;

  submission_sequence := pg_get_serial_sequence(
    'public.contact_submissions',
    'id'
  );
  IF submission_sequence IS NOT NULL THEN
    EXECUTE format(
      'GRANT USAGE, SELECT ON SEQUENCE %s TO anon',
      submission_sequence
    );
  END IF;
END
$$;

REVOKE ALL ON TABLE public.contact_submissions FROM anon, authenticated;
GRANT INSERT ON TABLE public.contact_submissions TO anon;

CREATE POLICY "Public can submit contact inquiries"
  ON public.contact_submissions
  FOR INSERT
  TO anon
  WITH CHECK (true);
