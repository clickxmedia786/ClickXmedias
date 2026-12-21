# Customer portal setup

The customer and company pages use the Supabase URL and publishable key configured in `app.js` and `account.js`. The publishable key is intended for browser use; never replace it with a service-role key.

## Local preview

Run `node local-server.js`, then open `http://localhost:3000/`. The website can be previewed locally, but customer registration, sign-in, contact submissions, and portal data require the configured Supabase project. No local test accounts or sample dashboard records are included.

## Production build

The site uses a local Tailwind CSS build for production; it does not depend on the Tailwind CDN. Run `npm ci` followed by `npm run build`. The deployable static site is written to `dist/`. The Vercel configuration runs this build and applies baseline browser security headers. The build output excludes local server code, database scripts, and setup documentation.

## Database setup

`customer-portal-schema.sql` is a local migration file and has not been run against Supabase. Review it and `supabase-rls.sql`, back up the intended project, and have an authorized project administrator apply the migrations in the Supabase SQL Editor. The contact-form script assumes `public.contact_submissions` already exists.

To grant company access, first create the intended user through Supabase Auth, then grant `app_metadata.role = 'admin'` using the commented SQL at the top of the migration. Sign out and back in after changing the role so the JWT includes the role claim. Customer-editable user metadata does not grant admin access. Never put the company password in this repository or frontend code.

## Go-live checklist

Before launch:

1. Apply the reviewed database migrations to the intended Supabase project using an authorized administrator.
2. Before opening the public contact form, add server-side abuse protection (such as a rate-limited endpoint and bot verification). The current browser form uses the public Supabase key and an anonymous insert policy; client-side checks alone do not prevent automated submissions.
3. Configure the production Site URL and allowed redirect URLs in Supabase Auth. Confirm the URL and publishable key in `account.js` and `app.js` point to the same intended Supabase project.
4. Add approved privacy and service terms pages before collecting customer contact details, and link them from the public site.
5. This portal records customer-submitted payment details for manual review; it does not process or collect money. Confirmation emails are copy-only and are not sent. Integrate and test a payment provider or email provider before advertising those capabilities.
6. Deploy the built `dist/` output over HTTPS from a hosting account you control, then attach and verify your chosen domain. Keep only the publishable key in browser code; never expose a service-role key.
7. Test against a staging project first: customer registration/sign-in, payment insert/update, company sign-in and role denial for ordinary customers, payment confirmation/rejection, Sheets assignment, requests/replies, confirmed-customer chat, and contact-form submission. Confirm unauthorized users cannot read or modify other customers' data.

The local website UI has been checked, but this workspace has not applied either SQL script or run live Supabase tests. Production database access and account provisioning therefore remain unverified.

Google Sheets must be shared with each intended customer through Google's sharing controls. The portal stores and displays assigned links; it does not bypass Google permissions.

## Email behavior

Payment confirmation only creates a copyable email preview in the company dashboard. It does not send email or connect to an email provider.
