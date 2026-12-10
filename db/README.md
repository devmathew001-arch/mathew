# Sahlahaly database migrations

Run in this order, from the repository root:

```bash
# one transaction, stop at the first error, roll everything back if any step fails
psql "$DB_URL" -v ON_ERROR_STOP=1 --single-transaction -f db/001_console.sql
psql "$DB_URL" -v ON_ERROR_STOP=1 --single-transaction -f db/002_faq_seed.sql
```

`--single-transaction` is the rollback plan: every statement in the file runs inside
one transaction, so a failed policy or trigger leaves the database exactly as it was
and nothing is half-created. `ON_ERROR_STOP=1` makes psql stop instead of pressing on.

## What 001 creates

- `plans` — the only price source. Public read (active rows), owner write.
- `site_settings` — links, banner, transfer details (public read), broadcast config
  (private). Owner write.
- `faqs` — public read of published rows, owner write.
- `page_views` — anyone may insert one visit row, only the owner may read.
- `payments` — **no customer and no anonymous visitor has any write**. Orders enter
  only through `start_transfer_order()`, which reads the amount from the plan row,
  takes identity from the session (or marks it unverified), and issues the single
  storage path the proof may be uploaded to. `attach_proof()` records the upload only
  once that object exists. Approval fields (`status`, `approved_amount`, `paid_at`,
  `decided_by`, `decided_at`) are writable by the owner alone, through RLS.
- `subscriptions` — owner read/write, customer reads own row. `v_subscriptions`
  computes the effective state (trial that ran out reads as `trial_ended`) at read
  time, so nothing depends on a scheduler.
- `broadcasts` — owner only. A send with no provider configured is recorded as
  `not_connected`, never as `sent`.
- Storage bucket `transfer-proofs`: private. Insert allowed only at the exact path of
  a pending order with no proof yet, image or PDF, under 8 MB. Read is owner only.

## Rollback after a successful run

```sql
drop view if exists public.v_subscriptions;
drop function if exists public.attach_proof(uuid);
drop function if exists public.start_transfer_order(text,text,text,text,text,text);
drop trigger if exists teachers_start_trial on public.teachers;
drop trigger if exists venues_start_trial on public.venues;
drop function if exists public.start_subscription_trial();
drop table if exists public.broadcasts, public.payments, public.page_views,
                     public.faqs, public.site_settings, public.plans, public.subscriptions;
delete from storage.objects where bucket_id = 'transfer-proofs';
delete from storage.buckets where id = 'transfer-proofs';
```

Nothing here touches an existing table except three `add column if not exists`
(teachers/venues `powered_by_hidden`, venues `plan`) and two triggers.
