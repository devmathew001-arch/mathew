-- =====================================================================
--  Sahlahaly — per-tenant payment gateways (Kashier / Paymob / sandbox)
--
--  Each teacher and each restaurant connects *his own* gateway account.
--  The money goes to his account, the card is typed on the gateway's own
--  hosted page, and Sahlahaly never stores a card number.
--
--  Secrets live in pay.secrets: RLS on, no policies at all, so only the
--  service role (the pay edge function) can read them. The browser only
--  ever sees merchant id / public key, through pay.account_get().
-- =====================================================================
create schema if not exists pay;
grant usage on schema pay to anon, authenticated, service_role;

-- ------------------------------------------------------------- accounts
create table if not exists pay.accounts (
  id             uuid primary key default gen_random_uuid(),
  tenant_kind    text not null check (tenant_kind in ('teacher','restaurant')),
  tenant_id      uuid not null,
  provider       text not null,
  config         jsonb not null default '{}'::jsonb,
  mode           text not null default 'test' check (mode in ('test','live')),
  merchant_id    text,          -- Kashier MID
  public_key     text,          -- Kashier api-key / Paymob public key
  iframe_id      text,          -- Paymob iframe id
  integration_id text,          -- Paymob integration id
  enabled        boolean not null default false,
  verified_at    timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (tenant_kind, tenant_id)
);

-- the first cut of this table shipped without a provider-agnostic config block
alter table pay.accounts add column if not exists config jsonb not null default '{}'::jsonb;
alter table pay.accounts drop constraint if exists accounts_provider_check;

create table if not exists pay.secrets (
  account_id  uuid primary key references pay.accounts(id) on delete cascade,
  api_key     text,   -- Kashier api-key  / Paymob API key
  secret_key  text,   -- Kashier secret key (Authorization header)
  hmac_secret text    -- Paymob HMAC secret
);

-- ------------------------------------------------------------- sessions
create table if not exists pay.sessions (
  id            uuid primary key default gen_random_uuid(),
  account_id    uuid not null references pay.accounts(id) on delete cascade,
  tenant_kind   text not null,
  tenant_id     uuid not null,
  provider      text not null,
  mode          text not null,
  amount        numeric(12,2) not null check (amount > 0),
  currency      text not null default 'EGP',
  purpose       text not null,                 -- lesson | package | order
  ref           jsonb not null default '{}'::jsonb,
  description   text,
  customer      jsonb not null default '{}'::jsonb,
  return_to     text,
  status        text not null default 'created'
                check (status in ('created','pending','paid','failed','expired')),
  provider_ref  text,
  checkout_url  text,
  paid_at       timestamptz,
  created_at    timestamptz not null default now(),
  callback      jsonb
);
create index if not exists pay_sessions_tenant_idx on pay.sessions(tenant_kind, tenant_id, created_at desc);
create index if not exists pay_sessions_status_idx on pay.sessions(status);

alter table pay.accounts enable row level security;
alter table pay.secrets  enable row level security;
alter table pay.sessions enable row level security;
-- deliberately no policies: the tables are reachable only through the
-- security-definer functions below and through the service role.

-- ------------------------------------------------ who owns a tenant row
create or replace function pay.owns_tenant(p_kind text, p_tenant uuid)
returns boolean language plpgsql stable security definer
set search_path = pay, public as $$
declare v boolean := false;
begin
  if p_kind = 'teacher' and to_regclass('public.teachers') is not null then
    execute 'select exists (select 1 from public.teachers t where t.id = $1 and t.user_id = auth.uid())'
      into v using p_tenant;
  elsif p_kind = 'restaurant' and to_regclass('menu.members') is not null then
    execute 'select exists (select 1 from menu.members m where m.restaurant_id = $1 and m.user_id = auth.uid() and m.role in (''owner'',''manager'') and m.status = ''active'')'
      into v using p_tenant;
  end if;
  return coalesce(v, false);
end $$;

