-- =====================================================================
-- Sahlahaly — owner console schema
-- Idempotent: safe to run again. Everything owner-only is behind RLS.
-- No cron anywhere: trial and period states are computed at read time.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- owner
create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.owners o where o.user_id = auth.uid());
$$;
grant execute on function public.is_owner() to anon, authenticated;

-- ---------------------------------------------------------------- plans
create table if not exists public.plans (
  id          text primary key,
  product     text not null,
  name_ar     text not null,
  name_en     text,
  price_egp   numeric(10,2) not null check (price_egp >= 0),
  billing     text not null default 'once' check (billing in ('once', 'month')),
  sort        integer not null default 0,
  is_active   boolean not null default true,
  note_ar     text,
  updated_at  timestamptz not null default now()
);
alter table public.plans enable row level security;
drop policy if exists plans_public_read on public.plans;
create policy plans_public_read on public.plans
  for select to anon, authenticated using (is_active);
drop policy if exists plans_owner_all on public.plans;
create policy plans_owner_all on public.plans
  for all to authenticated using (public.is_owner()) with check (public.is_owner());
grant select on public.plans to anon;
grant select, insert, update, delete on public.plans to authenticated;

insert into public.plans (id, product, name_ar, name_en, price_egp, billing, sort) values
  ('invite_basic',   'invites',  'أساسي',       'Basic',          249, 'once',  10),
  ('invite_full',    'invites',  'كامل',        'Full',           449, 'once',  20),
  ('invite_premium', 'invites',  'بريميوم',     'Premium',        749, 'once',  30),
  ('teachers_30',    'teachers', '٣٠ طالب',     '30 students',    149, 'month', 10),
  ('teachers_100',   'teachers', '١٠٠ طالب',    '100 students',   249, 'month', 20),
  ('teachers_300',   'teachers', '٣٠٠ طالب',    '300 students',   449, 'month', 30),
  ('teachers_1000',  'teachers', '١٠٠٠ طالب',   '1000 students',  699, 'month', 40),
  ('menu_basic',     'menu',     'أساسي',       'Basic',          299, 'month', 10),
  ('menu_pro',       'menu',     'برو',         'Pro',            499, 'month', 20),
  ('bookings_monthly','bookings','نظام الحجوزات','Bookings',      249, 'month', 10)
on conflict (id) do nothing;

-- --------------------------------------------------------- site settings
create table if not exists public.site_settings (
  key         text primary key,
  value       jsonb not null,
  is_public   boolean not null default true,
  updated_at  timestamptz not null default now()
);
alter table public.site_settings enable row level security;
drop policy if exists settings_public_read on public.site_settings;
create policy settings_public_read on public.site_settings
  for select to anon, authenticated using (is_public);
drop policy if exists settings_owner_all on public.site_settings;
create policy settings_owner_all on public.site_settings
  for all to authenticated using (public.is_owner()) with check (public.is_owner());
grant select on public.site_settings to anon;
grant select, insert, update, delete on public.site_settings to authenticated;

insert into public.site_settings (key, value, is_public) values
  ('links', jsonb_build_object(
     'whatsapp', '201289301046',
     'email',    'sahlahaly@zohomail.com',
     'instagram','https://www.instagram.com/sahlahaly.ai',
     'facebook', 'https://www.facebook.com/share/18Y5e75HLF/',
     'tiktok',   'https://www.tiktok.com/@sahlahaly_online'
   ), true),
  ('banner', jsonb_build_object(
     'enabled', false,
     'text_ar', '',
     'text_en', '',
     'link',    ''
   ), true),
  ('transfer', jsonb_build_object(
     'bank_name', '',
     'account_name', '',
     'account_number', '',
     'instapay', '',
     'note', ''
   ), true),
  ('broadcast', jsonb_build_object(
     'email_configured',    false,
     'whatsapp_configured', false
   ), false)
on conflict (key) do nothing;

