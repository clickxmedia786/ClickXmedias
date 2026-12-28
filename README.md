# ClickXMedia

Build with Node 24. Run npm ci then npm run build. Connect the repository root to Vercel and publish dist. Use the original media folder only as a private backup.

## Database setup

1. Verify the production backup and schema before proceeding. Do not rerun the legacy schema or RLS scripts on an existing project. Require PostgreSQL 15+, a stable contact id primary key, the projected contact columns, and the existing portal roles and policies. Review storage policies and private proof bucket compatibility.
2. Rehearse upi.sql, cart.sql and enquiries.sql in that order under one outer transaction, omitting individual BEGIN and COMMIT wrappers. Abort on any error or incompatible existing objects. Validate historical records and RLS before commit. Revert the frontend independently after commit and retain new orders.
3. Confirm the recipient from merchant.js with your acquiring bank. The configured ID is enabled. Confirm the bank-displayed beneficiary before releasing the site. Confirm the correct project URL and public anon key in the existing frontend configuration. Keep staging and production separate.
4. Run npm ci and npm run build. Deploy only dist to a private staging environment. Confirm login, admin role, customer isolation, signed proof access, portal unlock, existing requests and Sheets, UPI app support and billing with test identities. For an approved release repeat the reviewed migration and build on production, then publish through Vercel. Roll back the frontend if needed and retain transaction records.
5. Use Company Login → Review UPI orders. Open each pending order, check the bank ledger for a settled credit matching the payee, amount and unique UTR, then enter that reference, amount and a customer-facing review reason. Approve only after matching. Reject mismatches with an explanation. Never treat a screenshot, client callback or return from an app as proof. Use cart_review for cart orders instead of changing upi_payments directly.
6. Each checkout is a single payment. One month is prepaid, without recurring debit. Coupons reserve a use on order creation and release it on unpaid cancellation. Abandoned orders retain reservations until cancelled. Review stale orders and orphaned uploads before cleanup. Rejected orders remain in history. Customers should contact support before paying again. The portal reads the latest confirmed order. A first approval creates a missing legacy parent only. Refresh the portal after approval.