-- ------------------------------------------------- what the customer sees
create or replace function pay.config_public(p_kind text, p_tenant uuid)
returns jsonb language sql stable security definer
set search_path = pay as $$
  select coalesce(
    (select jsonb_build_object('enabled', true, 'provider', a.provider, 'mode', a.mode)
       from pay.accounts a
      where a.tenant_kind = p_kind and a.tenant_id = p_tenant and a.enabled),
    jsonb_build_object('enabled', false))
$$;

-- ----------------------------------------------------- what the owner sees
create or replace function pay.account_get(p_kind text, p_tenant uuid)
returns jsonb language sql stable security definer
set search_path = pay as $$
  select case when pay.owns_tenant(p_kind, p_tenant) then coalesce(
    (select jsonb_build_object(
        'provider', a.provider, 'mode', a.mode, 'enabled', a.enabled,
        'merchant_id', a.merchant_id, 'public_key', a.public_key,
        'iframe_id', a.iframe_id, 'integration_id', a.integration_id, 'config', a.config,
        'verified_at', a.verified_at, 'updated_at', a.updated_at,
        'has_api_key', coalesce(s.api_key, '') <> '',
        'has_secret_key', coalesce(s.secret_key, '') <> '',
        'has_hmac_secret', coalesce(s.hmac_secret, '') <> '')
       from pay.accounts a left join pay.secrets s on s.account_id = a.id
      where a.tenant_kind = p_kind and a.tenant_id = p_tenant),
    jsonb_build_object('provider','kashier','mode','test','enabled',false,
                       'has_api_key',false,'has_secret_key',false,'has_hmac_secret',false))
    else jsonb_build_object('error','forbidden') end
$$;

drop function if exists pay.account_save(text, uuid, text, text, text, text, text, text, text, text, text, boolean);

