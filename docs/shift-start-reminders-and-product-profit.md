# Shift-start reminders and product profit

## Shift reminders

Scheduled employees receive separate reminders 60 and 30 minutes before a shift starts. Email uses the employee's confirmed account email. Browser push requires the employee to enable **Shift push reminders** in Shifts on each device and allow browser notifications.

The database cron `afyadawa-shift-start-delivery` runs every minute and calls the `shift-reminders-dispatch` Edge Function. The worker authenticates its private scheduler secret, then claims leased delivery jobs. It rechecks the current shift revision, assignment, branch and membership immediately before sending. Old or cancelled assignments do not produce reminders. Reminder delivery never starts attendance.

Provider credentials, the scheduler secret and VAPID keys are stored in Supabase Vault, not in browser code. With authorized server environment variables configured, run:

```sh
node --env-file=.env.local scripts/configure-shift-reminders.mjs
node --env-file=.env.local scripts/check-shift-reminders.mjs
```

Configuration preserves an existing VAPID keypair. The check verifies authentication and readiness using dry-run mode; it does not send email or push notifications. The worker has its own secret authentication, so platform JWT verification is disabled for this endpoint. Delivery tables and configuration RPCs are restricted to the service role; authenticated device registration is limited to the current user.

## Top Products by Profit

The dashboard uses recorded transaction costs, allocates invoice discounts across line items and excludes tax. Valid zero costs and losses are retained. A product with incomplete historical cost coverage is excluded from the ranking with an explanation, rather than assigned a guessed margin.

Retail costs come from sale-time snapshots. Confirmed wholesale orders capture the actual FIFO batch costs into the private `afyadawa_private.wholesale_cost_snapshots` table. Historical wholesale costs are not reconstructed from current prices. Cost access requires server-verified buying, finance and sales permissions and remains tenant scoped.

## Development ownership

Maintain these features directly through repository code, versioned SQL migrations and authorized Supabase tooling. No Lovable delegation or credits are required. Apply future database corrections as forward migrations; do not rewrite already applied migrations.