-- ------------------------------------------------------------------ faqs
create table if not exists public.faqs (
  id           uuid primary key default gen_random_uuid(),
  question_ar  text not null,
  answer_ar    text not null,
  question_en  text,
  answer_en    text,
  sort         integer not null default 0,
  is_published boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
alter table public.faqs enable row level security;
drop policy if exists faqs_public_read on public.faqs;
create policy faqs_public_read on public.faqs
  for select to anon, authenticated using (is_published);
drop policy if exists faqs_owner_all on public.faqs;
create policy faqs_owner_all on public.faqs
  for all to authenticated using (public.is_owner()) with check (public.is_owner());
grant select on public.faqs to anon;
grant select, insert, update, delete on public.faqs to authenticated;

-- ------------------------------------------------------------ page views
create table if not exists public.page_views (
  id         bigserial primary key,
  path       text not null,
  referrer   text,
  visitor    text,
  device     text,
  created_at timestamptz not null default now()
);
create index if not exists page_views_created_idx on public.page_views (created_at desc);
create index if not exists page_views_path_idx on public.page_views (path);
alter table public.page_views enable row level security;
drop policy if exists views_anyone_insert on public.page_views;
create policy views_anyone_insert on public.page_views
  for insert to anon, authenticated with check (char_length(path) between 1 and 200);
drop policy if exists views_owner_read on public.page_views;
create policy views_owner_read on public.page_views
  for select to authenticated using (public.is_owner());
grant insert on public.page_views to anon;
grant select, insert on public.page_views to authenticated;
grant usage, select on sequence public.page_views_id_seq to anon, authenticated;

-- -------------------------------------------------------------- payments
create table if not exists public.payments (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid references auth.users(id) on delete set null,
  customer_name   text,
  customer_contact text,
  customer_email  text,
  product         text,
  plan_id         text references public.plans(id) on delete set null,
  plan_label      text,
  amount          numeric(10,2) not null check (amount >= 0),
  currency        text not null default 'EGP',
  method          text not null default 'transfer' check (method in ('card', 'transfer')),
  status          text not null default 'pending' check (status in ('pending', 'paid', 'rejected', 'refunded')),
  reference       text,
  note            text,
  proof_path      text,
  paid_at         timestamptz,
  decided_by      text,
  decided_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists payments_created_idx on public.payments (created_at desc);
create index if not exists payments_status_idx on public.payments (status);
alter table public.payments enable row level security;
drop policy if exists payments_customer_insert on public.payments;
create policy payments_customer_insert on public.payments
  for insert to anon, authenticated
  with check (status = 'pending' and amount > 0 and method = 'transfer');
drop policy if exists payments_owner_all on public.payments;
create policy payments_owner_all on public.payments
  for all to authenticated using (public.is_owner()) with check (public.is_owner());
drop policy if exists payments_customer_read on public.payments;
create policy payments_customer_read on public.payments
  for select to authenticated using (user_id = auth.uid());
grant select, insert on public.payments to anon;
grant select, insert, update, delete on public.payments to authenticated;

-- --------------------------------------------------------- subscriptions
create table if not exists public.subscriptions (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid references auth.users(id) on delete set null,
  teacher_id         uuid,
  venue_id           uuid,
  product            text not null,
  plan_id            text references public.plans(id) on delete set null,
  status             text not null default 'trialing'
                     check (status in ('trialing', 'active', 'past_due', 'canceled')),
  name               text,
  contact            text,
  price_egp          numeric(10,2),
  trial_started_at   timestamptz default now(),
  trial_ends_at      timestamptz,
  started_at         timestamptz default now(),
  current_period_end timestamptz,
  canceled_at        timestamptz,
  note               text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists subs_status_idx on public.subscriptions (status);
create index if not exists subs_teacher_idx on public.subscriptions (teacher_id);
alter table public.subscriptions enable row level security;
drop policy if exists subs_owner_all on public.subscriptions;
create policy subs_owner_all on public.subscriptions
  for all to authenticated using (public.is_owner()) with check (public.is_owner());
drop policy if exists subs_customer_read on public.subscriptions;
create policy subs_customer_read on public.subscriptions
  for select to authenticated using (user_id = auth.uid());
grant select on public.subscriptions to authenticated;
grant select, insert, update, delete on public.subscriptions to authenticated;

-- effective state without a scheduler: a trial that ran out reads as ended
create or replace view public.v_subscriptions
with (security_invoker = true) as
select
  s.*,
  case
    when s.status = 'trialing' and s.trial_ends_at is not null and s.trial_ends_at <= now()
      then 'trial_ended'
    when s.status = 'active' and s.current_period_end is not null and s.current_period_end <= now()
      then 'past_due'
    else s.status
  end as effective_status,
  case
    when s.status = 'trialing' and s.trial_ends_at > now()
      then ceil(extract(epoch from (s.trial_ends_at - now())) / 86400)::int
    else null
  end as trial_days_left,
  case
    when s.current_period_end is not null then s.current_period_end
    when s.status = 'trialing' then s.trial_ends_at
    else null
  end as renews_at
from public.subscriptions s;
grant select on public.v_subscriptions to authenticated;

-- ------------------------------------------------------------ broadcasts
create table if not exists public.broadcasts (
  id              uuid primary key default gen_random_uuid(),
  channel         text not null check (channel in ('email', 'whatsapp')),
  subject         text,
  body            text not null,
  audience        text not null,
  recipient_count integer,
  status          text not null default 'pending'
                  check (status in ('pending', 'sent', 'failed', 'not_connected')),
  error           text,
  created_by      text,
  created_at      timestamptz not null default now(),
  sent_at         timestamptz
);
alter table public.broadcasts enable row level security;
drop policy if exists broadcasts_owner_all on public.broadcasts;
create policy broadcasts_owner_all on public.broadcasts
  for all to authenticated using (public.is_owner()) with check (public.is_owner());
grant select, insert, update, delete on public.broadcasts to authenticated;

-- ------------------------------------------------- trials without a cron
create or replace function public.teacher_plan_id(p text)
returns text language sql immutable as $$
  select case regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g')
    when '149' then 'teachers_30'
    when '249' then 'teachers_100'
    when '449' then 'teachers_300'
    when '699' then 'teachers_1000'
    when '30'  then 'teachers_30'
    when '100' then 'teachers_100'
    when '300' then 'teachers_300'
    when '1000' then 'teachers_1000'
    else 'teachers_30'
  end;
$$;

create or replace function public.start_subscription_trial()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_product text;
  v_plan    text;
  v_id      uuid;
begin
  if tg_table_name = 'teachers' then
    v_product := 'teachers'; v_id := new.id; v_plan := public.teacher_plan_id(new.plan);
  else
    v_product := 'menu';     v_id := new.id; v_plan := 'menu_basic';
  end if;

  if exists (select 1 from public.subscriptions s where s.product = v_product
               and ((v_product = 'teachers' and s.teacher_id = v_id)
                 or (v_product = 'menu' and s.venue_id = v_id))) then
    return new;
  end if;

  insert into public.subscriptions
    (teacher_id, venue_id, product, plan_id, status, name, contact,
     price_egp, trial_started_at, trial_ends_at, started_at)
  values
    (case when v_product = 'teachers' then v_id end,
     case when v_product = 'menu' then v_id end,
     v_product, v_plan, 'trialing',
     coalesce(new.name, new.name_ar), new.phone,
     (select price_egp from public.plans where id = v_plan),
     now(), now() + interval '7 days', now());
  return new;
end $$;

alter table public.teachers add column if not exists powered_by_hidden boolean not null default false;
alter table public.venues   add column if not exists powered_by_hidden boolean not null default false;
alter table public.venues   add column if not exists plan text;

drop trigger if exists teachers_start_trial on public.teachers;
create trigger teachers_start_trial after insert on public.teachers
  for each row execute function public.start_subscription_trial();

drop trigger if exists venues_start_trial on public.venues;
create trigger venues_start_trial after insert on public.venues
  for each row execute function public.start_subscription_trial();

-- backfill: existing teachers get a subscription row in whatever state matches
insert into public.subscriptions (teacher_id, product, plan_id, status, name, contact,
                                  price_egp, trial_started_at, trial_ends_at, started_at, current_period_end)
select t.id, 'teachers', public.teacher_plan_id(t.plan),
       case when coalesce((t.data -> 'plan' ->> 'active')::boolean, false) then 'active' else 'canceled' end,
       t.name, t.phone,
       (select price_egp from public.plans where id = public.teacher_plan_id(t.plan)),
       t.created_at, t.created_at,
       t.created_at,
       case when coalesce((t.data -> 'plan' ->> 'active')::boolean, false)
            then coalesce(nullif(t.data -> 'plan' ->> 'expiresAt', '')::timestamptz, now() + interval '30 days')
            else null end
from public.teachers t
where not exists (select 1 from public.subscriptions s where s.teacher_id = t.id);

-- ------------------------------------------------------- storage: proofs
insert into storage.buckets (id, name, public)
values ('transfer-proofs', 'transfer-proofs', false)
on conflict (id) do nothing;

drop policy if exists transfer_proofs_upload on storage.objects;
create policy transfer_proofs_upload on storage.objects
  for insert to anon, authenticated with check (bucket_id = 'transfer-proofs');

drop policy if exists transfer_proofs_owner_read on storage.objects;
create policy transfer_proofs_owner_read on storage.objects
  for select to authenticated using (bucket_id = 'transfer-proofs' and public.is_owner());

-- ------------------------------------------------------------ timestamps
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists plans_touch on public.plans;
create trigger plans_touch before update on public.plans
  for each row execute function public.touch_updated_at();
drop trigger if exists settings_touch on public.site_settings;
create trigger settings_touch before update on public.site_settings
  for each row execute function public.touch_updated_at();
drop trigger if exists faqs_touch on public.faqs;
create trigger faqs_touch before update on public.faqs
  for each row execute function public.touch_updated_at();
drop trigger if exists payments_touch on public.payments;
create trigger payments_touch before update on public.payments
  for each row execute function public.touch_updated_at();
drop trigger if exists subs_touch on public.subscriptions;
create trigger subs_touch before update on public.subscriptions
  for each row execute function public.touch_updated_at();

-- PostgREST picks the new tables up without a restart
notify pgrst, 'reload schema';
