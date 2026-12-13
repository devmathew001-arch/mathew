-- =====================================================================
--  Sahlahaly Menu SaaS — schema `menu`
--  Isolated from public. All tenant data carries restaurant_id + RLS.
-- =====================================================================
create schema if not exists menu;
grant usage on schema menu to anon, authenticated, service_role;

-- ---------------------------------------------------------------- enums
do $$ begin
  create type menu.member_role as enum ('owner','manager','cashier','staff','viewer');
exception when duplicate_object then null; end $$;
do $$ begin
  create type menu.order_status as enum ('new','preparing','ready','completed','cancelled');
exception when duplicate_object then null; end $$;
do $$ begin
  create type menu.order_type as enum ('dine_in','takeaway','delivery');
exception when duplicate_object then null; end $$;
do $$ begin
  create type menu.loyalty_mode as enum ('points','stamps','both');
exception when duplicate_object then null; end $$;
do $$ begin
  create type menu.reward_kind as enum ('free_item','percent','fixed','free_product');
exception when duplicate_object then null; end $$;
do $$ begin
  create type menu.review_status as enum ('pending','approved','rejected');
exception when duplicate_object then null; end $$;
do $$ begin
  create type menu.redemption_status as enum ('issued','redeemed','cancelled','expired');
exception when duplicate_object then null; end $$;

-- ------------------------------------------------------------ restaurants
create table if not exists menu.restaurants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]([a-z0-9-]{0,40}[a-z0-9])?$'),
  name_ar text not null,
  name_en text,
  tagline_ar text, tagline_en text,
  about_ar text, about_en text,
  logo_url text, cover_url text,
  phone text, whatsapp text, email text,
  address_ar text, address_en text, city text,
  maps_url text, lat double precision, lng double precision,
  instagram text, facebook text, tiktok text, website text,
  currency text not null default 'EGP',
  timezone text not null default 'Africa/Cairo',
  primary_color text not null default '#7c5cff',
  accent_color text not null default '#22d3ee',
  theme text not null default 'dark' check (theme in ('dark','light')),
  default_locale text not null default 'ar' check (default_locale in ('ar','en')),
  plan text not null default 'pro',
  is_active boolean not null default true,
  is_demo boolean not null default false,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists menu.members (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references menu.restaurants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role menu.member_role not null default 'staff',
  display_name text,
  email text,
  permissions jsonb not null default '{}'::jsonb,
  status text not null default 'active' check (status in ('active','invited','disabled')),
  created_at timestamptz not null default now(),
  unique (restaurant_id, user_id)
);
create index if not exists members_user_idx on menu.members(user_id);
create index if not exists members_rest_idx on menu.members(restaurant_id);

create table if not exists menu.super_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------ menu build
create table if not exists menu.categories (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references menu.restaurants(id) on delete cascade,
  name_ar text not null,
  name_en text,
  description_ar text, description_en text,
  icon text,
  image_url text,
  sort_order int not null default 0,
  is_active boolean not null default true,
  availability jsonb,
  created_at timestamptz not null default now()
);
create index if not exists categories_rest_idx on menu.categories(restaurant_id, sort_order);

create table if not exists menu.products (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references menu.restaurants(id) on delete cascade,
  category_id uuid references menu.categories(id) on delete set null,
  name_ar text not null,
  name_en text,
  description_ar text, description_en text,
  images jsonb not null default '[]'::jsonb,
  price numeric(10,2) not null default 0,
  compare_price numeric(10,2),
  calories int,
  prep_minutes int,
  allergens text[] not null default '{}',
  labels text[] not null default '{}',
  is_available boolean not null default true,
  is_featured boolean not null default false,
  sort_order int not null default 0,
  availability jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists products_rest_idx on menu.products(restaurant_id, category_id, sort_order);

create table if not exists menu.option_groups (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references menu.restaurants(id) on delete cascade,
  product_id uuid not null references menu.products(id) on delete cascade,
  name_ar text not null,
  name_en text,
  kind text not null default 'single' check (kind in ('single','multi')),
  is_required boolean not null default false,
  min_select int not null default 0,
  max_select int not null default 1,
  sort_order int not null default 0
);
create index if not exists option_groups_product_idx on menu.option_groups(product_id);

create table if not exists menu.option_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references menu.restaurants(id) on delete cascade,
  group_id uuid not null references menu.option_groups(id) on delete cascade,
  name_ar text not null,
  name_en text,
  price_delta numeric(10,2) not null default 0,
  is_available boolean not null default true,
  sort_order int not null default 0
);
create index if not exists option_items_group_idx on menu.option_items(group_id);

