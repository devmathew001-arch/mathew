-- =====================================================================
-- Sahlahaly — one request per system, paid the same way the buy page pays.
-- Idempotent. Nothing here is readable by a customer or a visitor.
-- =====================================================================

-- --------------------------------------------------------------- requests
create table if not exists public.requests (
  id          uuid primary key default gen_random_uuid(),
  system      text not null check (system in ('invites', 'menu', 'bookings', 'teachers')),
  plan_id     text references public.plans(id) on delete set null,
  plan_label  text,
  amount      numeric(10,2) not null check (amount >= 0),
  name        text not null,
  contact     text not null,
  email       text,
  data        jsonb not null default '{}'::jsonb,
  payment_id  uuid references public.payments(id) on delete set null,
  status      text not null default 'awaiting_payment'
                check (status in ('awaiting_payment', 'paid', 'approved', 'rejected')),
  owner_note  text,
  decided_by  text,
  decided_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists requests_created_idx on public.requests (created_at desc);
create index if not exists requests_system_idx  on public.requests (system, created_at desc);
create index if not exists requests_status_idx  on public.requests (status);
create index if not exists requests_payment_idx on public.requests (payment_id);

alter table public.requests enable row level security;

drop policy if exists requests_owner_all on public.requests;
create policy requests_owner_all on public.requests
  for all to authenticated using (public.is_owner()) with check (public.is_owner());

/* a customer never reads or writes this table directly: the only way in is
   start_request, and the only way to a decision is decide_request */
revoke all on public.requests from anon;
grant select, update, delete on public.requests to authenticated;

drop trigger if exists requests_touch on public.requests;
create trigger requests_touch before update on public.requests
  for each row execute function public.touch_updated_at();

-- ------------------------------------------------------------ start_request
/* the amount comes from the plan row, the identity from the session when there
   is one, and the payment row (with its proof slot) comes from the same
   function the buy page already uses, so there is one payment path, not two */
create or replace function public.start_request(
  p_system  text,
  p_plan_id text,
  p_name    text,
  p_contact text,
  p_email   text  default null,
  p_data    jsonb default '{}'::jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan  public.plans;
  v_pay   jsonb;
  v_id    uuid;
  v_recent integer;
begin
  if p_system is null or p_system not in ('invites', 'menu', 'bookings', 'teachers') then
    raise exception 'unknown_system';
  end if;

  select * into v_plan from public.plans where id = p_plan_id and is_active;
  if not found then
    raise exception 'unknown_plan';
  end if;
  if v_plan.product <> p_system then
    raise exception 'plan_for_another_system';
  end if;

  select count(*) into v_recent
    from public.requests
   where created_at > now() - interval '24 hours'
     and contact = btrim(p_contact);
  if v_recent >= 5 then
    raise exception 'too_many_requests';
  end if;

  v_pay := public.start_transfer_order(p_plan_id, p_name, p_contact, p_email, null, null);

  insert into public.requests
    (system, plan_id, plan_label, amount, name, contact, email, data, payment_id, status)
  values
    (p_system, v_plan.id, v_plan.name_ar, v_plan.price_egp, btrim(p_name), btrim(p_contact),
     nullif(lower(btrim(p_email)), ''), coalesce(p_data, '{}'::jsonb),
     (v_pay ->> 'payment_id')::uuid, 'awaiting_payment')
  returning id into v_id;

  return v_pay || jsonb_build_object(
    'request_id', v_id,
    'system', p_system,
    'plan_id', v_plan.id
  );
end $$;
grant execute on function public.start_request(text, text, text, text, text, jsonb) to anon, authenticated;

-- ------------------------------------------------------- attach_request_proof
/* the proof is only counted once the object exists at the issued slot; the
   request moves to paid in the same call */
create or replace function public.attach_request_proof(p_request_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment uuid;
  v_ok      boolean;
begin
  select payment_id into v_payment from public.requests where id = p_request_id;
  if v_payment is null then
    raise exception 'unknown_request';
  end if;
  v_ok := public.attach_proof(v_payment);
  if v_ok then
    update public.requests set status = 'paid' where id = p_request_id and status = 'awaiting_payment';
  end if;
  return coalesce(v_ok, false);
end $$;
grant execute on function public.attach_request_proof(uuid) to anon, authenticated;

-- ---------------------------------------------------------- decide_request
/* owner only: approving a request approves its payment too, in one step */
create or replace function public.decide_request(
  p_request_id uuid,
  p_approve    boolean,
  p_note       text default null
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment uuid;
begin
  if not public.is_owner() then
    raise exception 'not_owner';
  end if;

  select payment_id into v_payment from public.requests where id = p_request_id;
  if not found then
    raise exception 'unknown_request';
  end if;

  update public.requests
     set status = case when p_approve then 'approved' else 'rejected' end,
         owner_note = nullif(btrim(coalesce(p_note, '')), ''),
         decided_by = coalesce(auth.jwt() ->> 'email', 'owner'),
         decided_at = now()
   where id = p_request_id;

  if v_payment is not null then
    update public.payments
       set status = case when p_approve then 'paid' else 'rejected' end,
           paid_at = case when p_approve then now() else paid_at end,
           decided_by = coalesce(auth.jwt() ->> 'email', 'owner'),
           decided_at = now()
     where id = v_payment;
  end if;

  return true;
end $$;
grant execute on function public.decide_request(uuid, boolean, text) to authenticated;

-- ------------------------------------------------------------------ summary
/* what the console shows at the top of the requests tab: one row per system */
create or replace view public.v_request_totals as
  select system,
         count(*)                                                    as total,
         count(*) filter (where status = 'awaiting_payment')         as awaiting,
         count(*) filter (where status = 'paid')                     as paid,
         count(*) filter (where status = 'approved')                 as approved,
         count(*) filter (where status = 'rejected')                 as rejected,
         coalesce(sum(amount) filter (where status = 'approved'), 0) as approved_value
    from public.requests
   group by system;

grant select on public.v_request_totals to authenticated;