create or replace function pay.account_save(
  p_kind text, p_tenant uuid, p_provider text, p_mode text,
  p_merchant_id text default null, p_public_key text default null,
  p_iframe_id text default null, p_integration_id text default null,
  p_api_key text default null, p_secret_key text default null,
  p_hmac_secret text default null, p_enabled boolean default true,
  p_config jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer
set search_path = pay as $$
declare v_id uuid;
begin
  if not pay.owns_tenant(p_kind, p_tenant) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if p_provider not in ('kashier','paymob','sandbox','fawry','tap','paytabs','geidea') then
    return jsonb_build_object('ok', false, 'error', 'bad_provider');
  end if;
  if p_mode not in ('test','live') then
    return jsonb_build_object('ok', false, 'error', 'bad_mode');
  end if;

  insert into pay.accounts (tenant_kind, tenant_id, provider, mode, merchant_id, public_key,
                            iframe_id, integration_id, enabled, config, updated_at)
  values (p_kind, p_tenant, p_provider, p_mode, nullif(trim(p_merchant_id),''),
          nullif(trim(p_public_key),''), nullif(trim(p_iframe_id),''),
          nullif(trim(p_integration_id),''), coalesce(p_enabled, true),
          coalesce(p_config, '{}'::jsonb), now())
  on conflict (tenant_kind, tenant_id) do update
     set provider = excluded.provider, mode = excluded.mode,
         merchant_id = excluded.merchant_id, public_key = excluded.public_key,
         iframe_id = excluded.iframe_id, integration_id = excluded.integration_id,
         enabled = excluded.enabled,
         config = coalesce(p_config, pay.accounts.config), updated_at = now()
  returning id into v_id;

  insert into pay.secrets as s (account_id, api_key, secret_key, hmac_secret)
  values (v_id, nullif(trim(p_api_key),''), nullif(trim(p_secret_key),''), nullif(trim(p_hmac_secret),''))
  on conflict (account_id) do update
     set api_key = coalesce(nullif(trim(p_api_key),''), s.api_key),
         secret_key = coalesce(nullif(trim(p_secret_key),''), s.secret_key),
         hmac_secret = coalesce(nullif(trim(p_hmac_secret),''), s.hmac_secret);

  return pay.account_get(p_kind, p_tenant);
end $$;

create or replace function pay.account_disable(p_kind text, p_tenant uuid)
returns jsonb language plpgsql security definer
set search_path = pay as $$
begin
  if not pay.owns_tenant(p_kind, p_tenant) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  update pay.accounts set enabled = false, updated_at = now()
   where tenant_kind = p_kind and tenant_id = p_tenant;
  return jsonb_build_object('ok', true);
end $$;

-- --------------------------------------------- what the return page reads
create or replace function pay.session_status(p_id uuid)
returns jsonb language plpgsql stable security definer
set search_path = pay, public as $$
declare s pay.sessions; v_name text;
begin
  select * into s from pay.sessions where id = p_id;
  if s.id is null then return null; end if;
  if s.tenant_kind = 'teacher' and to_regclass('public.teachers') is not null then
    execute 'select name from public.teachers where id = $1' into v_name using s.tenant_id;
  elsif s.tenant_kind = 'restaurant' and to_regclass('menu.restaurants') is not null then
    execute 'select name_ar from menu.restaurants where id = $1' into v_name using s.tenant_id;
  elsif s.tenant_kind = 'invitation' and to_regclass('public.invitations') is not null then
    execute 'select host_names from public.invitations where id = $1' into v_name using s.tenant_id;
  end if;
  return jsonb_build_object(
    'id', s.id, 'status', s.status, 'amount', s.amount, 'currency', s.currency,
    'purpose', s.purpose, 'provider', s.provider, 'mode', s.mode,
    'return_to', s.return_to, 'paid_at', s.paid_at, 'created_at', s.created_at,
    'tenant_name', v_name);
end $$;

-- ------------------------------------------- the moment the money lands
-- Service role only. Marks the session paid and opens what was bought.
create or replace function pay.fulfil(p_id uuid, p_callback jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer
set search_path = pay, public as $$
declare s pay.sessions; v_lesson uuid; v_student uuid; v_order uuid; v_pr uuid; v_inv uuid; v_tip uuid;
begin
  select * into s from pay.sessions where id = p_id for update;
  if s.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if s.status = 'paid' then return jsonb_build_object('ok', true, 'already', true); end if;

  update pay.sessions
     set status = 'paid', paid_at = now(), callback = coalesce(p_callback, '{}'::jsonb)
   where id = s.id;

  if s.tenant_kind = 'teacher' and to_regclass('public.payment_requests') is not null then
    v_lesson  := nullif(s.ref->>'lesson_id','')::uuid;
    v_student := nullif(s.ref->>'student_id','')::uuid;
    if v_student is not null then
      -- a confirmed request is what unlocks the lesson for the student
      insert into public.payment_requests
        (teacher_id, student_id, amount_egp, method, state, status, decided_at, created_at, data)
      values (s.tenant_id, v_student, s.amount, 'link', 'confirmed', 'confirmed', now(), now(),
              jsonb_build_object('model', coalesce(s.ref->>'model','perLesson'),
                                 'method', 'card', 'lessonId', coalesce(v_lesson::text,''),
                                 'gateway', jsonb_build_object('provider', s.provider,
                                                               'mode', s.mode, 'session', s.id)))
      returning id into v_pr;
    end if;
    return jsonb_build_object('ok', true, 'request_id', v_pr);

  elsif s.tenant_kind = 'restaurant' and to_regclass('menu.orders') is not null then
    v_order := nullif(s.ref->>'order_id','')::uuid;
    if v_order is not null then
      update menu.orders
         set payment_status = 'paid', payment_ref = s.id::text, payment_method = s.provider,
             paid_at = now(), updated_at = now()
       where id = v_order and restaurant_id = s.tenant_id;
      -- the order row carries the payment reference; the events feed has its own
      -- fixed set of kinds, so nothing is written there for a card payment
    end if;
    return jsonb_build_object('ok', true, 'order_id', v_order);

  elsif s.purpose = 'plan' and to_regclass('public.plan_purchases') is not null then
    -- a platform plan bought through the same pipeline: the price came from
    -- plans + pay_addons, never from the browser
    insert into public.plan_purchases (plan_id, product, addons, amount_egp, session_id,
                                       buyer_name, buyer_phone, buyer_email, status, created_at)
    values (coalesce(s.ref->>'plan_id',''), nullif(s.ref->>'product',''),
            coalesce((select array_agg(value) from jsonb_array_elements_text(coalesce(s.ref->'addons','[]'::jsonb))), '{}'),
            s.amount, s.id, coalesce(s.customer->>'name',''), coalesce(s.customer->>'phone',''),
            coalesce(s.customer->>'email',''), 'paid', now());
    return jsonb_build_object('ok', true, 'plan', s.ref->>'plan_id');

  elsif s.tenant_kind = 'invitation' and to_regclass('public.invitation_tips') is not null then
    -- "ابعت نقطة للعريس": the guest's gift, recorded against the invitation
    v_inv := s.tenant_id;
    insert into public.invitation_tips (invitation_id, amount_egp, guest_name, guest_phone,
                                         message, session_id, provider, status, created_at)
    values (v_inv, s.amount, coalesce(s.customer->>'name',''), coalesce(s.customer->>'phone',''),
            coalesce(s.ref->>'message',''), s.id, s.provider, 'paid', now())
    returning id into v_tip;
    return jsonb_build_object('ok', true, 'tip_id', v_tip);
  end if;

  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------ permissions
revoke all on function pay.fulfil(uuid, jsonb) from public, anon, authenticated;
grant execute on function pay.fulfil(uuid, jsonb) to service_role;

revoke all on function pay.config_public(text, uuid) from public;
grant execute on function pay.config_public(text, uuid) to anon, authenticated, service_role;

revoke all on function pay.session_status(uuid) from public;
grant execute on function pay.session_status(uuid) to anon, authenticated, service_role;

revoke all on function pay.account_get(text, uuid) from public;
grant execute on function pay.account_get(text, uuid) to authenticated, service_role;

revoke all on function pay.account_save(text, uuid, text, text, text, text, text, text, text, text, text, boolean, jsonb) from public;
grant execute on function pay.account_save(text, uuid, text, text, text, text, text, text, text, text, text, boolean, jsonb) to authenticated, service_role;

revoke all on function pay.account_disable(text, uuid) from public;
grant execute on function pay.account_disable(text, uuid) to authenticated, service_role;

revoke all on function pay.owns_tenant(text, uuid) from public;
grant execute on function pay.owns_tenant(text, uuid) to authenticated, service_role;

-- ---------------------------------------------- orders: how it was paid
do $$
begin
  if to_regclass('menu.orders') is not null then
    alter table menu.orders
      add column if not exists payment_status text not null default 'unpaid',
      add column if not exists payment_ref    text,
      add column if not exists payment_method text,
      add column if not exists paid_at        timestamptz;
    execute 'create index if not exists orders_payment_idx on menu.orders(restaurant_id, payment_status)';
  end if;
end $$;

-- ------------------------------------------------ gifts on an invitation
create table if not exists public.invitation_tips (
  id            uuid primary key default gen_random_uuid(),
  invitation_id uuid not null,
  amount_egp    numeric(12,2) not null,
  guest_name    text not null default '',
  guest_phone   text not null default '',
  message       text not null default '',
  session_id    uuid,
  provider      text not null default '',
  status        text not null default 'paid',
  created_at    timestamptz not null default now()
);
create index if not exists invitation_tips_inv_idx on public.invitation_tips(invitation_id, created_at desc);
alter table public.invitation_tips enable row level security;
drop policy if exists invitation_tips_read on public.invitation_tips;
create policy invitation_tips_read on public.invitation_tips for select to anon, authenticated using (true);
grant select on public.invitation_tips to anon, authenticated;
grant all on public.invitation_tips to service_role;
