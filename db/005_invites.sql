-- 005_invites.sql — the paid-first invitation builder.
-- A buyer pays through start_transfer_order (buy.html), the owner approves the
-- transfer, and only then can that account build one invitation on that
-- payment. The builder never sets a price: the amount and the package come
-- from the payment's plan row. Publishing is the customer's own act.

alter table public.invitations add column if not exists payment_id uuid references public.payments(id) on delete set null;
create unique index if not exists invitations_payment_uniq on public.invitations(payment_id) where payment_id is not null;

-- what this signed-in account is entitled to build, if anything
create or replace function public.invite_entitlement()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_phone text;
  v_p     public.payments;
begin
  if v_email = '' then
    return jsonb_build_object('entitled', false, 'reason', 'signed_out');
  end if;
  v_phone := regexp_replace(split_part(v_email, '@', 1), '[^0-9]', '', 'g');

  select p.* into v_p
    from public.payments p
   where p.product = 'invites'
     and p.status = 'paid'
     and (p.user_id = auth.uid()
          or (length(v_phone) >= 8
              and regexp_replace(coalesce(p.customer_contact, ''), '[^0-9]', '', 'g') = v_phone))
     and not exists (select 1 from public.invitations i where i.payment_id = p.id)
   order by coalesce(p.paid_at, p.created_at) desc
   limit 1;

  if v_p.id is null then
    return jsonb_build_object('entitled', false, 'reason', 'no_paid_invite');
  end if;

  return jsonb_build_object(
    'entitled', true,
    'payment_id', v_p.id,
    'plan_id', v_p.plan_id,
    'package', replace(coalesce(v_p.plan_id, ''), 'invite_', ''),
    'plan_label', v_p.plan_label,
    'amount', coalesce(v_p.approved_amount, v_p.amount),
    'contact', v_p.customer_contact,
    'paid_at', coalesce(v_p.paid_at, v_p.created_at)
  );
end $$;
grant execute on function public.invite_entitlement() to authenticated;

-- create the one invitation this payment bought, as a draft
create or replace function public.create_my_invitation(
  p_kind       text,
  p_host_names text,
  p_bride_name text,
  p_event_at   timestamptz,
  p_venue_name text,
  p_map_url    text,
  p_hijri      text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_e     jsonb := public.invite_entitlement();
  v_slug  text;
  v_price numeric(10,2);
  v_id    uuid;
begin
  if not coalesce((v_e ->> 'entitled')::boolean, false) then
    raise exception 'not_entitled';
  end if;
  if p_host_names is null or length(btrim(p_host_names)) < 3 then
    raise exception 'names_required';
  end if;
  if p_event_at is null or p_event_at < now() - interval '1 day' then
    raise exception 'date_required';
  end if;

  select price_egp into v_price from public.plans where id = (v_e ->> 'plan_id');
  if v_price is null then
    raise exception 'plan_unpriced';
  end if;

  v_slug := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);

  insert into public.invitations
    (slug, kind, host_names, bride_name, event_at, hijri_date, venue_name, map_url,
     package, price_egp, status, owner_email, payment_id)
  values
    (v_slug,
     coalesce(nullif(btrim(p_kind), ''), 'wedding'),
     btrim(p_host_names),
     nullif(btrim(p_bride_name), ''),
     p_event_at,
     nullif(btrim(p_hijri), ''),
     nullif(btrim(p_venue_name), ''),
     nullif(btrim(p_map_url), ''),
     v_e ->> 'package',
     v_price,
     'draft',
     lower(auth.jwt() ->> 'email'),
     (v_e ->> 'payment_id')::uuid)
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'slug', v_slug, 'status', 'draft',
                            'package', v_e ->> 'package', 'price', v_price,
                            'plan_label', v_e ->> 'plan_label');
end $$;
grant execute on function public.create_my_invitation(text, text, text, timestamptz, text, text, text) to authenticated;

-- the customer opens or closes their own guest link
create or replace function public.set_my_invitation_state(p_slug text, p_live boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_i     public.invitations;
begin
  update public.invitations
     set status = case when p_live then 'active' else 'draft' end,
         live_until = case when p_live then coalesce(event_at, now()) + interval '90 days' else live_until end
   where slug = p_slug
     and lower(coalesce(owner_email, '')) = v_email
  returning * into v_i;

  if v_i.id is null then
    raise exception 'not_found';
  end if;
  return jsonb_build_object('slug', v_i.slug, 'status', v_i.status, 'live_until', v_i.live_until);
end $$;
grant execute on function public.set_my_invitation_state(text, boolean) to authenticated;
