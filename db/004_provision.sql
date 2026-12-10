-- =====================================================================
-- Sahlahaly — a stranger signs up and his own system opens.
-- One venue per account, on the free first week, created from the data he
-- typed. Idempotent. The customer can only ever provision himself.
-- =====================================================================

create or replace function public.provision_menu_venue(
  p_name     text,
  p_plan_id  text default null,
  p_country  text default 'EG',
  p_contact  text default null,
  p_kind     text default 'restaurant'
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid   uuid := auth.uid();
  v_slug  text;
  v_vid   uuid;
  v_cur   text;
  v_plan  public.plans;
  v_sub   public.subscriptions;
begin
  if v_uid is null then
    raise exception 'not_signed_in';
  end if;
  if p_name is null or length(btrim(p_name)) < 2 then
    raise exception 'name_required';
  end if;

  if p_plan_id is not null then
    select * into v_plan from public.plans where id = p_plan_id and is_active;
    if not found then raise exception 'unknown_plan'; end if;
    if v_plan.product <> 'menu' then raise exception 'plan_for_another_system'; end if;
  end if;

  /* the venue he owns, if he already made one */
  select venue_id into v_vid
    from public.venue_staff
   where user_id = v_uid and role = 'owner'
   order by created_at
   limit 1;

  if v_vid is null then
    v_slug := trim(both '-' from lower(regexp_replace(btrim(p_name), '[^a-zA-Z0-9]+', '-', 'g')));
    if v_slug is null or v_slug = '' then v_slug := 'venue'; end if;
    v_slug := left(v_slug, 40);
    while exists (select 1 from public.venues where slug = v_slug) loop
      v_slug := left(v_slug, 35) || '-' || substr(md5(random()::text), 1, 4);
    end loop;

    v_cur := case upper(coalesce(p_country, 'EG'))
               when 'SA' then 'SAR'
               when 'QA' then 'QAR'
               when 'BH' then 'BHD'
               else 'EGP'
             end;

    insert into public.venues
      (slug, name_ar, kind, is_demo, currency, min_order, is_open,
       photo_limit, country, timezone, powered_by_hidden, plan)
    values
      (v_slug, btrim(p_name), coalesce(nullif(btrim(p_kind), ''), 'restaurant'),
       false, v_cur, 0, true, 20, upper(coalesce(p_country, 'EG')),
       'Africa/Cairo', false, 'trial')
    returning id into v_vid;

    insert into public.venue_staff (venue_id, user_id, role, display_name)
    values (v_vid, v_uid, 'owner', btrim(p_name));
  end if;

  /* the free first week: the system opens now, the money is arranged later */
  select * into v_sub
    from public.subscriptions
   where user_id = v_uid and product = 'menu'
   order by created_at desc
   limit 1;

  if not found then
    insert into public.subscriptions
      (user_id, venue_id, product, plan_id, status, name, contact, price_egp,
       trial_started_at, trial_ends_at)
    values
      (v_uid, v_vid, 'menu', coalesce(p_plan_id, 'menu_basic'), 'trialing',
       btrim(p_name), nullif(btrim(coalesce(p_contact, '')), ''),
       coalesce(v_plan.price_egp, 0), now(), now() + interval '7 days')
    returning * into v_sub;
  end if;

  return jsonb_build_object(
    'venue_id', v_vid,
    'slug', (select slug from public.venues where id = v_vid),
    'status', v_sub.status,
    'trial_ends_at', v_sub.trial_ends_at,
    'plan_id', v_sub.plan_id
  );
end $$;

grant execute on function public.provision_menu_venue(text, text, text, text, text) to authenticated;

-- the account sees its own trial
create or replace view public.v_my_trial as
  select s.user_id, s.product, s.plan_id, s.status, s.trial_ends_at,
         (s.status = 'trialing' and s.trial_ends_at > now()) as on_trial,
         s.venue_id, v.slug as venue_slug
    from public.subscriptions s
    left join public.venues v on v.id = s.venue_id
   where s.user_id = auth.uid();

grant select on public.v_my_trial to authenticated;