-- ------------------------------------------------------------- floor plan
create table if not exists menu.dining_tables (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references menu.restaurants(id) on delete cascade,
  label text not null,
  seats int not null default 2,
  zone text,
  status text not null default 'free' check (status in ('free','seated','reserved','cleaning')),
  qr_token text not null unique default encode(gen_random_bytes(9),'hex'),
  created_at timestamptz not null default now()
);
create index if not exists tables_rest_idx on menu.dining_tables(restaurant_id);

create table if not exists menu.qr_codes (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references menu.restaurants(id) on delete cascade,
  table_id uuid references menu.dining_tables(id) on delete set null,
  kind text not null default 'menu' check (kind in ('menu','table','loyalty')),
  token text not null unique default encode(gen_random_bytes(9),'hex'),
  label text,
  scans int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists qr_rest_idx on menu.qr_codes(restaurant_id);

-- -------------------------------------------------------------- loyalty
create table if not exists menu.loyalty_settings (
  restaurant_id uuid primary key references menu.restaurants(id) on delete cascade,
  mode menu.loyalty_mode not null default 'both',
  points_per_currency numeric(10,3) not null default 0.1,
  min_redeem_points int not null default 50,
  welcome_points int not null default 20,
  birthday_points int not null default 50,
  promo_points int not null default 0,
  points_expiry_days int not null default 0,
  stamp_goal int not null default 10,
  stamp_reward_ar text, stamp_reward_en text,
  stamp_design text not null default 'bean',
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists menu.levels (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references menu.restaurants(id) on delete cascade,
  name_ar text not null,
  name_en text,
  color text not null default '#cd7f32',
  min_points int not null default 0,
  benefits_ar text, benefits_en text,
  sort_order int not null default 0
);
create index if not exists levels_rest_idx on menu.levels(restaurant_id, min_points);

create table if not exists menu.customers (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references menu.restaurants(id) on delete cascade,
  name text not null,
  phone text not null,
  email text,
  birthday date,
  membership_no text not null default 'M' || lpad((floor(random()*1000000))::text, 6, '0'),
  notes text,
  points int not null default 0 check (points >= 0),
  stamps int not null default 0 check (stamps >= 0),
  total_spent numeric(12,2) not null default 0,
  visits int not null default 0,
  level_id uuid references menu.levels(id) on delete set null,
  last_visit_at timestamptz,
  status text not null default 'active' check (status in ('active','blocked')),
  created_at timestamptz not null default now(),
  unique (restaurant_id, phone)
);
create index if not exists customers_rest_idx on menu.customers(restaurant_id, created_at desc);

create table if not exists menu.loyalty_cards (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references menu.restaurants(id) on delete cascade,
  customer_id uuid not null unique references menu.customers(id) on delete cascade,
  card_no text not null,
  token text not null unique default encode(gen_random_bytes(16),'hex'),
  status text not null default 'active' check (status in ('active','frozen')),
  issued_at timestamptz not null default now()
);

create table if not exists menu.stamp_campaigns (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references menu.restaurants(id) on delete cascade,
  name_ar text not null,
  name_en text,
  stamps_required int not null default 10,
  reward_ar text, reward_en text,
  design text not null default 'bean',
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists menu.point_transactions (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references menu.restaurants(id) on delete cascade,
  customer_id uuid not null references menu.customers(id) on delete cascade,
  delta int not null,
  kind text not null check (kind in ('earn','redeem','adjust','expire','bonus','welcome','birthday')),
  reason text,
  order_id uuid,
  staff_id uuid,
  balance_after int not null default 0,
  idempotency_key text,
  created_at timestamptz not null default now()
);
create unique index if not exists point_tx_idem_idx on menu.point_transactions(restaurant_id, idempotency_key) where idempotency_key is not null;
create index if not exists point_tx_cust_idx on menu.point_transactions(customer_id, created_at desc);

create table if not exists menu.stamp_transactions (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references menu.restaurants(id) on delete cascade,
  customer_id uuid not null references menu.customers(id) on delete cascade,
  campaign_id uuid references menu.stamp_campaigns(id) on delete set null,
  delta int not null,
  kind text not null check (kind in ('earn','redeem','adjust')),
  order_id uuid,
  staff_id uuid,
  idempotency_key text,
  created_at timestamptz not null default now()
);
create unique index if not exists stamp_tx_idem_idx on menu.stamp_transactions(restaurant_id, idempotency_key) where idempotency_key is not null;
create index if not exists stamp_tx_cust_idx on menu.stamp_transactions(customer_id, created_at desc);

create table if not exists menu.rewards (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references menu.restaurants(id) on delete cascade,
  name_ar text not null,
  name_en text,
  description_ar text, description_en text,
  kind menu.reward_kind not null default 'free_item',
  value numeric(10,2) not null default 0,
  product_id uuid references menu.products(id) on delete set null,
  points_cost int not null default 0,
  image_url text,
  stock int,
  per_customer_limit int,
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists rewards_rest_idx on menu.rewards(restaurant_id);

create table if not exists menu.redemptions (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references menu.restaurants(id) on delete cascade,
  reward_id uuid references menu.rewards(id) on delete set null,
  customer_id uuid not null references menu.customers(id) on delete cascade,
  staff_id uuid,
  points_spent int not null default 0,
  code text not null unique,
  status menu.redemption_status not null default 'issued',
  issued_at timestamptz not null default now(),
  redeemed_at timestamptz,
  idempotency_key text
);
create unique index if not exists redemption_idem_idx on menu.redemptions(restaurant_id, idempotency_key) where idempotency_key is not null;
create index if not exists redemption_rest_idx on menu.redemptions(restaurant_id, issued_at desc);

-- --------------------------------------------------------------- orders
create table if not exists menu.orders (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references menu.restaurants(id) on delete cascade,
  number int not null,
  type menu.order_type not null default 'dine_in',
  status menu.order_status not null default 'new',
  table_id uuid references menu.dining_tables(id) on delete set null,
  table_label text,
  customer_id uuid references menu.customers(id) on delete set null,
  customer_name text,
  customer_phone text,
  address text,
  subtotal numeric(12,2) not null default 0,
  discount numeric(12,2) not null default 0,
  delivery_fee numeric(12,2) not null default 0,
  tax numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  points_earned int not null default 0,
  stamps_earned int not null default 0,
  notes text,
  source text not null default 'qr' check (source in ('qr','website','staff')),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, number)
);
create index if not exists orders_rest_idx on menu.orders(restaurant_id, created_at desc);
create index if not exists orders_status_idx on menu.orders(restaurant_id, status);

create table if not exists menu.order_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references menu.restaurants(id) on delete cascade,
  order_id uuid not null references menu.orders(id) on delete cascade,
  product_id uuid references menu.products(id) on delete set null,
  name_ar text not null,
  name_en text,
  qty int not null default 1 check (qty > 0),
  unit_price numeric(10,2) not null default 0,
  options jsonb not null default '[]'::jsonb,
  line_total numeric(12,2) not null default 0,
  notes text
);
create index if not exists order_items_order_idx on menu.order_items(order_id);

-- --------------------------------------------------- offers / reviews etc
create table if not exists menu.offers (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references menu.restaurants(id) on delete cascade,
  title_ar text not null,
  title_en text,
  description_ar text, description_en text,
  image_url text,
  kind text not null default 'percent' check (kind in ('percent','fixed','free_item','bogo')),
  value numeric(10,2) not null default 0,
  code text,
  min_order numeric(10,2) not null default 0,
  starts_at timestamptz,
  ends_at timestamptz,
  usage_limit int,
  used_count int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists offers_rest_idx on menu.offers(restaurant_id);

create table if not exists menu.reviews (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references menu.restaurants(id) on delete cascade,
  customer_name text not null,
  rating int not null check (rating between 1 and 5),
  comment text,
  status menu.review_status not null default 'pending',
  created_at timestamptz not null default now()
);
create index if not exists reviews_rest_idx on menu.reviews(restaurant_id, status);

create table if not exists menu.notifications (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references menu.restaurants(id) on delete cascade,
  audience text not null default 'staff' check (audience in ('staff','owner','all')),
  kind text not null default 'info',
  title text not null,
  body text,
  is_read boolean not null default false,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists notif_rest_idx on menu.notifications(restaurant_id, created_at desc);

create table if not exists menu.audit_logs (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references menu.restaurants(id) on delete cascade,
  actor_id uuid,
  actor_name text,
  action text not null,
  entity text,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_rest_idx on menu.audit_logs(restaurant_id, created_at desc);

create table if not exists menu.events (
  id bigserial primary key,
  restaurant_id uuid not null references menu.restaurants(id) on delete cascade,
  kind text not null check (kind in ('site_view','menu_view','qr_scan','product_view','order','loyalty_join','reward_redeem')),
  entity_id text,
  session_id text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists events_rest_idx on menu.events(restaurant_id, kind, created_at desc);

create table if not exists menu.plans (
  code text primary key,
  name_ar text not null,
  name_en text,
  price_monthly numeric(10,2) not null default 0,
  features jsonb not null default '[]'::jsonb,
  sort_order int not null default 0
);

-- ================================================================ helpers
create or replace function menu.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

drop trigger if exists restaurants_touch on menu.restaurants;
create trigger restaurants_touch before update on menu.restaurants
  for each row execute function menu.touch_updated_at();
drop trigger if exists products_touch on menu.products;
create trigger products_touch before update on menu.products
  for each row execute function menu.touch_updated_at();
drop trigger if exists orders_touch on menu.orders;
create trigger orders_touch before update on menu.orders
  for each row execute function menu.touch_updated_at();

-- membership checks (security definer: no recursive RLS)
create or replace function menu.is_member(rid uuid) returns boolean
language sql stable security definer set search_path = menu, public as $$
  select exists (select 1 from menu.members m
                 where m.restaurant_id = rid and m.user_id = auth.uid() and m.status = 'active')
$$;

create or replace function menu.has_role(rid uuid, roles text[]) returns boolean
language sql stable security definer set search_path = menu, public as $$
  select exists (select 1 from menu.members m
                 where m.restaurant_id = rid and m.user_id = auth.uid()
                   and m.status = 'active' and m.role::text = any(roles))
$$;

create or replace function menu.is_super_admin() returns boolean
language sql stable security definer set search_path = menu, public as $$
  select exists (select 1 from menu.super_admins s where s.user_id = auth.uid())
$$;

create or replace function menu.my_restaurants() returns table (restaurant_id uuid, role text, name_ar text, slug text)
language sql stable security definer set search_path = menu, public as $$
  select r.id, m.role::text, r.name_ar, r.slug
  from menu.members m join menu.restaurants r on r.id = m.restaurant_id
  where m.user_id = auth.uid() and m.status = 'active'
  order by m.created_at
$$;

create or replace function menu.level_for(rid uuid, pts int) returns uuid
language sql stable security definer set search_path = menu, public as $$
  select l.id from menu.levels l where l.restaurant_id = rid and l.min_points <= pts
  order by l.min_points desc limit 1
$$;

-- ================================================================== RLS
alter table menu.restaurants        enable row level security;
alter table menu.members            enable row level security;
alter table menu.super_admins       enable row level security;
alter table menu.categories         enable row level security;
alter table menu.products           enable row level security;
alter table menu.option_groups      enable row level security;
alter table menu.option_items       enable row level security;
alter table menu.dining_tables      enable row level security;
alter table menu.qr_codes           enable row level security;
alter table menu.loyalty_settings   enable row level security;
alter table menu.levels             enable row level security;
alter table menu.customers          enable row level security;
alter table menu.loyalty_cards      enable row level security;
alter table menu.stamp_campaigns    enable row level security;
alter table menu.point_transactions enable row level security;
alter table menu.stamp_transactions enable row level security;
alter table menu.rewards            enable row level security;
alter table menu.redemptions        enable row level security;
alter table menu.orders             enable row level security;
alter table menu.order_items        enable row level security;
alter table menu.offers             enable row level security;
alter table menu.reviews            enable row level security;
alter table menu.notifications      enable row level security;
alter table menu.audit_logs         enable row level security;
alter table menu.events             enable row level security;
alter table menu.plans              enable row level security;

-- restaurants: public read of active tenants, staff read all own, owners edit
drop policy if exists restaurants_public_read on menu.restaurants;
create policy restaurants_public_read on menu.restaurants for select
  using (is_active = true or menu.is_member(id) or menu.is_super_admin());
drop policy if exists restaurants_write on menu.restaurants;
create policy restaurants_write on menu.restaurants for update
  using (menu.has_role(id, array['owner','manager']) or menu.is_super_admin())
  with check (menu.has_role(id, array['owner','manager']) or menu.is_super_admin());
drop policy if exists restaurants_insert on menu.restaurants;
create policy restaurants_insert on menu.restaurants for insert
  with check (menu.is_super_admin());

-- members
drop policy if exists members_read on menu.members;
create policy members_read on menu.members for select
  using (user_id = auth.uid() or menu.is_member(restaurant_id) or menu.is_super_admin());
drop policy if exists members_write on menu.members;
create policy members_write on menu.members for all
  using (menu.has_role(restaurant_id, array['owner','manager']) or menu.is_super_admin())
  with check (menu.has_role(restaurant_id, array['owner','manager']) or menu.is_super_admin());

-- super admins table: only super admins read it
drop policy if exists super_admins_read on menu.super_admins;
create policy super_admins_read on menu.super_admins for select using (menu.is_super_admin());

-- generic tenant tables: staff read, owner/manager write
do $$
declare t text;
begin
  foreach t in array array['categories','products','option_groups','option_items','dining_tables',
                           'qr_codes','loyalty_settings','levels','stamp_campaigns','rewards',
                           'offers','notifications','audit_logs','events']
  loop
    execute format('drop policy if exists %I_read on menu.%I', t, t);
    execute format($f$create policy %I_read on menu.%I for select using (
        menu.is_member(restaurant_id) or menu.is_super_admin()
        or (select true from menu.restaurants r where r.id = restaurant_id and r.is_active))$f$, t, t);
    execute format('drop policy if exists %I_write on menu.%I', t, t);
    execute format($f$create policy %I_write on menu.%I for all using (
        menu.has_role(restaurant_id, array['owner','manager']) or menu.is_super_admin())
        with check (menu.has_role(restaurant_id, array['owner','manager']) or menu.is_super_admin())$f$, t, t);
  end loop;
end $$;

-- public menu reads (active restaurants only, no cost/secret data in these tables)
do $$
declare t text;
begin
  foreach t in array array['categories','products','option_groups','option_items','levels',
                           'loyalty_settings','stamp_campaigns','rewards','offers']
  loop
    execute format('drop policy if exists %I_public on menu.%I', t, t);
    execute format($f$create policy %I_public on menu.%I for select using (
        exists (select 1 from menu.restaurants r where r.id = restaurant_id and r.is_active))$f$, t, t);
  end loop;
end $$;

-- reviews: public reads approved only
drop policy if exists reviews_public on menu.reviews;
create policy reviews_public on menu.reviews for select
  using (status = 'approved' or menu.is_member(restaurant_id) or menu.is_super_admin());
drop policy if exists reviews_write on menu.reviews;
create policy reviews_write on menu.reviews for update
  using (menu.has_role(restaurant_id, array['owner','manager']) or menu.is_super_admin())
  with check (menu.has_role(restaurant_id, array['owner','manager']) or menu.is_super_admin());

-- CRM + loyalty internals: staff only
do $$
declare t text;
begin
  foreach t in array array['customers','loyalty_cards','point_transactions','stamp_transactions','redemptions']
  loop
    execute format('drop policy if exists %I_read on menu.%I', t, t);
    execute format('create policy %I_read on menu.%I for select using (menu.is_member(restaurant_id) or menu.is_super_admin())', t, t);
    execute format('drop policy if exists %I_write on menu.%I', t, t);
    execute format($f$create policy %I_write on menu.%I for all using (
        menu.has_role(restaurant_id, array['owner','manager','cashier']) or menu.is_super_admin())
        with check (menu.has_role(restaurant_id, array['owner','manager','cashier']) or menu.is_super_admin())$f$, t, t);
  end loop;
end $$;

-- orders: staff of the tenant
drop policy if exists orders_read on menu.orders;
create policy orders_read on menu.orders for select using (menu.is_member(restaurant_id) or menu.is_super_admin());
drop policy if exists orders_write on menu.orders;
create policy orders_write on menu.orders for all using (
    menu.has_role(restaurant_id, array['owner','manager','cashier','staff']) or menu.is_super_admin())
  with check (menu.has_role(restaurant_id, array['owner','manager','cashier','staff']) or menu.is_super_admin());
drop policy if exists order_items_read on menu.order_items;
create policy order_items_read on menu.order_items for select using (menu.is_member(restaurant_id) or menu.is_super_admin());
drop policy if exists order_items_write on menu.order_items;
create policy order_items_write on menu.order_items for all using (
    menu.has_role(restaurant_id, array['owner','manager','cashier','staff']) or menu.is_super_admin())
  with check (menu.has_role(restaurant_id, array['owner','manager','cashier','staff']) or menu.is_super_admin());

-- plans are public catalogue
drop policy if exists plans_public on menu.plans;
create policy plans_public on menu.plans for select using (true);

-- ============================================================== grants
grant all on all tables in schema menu to anon, authenticated, service_role;
grant all on all sequences in schema menu to anon, authenticated, service_role;
grant all on all routines in schema menu to anon, authenticated, service_role;
alter default privileges in schema menu grant all on tables to anon, authenticated, service_role;
alter default privileges in schema menu grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema menu grant all on routines to anon, authenticated, service_role;
