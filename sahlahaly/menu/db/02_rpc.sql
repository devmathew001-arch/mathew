-- =====================================================================
--  Sahlahaly Menu SaaS — RPC surface (all security definer, self-checked)
-- =====================================================================
set search_path = menu, public;

-- ---------------------------------------------------------------- utils
create or replace function menu.slugify(p_text text) returns text
language sql immutable as $$
  select coalesce(nullif(trim(both '-' from regexp_replace(lower(coalesce(p_text,'')), '[^a-z0-9]+', '-', 'g')), ''), 'restaurant')
$$;

create or replace function menu.unique_slug(p_base text) returns text
language plpgsql stable security definer set search_path = menu, public, extensions as $$
declare s text := menu.slugify(p_base); i int := 1;
begin
  while exists (select 1 from menu.restaurants where slug = s) loop
    i := i + 1; s := menu.slugify(p_base) || '-' || i;
  end loop;
  return s;
end $$;

create or replace function menu.next_order_number(p_restaurant uuid) returns int
language sql stable security definer set search_path = menu, public, extensions as $$
  select coalesce(max(number), 100) + 1 from menu.orders where restaurant_id = p_restaurant
$$;

create or replace function menu.actor_name(p_restaurant uuid) returns text
language sql stable security definer set search_path = menu, public, extensions as $$
  select coalesce(nullif(m.display_name,''), split_part(u.email,'@',1))
  from menu.members m join auth.users u on u.id = m.user_id
  where m.restaurant_id = p_restaurant and m.user_id = auth.uid()
$$;

create or replace function menu.log(p_restaurant uuid, p_action text, p_entity text, p_entity_id text, p_details jsonb default '{}')
returns void language plpgsql security definer set search_path = menu, public, extensions as $$
begin
  insert into menu.audit_logs(restaurant_id, actor_id, actor_name, action, entity, entity_id, details)
  values (p_restaurant, auth.uid(), menu.actor_name(p_restaurant), p_action, p_entity, p_entity_id, coalesce(p_details,'{}'::jsonb));
end $$;

create or replace function menu.notify(p_restaurant uuid, p_kind text, p_title text, p_body text default null,
                                        p_audience text default 'staff', p_meta jsonb default '{}')
returns void language sql security definer set search_path = menu, public, extensions as $$
  insert into menu.notifications(restaurant_id, audience, kind, title, body, meta)
  values (p_restaurant, p_audience, p_kind, p_title, p_body, coalesce(p_meta,'{}'::jsonb))
$$;

-- ============================================================ 1. signup
create or replace function menu.signup(
  p_email text, p_password text, p_name text, p_restaurant_name text, p_slug text default null
) returns jsonb
language plpgsql security definer set search_path = menu, public, extensions, auth as $$
declare
  v_uid uuid := gen_random_uuid();
  v_email text := lower(trim(p_email));
  v_slug text;
  v_rid uuid;
  v_lvl uuid;
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_email');
  end if;
  if length(coalesce(p_password,'')) < 6 then
    return jsonb_build_object('ok', false, 'error', 'weak_password');
  end if;
  if coalesce(trim(p_restaurant_name),'') = '' then
    return jsonb_build_object('ok', false, 'error', 'missing_name');
  end if;
  if exists (select 1 from auth.users where lower(email) = v_email) then
    return jsonb_build_object('ok', false, 'error', 'email_taken');
  end if;

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    '00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', v_email,
    crypt(p_password, gen_salt('bf')), now(),
    jsonb_build_object('provider','email','providers',jsonb_build_array('email')),
    jsonb_build_object('full_name', p_name), now(), now(), '', '', '', ''
  );

  insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_uid, v_uid::text, 'email',
          jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true),
          now(), now(), now());

  v_slug := case when coalesce(trim(p_slug),'') = '' then menu.unique_slug(menu.slug_from_name(p_restaurant_name))
                 else menu.unique_slug(menu.slug_from_name(p_slug)) end;

  insert into menu.restaurants (slug, name_ar, name_en, email, settings)
  values (v_slug, trim(p_restaurant_name), null, v_email,
          jsonb_build_object(
            'hours', jsonb_build_object(
               'sat', jsonb_build_object('open','12:00','close','23:59','closed',false),
               'sun', jsonb_build_object('open','12:00','close','23:59','closed',false),
               'mon', jsonb_build_object('open','12:00','close','23:59','closed',false),
               'tue', jsonb_build_object('open','12:00','close','23:59','closed',false),
               'wed', jsonb_build_object('open','12:00','close','23:59','closed',false),
               'thu', jsonb_build_object('open','12:00','close','23:59','closed',false),
               'fri', jsonb_build_object('open','13:00','close','23:59','closed',false)),
            'order_modes', jsonb_build_object('dine_in', true, 'takeaway', true, 'delivery', false),
            'delivery', jsonb_build_object('fee', 0, 'min_order', 0, 'minutes', 40),
            'tax_rate', 0, 'service_charge', 0))
  returning id into v_rid;

  insert into menu.members (restaurant_id, user_id, role, display_name, email)
  values (v_rid, v_uid, 'owner', coalesce(nullif(trim(p_name),''), split_part(v_email,'@',1)), v_email);

  insert into menu.loyalty_settings (restaurant_id) values (v_rid)
  on conflict (restaurant_id) do nothing;

  insert into menu.levels (restaurant_id, name_ar, name_en, color, min_points, benefits_ar, benefits_en, sort_order) values
    (v_rid, 'برونزي', 'Bronze', '#cd7f32', 0,    'خصم ترحيبي على أول طلب', 'Welcome discount on the first order', 1),
    (v_rid, 'فضي',   'Silver', '#c0c0c0', 250,  'نقاط مضاعفة يوم الأربع', 'Double points on Wednesdays', 2),
    (v_rid, 'ذهبي',  'Gold',   '#ffd700', 750,  'طبق مجاني كل شهر', 'One free dish every month', 3),
    (v_rid, 'بلاتيني','Platinum','#7c5cff', 1500,'دعوة لتجربة الأطباق الجديدة', 'Invitations to new dish tastings', 4);

  perform menu.log(v_rid, 'restaurant.create', 'restaurant', v_rid::text, jsonb_build_object('slug', v_slug));
  perform menu.notify(v_rid, 'welcome', 'أهلاً بيك في سهلهالي', 'ابدأ بإضافة الأقسام والأطباق', 'owner');

  return jsonb_build_object('ok', true, 'user_id', v_uid, 'restaurant_id', v_rid, 'slug', v_slug);
end $$;

-- ================================================== 2. public site payload
create or replace function menu.public_site(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = menu, public, extensions as $$
declare r menu.restaurants; out jsonb;
begin
  select * into r from menu.restaurants where slug = p_slug and is_active limit 1;
  if r.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;

  select jsonb_build_object(
    'ok', true,
    'restaurant', to_jsonb(r),
    'loyalty', (select to_jsonb(l) from menu.loyalty_settings l where l.restaurant_id = r.id),
    'levels', coalesce((select jsonb_agg(to_jsonb(l) order by l.min_points) from menu.levels l where l.restaurant_id = r.id), '[]'::jsonb),
    'categories', coalesce((select jsonb_agg(to_jsonb(c) order by c.sort_order, c.created_at) from menu.categories c
                             where c.restaurant_id = r.id and c.is_active), '[]'::jsonb),
    'products', coalesce((select jsonb_agg(to_jsonb(p) order by p.sort_order, p.created_at) from menu.products p
                           where p.restaurant_id = r.id), '[]'::jsonb),
    'option_groups', coalesce((select jsonb_agg(to_jsonb(g) order by g.sort_order) from menu.option_groups g
                                where g.restaurant_id = r.id), '[]'::jsonb),
    'option_items', coalesce((select jsonb_agg(to_jsonb(i) order by i.sort_order) from menu.option_items i
                               where i.restaurant_id = r.id), '[]'::jsonb),
    'offers', coalesce((select jsonb_agg(to_jsonb(o) order by o.created_at desc) from menu.offers o
                         where o.restaurant_id = r.id and o.is_active
                           and (o.starts_at is null or o.starts_at <= now())
                           and (o.ends_at is null or o.ends_at >= now())), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(to_jsonb(v) order by v.created_at desc) from menu.reviews v
                          where v.restaurant_id = r.id and v.status = 'approved'), '[]'::jsonb),
    'rewards', coalesce((select jsonb_agg(to_jsonb(w) order by w.points_cost) from menu.rewards w
                          where w.restaurant_id = r.id and w.is_active), '[]'::jsonb),
    'tables', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'label', t.label, 'seats', t.seats, 'qr_token', t.qr_token))
                         from menu.dining_tables t where t.restaurant_id = r.id), '[]'::jsonb)
  ) into out;
  return out;
end $$;

-- ============================================================== 3. events
create or replace function menu.track(p_slug text, p_kind text, p_entity text default null,
                                       p_session text default null, p_meta jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = menu, public, extensions as $$
declare v_rid uuid;
begin
  select id into v_rid from menu.restaurants where slug = p_slug and is_active;
  if v_rid is null then return jsonb_build_object('ok', false); end if;
  if p_kind not in ('site_view','menu_view','qr_scan','product_view','loyalty_join','reward_redeem') then
    return jsonb_build_object('ok', false, 'error', 'bad_kind');
  end if;
  insert into menu.events(restaurant_id, kind, entity_id, session_id, meta)
  values (v_rid, p_kind, p_entity, p_session, coalesce(p_meta, '{}'::jsonb));
  return jsonb_build_object('ok', true);
end $$;

-- =========================================================== 4. loyalty
create or replace function menu.join_loyalty(p_slug text, p_name text, p_phone text, p_birthday date default null)
returns jsonb language plpgsql security definer set search_path = menu, public, extensions as $$
declare r menu.restaurants; s menu.loyalty_settings; c menu.customers; card menu.loyalty_cards;
        v_phone text := regexp_replace(coalesce(p_phone,''), '\s|-', '', 'g');
begin
  select * into r from menu.restaurants where slug = p_slug and is_active;
  if r.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if length(v_phone) < 7 then return jsonb_build_object('ok', false, 'error', 'bad_phone'); end if;
  if coalesce(trim(p_name),'') = '' then return jsonb_build_object('ok', false, 'error', 'bad_name'); end if;

  select * into s from menu.loyalty_settings where restaurant_id = r.id;
  if s.restaurant_id is null or not s.is_active then
    return jsonb_build_object('ok', false, 'error', 'loyalty_off');
  end if;

  select * into c from menu.customers where restaurant_id = r.id and phone = v_phone;
  if c.id is null then
    insert into menu.customers (restaurant_id, name, phone, birthday, level_id)
    values (r.id, trim(p_name), v_phone, p_birthday, menu.level_for(r.id, 0))
    returning * into c;
    if s.welcome_points > 0 then
      insert into menu.point_transactions(restaurant_id, customer_id, delta, kind, reason, balance_after)
      values (r.id, c.id, s.welcome_points, 'welcome', 'نقاط ترحيبية', s.welcome_points);
      update menu.customers set points = s.welcome_points where id = c.id returning * into c;
    end if;
    perform menu.notify(r.id, 'loyalty_join', 'عميل جديد في برنامج الولاء', c.name || ' — ' || c.phone, 'owner',
                        jsonb_build_object('customer_id', c.id));
  else
    update menu.customers set name = coalesce(nullif(trim(p_name),''), name),
           birthday = coalesce(p_birthday, birthday) where id = c.id returning * into c;
  end if;

  select * into card from menu.loyalty_cards where customer_id = c.id;
  if card.id is null then
    insert into menu.loyalty_cards (restaurant_id, customer_id, card_no)
    values (r.id, c.id, 'C' || lpad((floor(random()*10000000))::text, 7, '0'))
    returning * into card;
  end if;

  return jsonb_build_object('ok', true, 'token', card.token, 'name', c.name, 'points', c.points, 'stamps', c.stamps);
end $$;

create or replace function menu.card_by_token(p_token text) returns jsonb
language plpgsql stable security definer set search_path = menu, public, extensions as $$
declare card menu.loyalty_cards; c menu.customers; r menu.restaurants; s menu.loyalty_settings;
begin
  select * into card from menu.loyalty_cards where token = p_token;
  if card.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  select * into c from menu.customers where id = card.customer_id;
  select * into r from menu.restaurants where id = card.restaurant_id;
  select * into s from menu.loyalty_settings where restaurant_id = card.restaurant_id;
  return jsonb_build_object(
    'ok', true,
    'card', jsonb_build_object('token', card.token, 'card_no', card.card_no, 'status', card.status, 'issued_at', card.issued_at),
    'customer', jsonb_build_object('id', c.id, 'name', c.name, 'phone', c.phone, 'points', c.points, 'stamps', c.stamps,
                                   'visits', c.visits, 'total_spent', c.total_spent, 'level_id', c.level_id,
                                   'membership_no', c.membership_no, 'birthday', c.birthday, 'last_visit_at', c.last_visit_at),
    'restaurant', jsonb_build_object('id', r.id, 'slug', r.slug, 'name_ar', r.name_ar, 'name_en', r.name_en,
                                     'logo_url', r.logo_url, 'primary_color', r.primary_color, 'accent_color', r.accent_color,
                                     'phone', r.phone, 'currency', r.currency, 'theme', r.theme),
    'loyalty', to_jsonb(s),
    'level', (select to_jsonb(l) from menu.levels l where l.id = c.level_id),
    'levels', coalesce((select jsonb_agg(to_jsonb(l) order by l.min_points) from menu.levels l where l.restaurant_id = r.id), '[]'::jsonb),
    'rewards', coalesce((select jsonb_agg(to_jsonb(w) order by w.points_cost) from menu.rewards w
                          where w.restaurant_id = r.id and w.is_active), '[]'::jsonb),
    'points_history', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at desc)
                          from (select * from menu.point_transactions where customer_id = c.id order by created_at desc limit 20) t), '[]'::jsonb),
    'stamps_history', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at desc)
                          from (select * from menu.stamp_transactions where customer_id = c.id order by created_at desc limit 20) t), '[]'::jsonb),
    'redemptions', coalesce((select jsonb_agg(to_jsonb(x) order by x.issued_at desc)
                          from (select rd.*, rw.name_ar as reward_name from menu.redemptions rd
                                left join menu.rewards rw on rw.id = rd.reward_id
                                where rd.customer_id = c.id order by rd.issued_at desc limit 20) x), '[]'::jsonb)
  );
end $$;

-- staff: find a customer by card token, phone or membership no (inside own tenant)
create or replace function menu.staff_customer(p_restaurant uuid, p_query text) returns jsonb
language plpgsql stable security definer set search_path = menu, public, extensions as $$
declare c menu.customers; card menu.loyalty_cards; q text := trim(coalesce(p_query,''));
begin
  if not (menu.is_member(p_restaurant) or menu.is_super_admin()) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if q = '' then return jsonb_build_object('ok', false, 'error', 'empty'); end if;

  select cu.* into c from menu.customers cu
   where cu.restaurant_id = p_restaurant
     and (cu.phone = regexp_replace(q, '\s|-', '', 'g') or cu.membership_no = q
          or cu.id::text = q
          or exists (select 1 from menu.loyalty_cards lc where lc.customer_id = cu.id and lc.token = q))
   limit 1;
  if c.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;

  select * into card from menu.loyalty_cards where customer_id = c.id;
  return jsonb_build_object(
    'ok', true, 'customer', to_jsonb(c), 'card', to_jsonb(card),
    'level', (select to_jsonb(l) from menu.levels l where l.id = c.level_id),
    'points_history', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at desc)
       from (select * from menu.point_transactions where customer_id = c.id order by created_at desc limit 10) t), '[]'::jsonb),
    'orders', coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'number',o.number,'total',o.total,'created_at',o.created_at,'status',o.status) order by o.created_at desc)
       from (select * from menu.orders where customer_id = c.id order by created_at desc limit 10) o), '[]'::jsonb)
  );
end $$;

-- staff: record a purchase for a customer card (earn points + stamp)
create or replace function menu.record_purchase(p_token text, p_amount numeric, p_idempotency text default null,
                                                p_reason text default null)
returns jsonb language plpgsql security definer set search_path = menu, public, extensions as $$
declare card menu.loyalty_cards; c menu.customers; s menu.loyalty_settings; camp menu.stamp_campaigns;
        v_points int := 0; v_stamp int := 0; v_goal int; v_red menu.redemptions; v_lvl uuid;
        v_old_stamps int := 0; v_completed boolean := false;
begin
  select * into card from menu.loyalty_cards where token = p_token;
  if card.id is null then return jsonb_build_object('ok', false, 'error', 'card_not_found'); end if;
  if not (menu.is_member(card.restaurant_id) or menu.is_super_admin()) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if p_idempotency is not null and exists (
       select 1 from menu.point_transactions where restaurant_id = card.restaurant_id and idempotency_key = p_idempotency) then
    return jsonb_build_object('ok', false, 'error', 'duplicate');
  end if;
  if p_amount is null or p_amount <= 0 then return jsonb_build_object('ok', false, 'error', 'bad_amount'); end if;

  select * into s from menu.loyalty_settings where restaurant_id = card.restaurant_id;
  select * into c from menu.customers where id = card.customer_id for update;

  if s.mode in ('points','both') then
    v_points := floor(p_amount * s.points_per_currency)::int;
    if v_points > 0 then
      insert into menu.point_transactions(restaurant_id, customer_id, delta, kind, reason, staff_id, balance_after, idempotency_key)
      values (card.restaurant_id, c.id, v_points, 'earn', coalesce(p_reason,'شراء'), auth.uid(), c.points + v_points, p_idempotency);
    end if;
  end if;

  if s.mode in ('stamps','both') then
    select * into camp from menu.stamp_campaigns
     where restaurant_id = card.restaurant_id and is_active
       and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at >= now())
     order by created_at desc limit 1;
    v_goal := coalesce(camp.stamps_required, s.stamp_goal);
    if v_goal > 0 then
      v_stamp := 1;
      insert into menu.stamp_transactions(restaurant_id, customer_id, campaign_id, delta, kind, staff_id, idempotency_key)
      values (card.restaurant_id, c.id, camp.id, 1, 'earn', auth.uid(), p_idempotency);
    end if;
  end if;

  v_old_stamps := c.stamps;
  v_completed := (v_stamp > 0 and (v_old_stamps + 1) >= coalesce(v_goal, 0) and coalesce(v_goal,0) > 0);

  update menu.customers
     set points = points + v_points,
         stamps = case when v_completed then 0 else stamps + v_stamp end,
         total_spent = total_spent + p_amount,
         visits = visits + 1,
         last_visit_at = now()
   where id = c.id returning * into c;

  v_lvl := menu.level_for(card.restaurant_id, c.points);
  if v_lvl is not null and v_lvl is distinct from c.level_id then
    update menu.customers set level_id = v_lvl where id = c.id returning * into c;
  end if;

  if v_completed then
    insert into menu.stamp_transactions(restaurant_id, customer_id, campaign_id, delta, kind, staff_id)
    values (card.restaurant_id, c.id, camp.id, -v_goal, 'redeem', auth.uid());
    insert into menu.redemptions(restaurant_id, reward_id, customer_id, staff_id, points_spent, code, status)
    values (card.restaurant_id, null, c.id, auth.uid(), 0,
            upper(substr(md5(random()::text),1,8)), 'issued')
    returning * into v_red;
    perform menu.notify(card.restaurant_id, 'stamp_complete', 'كارت الأختام اكتمل', c.name || ' — مكافأة جاهزة', 'staff',
                        jsonb_build_object('customer_id', c.id, 'redemption', v_red.code));
  end if;

  perform menu.log(card.restaurant_id, 'loyalty.purchase', 'customer', c.id::text,
                   jsonb_build_object('amount', p_amount, 'points', v_points, 'stamps', v_stamp));

  return jsonb_build_object('ok', true, 'points', c.points, 'stamps', c.stamps, 'points_earned', v_points,
                            'stamps_earned', v_stamp, 'level_id', c.level_id, 'visits', c.visits,
                            'reward_code', v_red.code);
end $$;

-- staff: redeem a reward with points
create or replace function menu.redeem_reward(p_token text, p_reward uuid, p_idempotency text default null)
returns jsonb language plpgsql security definer set search_path = menu, public, extensions as $$
declare card menu.loyalty_cards; c menu.customers; w menu.rewards; v_red menu.redemptions; v_cnt int;
begin
  select * into card from menu.loyalty_cards where token = p_token;
  if card.id is null then return jsonb_build_object('ok', false, 'error', 'card_not_found'); end if;
  if not (menu.is_member(card.restaurant_id) or menu.is_super_admin()) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  select * into w from menu.rewards where id = p_reward and restaurant_id = card.restaurant_id and is_active;
  if w.id is null then return jsonb_build_object('ok', false, 'error', 'reward_not_found'); end if;
  if p_idempotency is not null and exists (select 1 from menu.redemptions where restaurant_id = card.restaurant_id
                                             and idempotency_key = p_idempotency) then
    return jsonb_build_object('ok', false, 'error', 'duplicate');
  end if;

  select * into c from menu.customers where id = card.customer_id for update;
  if c.points < w.points_cost then return jsonb_build_object('ok', false, 'error', 'not_enough_points'); end if;
  if w.per_customer_limit is not null then
    select count(*) into v_cnt from menu.redemptions
     where customer_id = c.id and reward_id = w.id and status in ('issued','redeemed');
    if v_cnt >= w.per_customer_limit then return jsonb_build_object('ok', false, 'error', 'limit_reached'); end if;
  end if;
  if w.stock is not null and w.stock <= 0 then return jsonb_build_object('ok', false, 'error', 'out_of_stock'); end if;

  update menu.customers set points = points - w.points_cost where id = c.id returning * into c;
  insert into menu.point_transactions(restaurant_id, customer_id, delta, kind, reason, staff_id, balance_after, idempotency_key)
  values (card.restaurant_id, c.id, -w.points_cost, 'redeem', w.name_ar, auth.uid(), c.points, p_idempotency);

  insert into menu.redemptions(restaurant_id, reward_id, customer_id, staff_id, points_spent, code, status, idempotency_key)
  values (card.restaurant_id, w.id, c.id, auth.uid(), w.points_cost, upper(substr(md5(random()::text),1,8)), 'issued', p_idempotency)
  returning * into v_red;

  if w.stock is not null then update menu.rewards set stock = greatest(stock - 1, 0) where id = w.id; end if;
  perform menu.log(card.restaurant_id, 'loyalty.redeem', 'reward', w.id::text,
                   jsonb_build_object('customer', c.id, 'points', w.points_cost, 'code', v_red.code));
  return jsonb_build_object('ok', true, 'code', v_red.code, 'points', c.points, 'reward', w.name_ar);
end $$;

create or replace function menu.verify_redemption(p_code text) returns jsonb
language plpgsql security definer set search_path = menu, public, extensions as $$
declare rd menu.redemptions; c menu.customers;
begin
  select * into rd from menu.redemptions where code = upper(trim(p_code));
  if rd.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if not (menu.is_member(rd.restaurant_id) or menu.is_super_admin()) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if rd.status = 'redeemed' then
    return jsonb_build_object('ok', false, 'error', 'already_redeemed', 'redeemed_at', rd.redeemed_at);
  end if;
  update menu.redemptions set status = 'redeemed', redeemed_at = now() where id = rd.id returning * into rd;
  select * into c from menu.customers where id = rd.customer_id;
  perform menu.log(rd.restaurant_id, 'loyalty.verify', 'redemption', rd.code, jsonb_build_object('customer', rd.customer_id));
  return jsonb_build_object('ok', true, 'code', rd.code, 'customer', c.name, 'points_spent', rd.points_spent);
end $$;

create or replace function menu.adjust_points(p_customer uuid, p_delta int, p_reason text)
returns jsonb language plpgsql security definer set search_path = menu, public, extensions as $$
declare c menu.customers;
begin
  select * into c from menu.customers where id = p_customer;
  if c.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if not (menu.has_role(c.restaurant_id, array['owner','manager','cashier']) or menu.is_super_admin()) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if c.points + p_delta < 0 then return jsonb_build_object('ok', false, 'error', 'negative_balance'); end if;
  update menu.customers set points = points + p_delta where id = c.id returning * into c;
  insert into menu.point_transactions(restaurant_id, customer_id, delta, kind, reason, staff_id, balance_after)
  values (c.restaurant_id, c.id, p_delta, 'adjust', p_reason, auth.uid(), c.points);
  perform menu.log(c.restaurant_id, 'loyalty.adjust', 'customer', c.id::text,
                   jsonb_build_object('delta', p_delta, 'reason', p_reason));
  return jsonb_build_object('ok', true, 'points', c.points);
end $$;

-- ============================================================== 5. orders
create or replace function menu.place_order(p_slug text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = menu, public, extensions as $$
declare r menu.restaurants; s jsonb; o menu.orders; it jsonb; p menu.products; v_qty int;
        v_sub numeric := 0; v_disc numeric := 0; v_tax numeric := 0; v_fee numeric := 0; v_total numeric := 0;
        v_unit numeric; v_line numeric; v_opts jsonb; v_offer menu.offers; c menu.customers; card menu.loyalty_cards;
        v_pts int := 0; v_stamps int := 0; ls menu.loyalty_settings; camp menu.stamp_campaigns; v_goal int;
        v_otype menu.order_type; v_tbl menu.dining_tables; v_num int;
begin
  select * into r from menu.restaurants where slug = p_slug and is_active;
  if r.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  s := coalesce(r.settings, '{}'::jsonb);

  if jsonb_typeof(p_payload->'items') <> 'array' or jsonb_array_length(p_payload->'items') = 0 then
    return jsonb_build_object('ok', false, 'error', 'empty_cart');
  end if;
  v_otype := coalesce((p_payload->>'type')::menu.order_type, 'dine_in');

  if coalesce(p_payload->>'table_token','') <> '' then
    select * into v_tbl from menu.dining_tables where restaurant_id = r.id and qr_token = p_payload->>'table_token';
  end if;

  -- validate items + price them server side
  for it in select * from jsonb_array_elements(p_payload->'items') loop
    v_qty := greatest(coalesce((it->>'qty')::int, 1), 1);
    select * into p from menu.products where id = (it->>'product_id')::uuid and restaurant_id = r.id;
    if p.id is null then return jsonb_build_object('ok', false, 'error', 'product_not_found'); end if;
    if not p.is_available then return jsonb_build_object('ok', false, 'error', 'unavailable', 'name', p.name_ar); end if;
    v_unit := coalesce(p.compare_price, p.price);
    v_opts := coalesce(it->'options', '[]'::jsonb);
    if jsonb_typeof(v_opts) = 'array' then
      v_unit := v_unit + coalesce((
        select sum(oi.price_delta) from menu.option_items oi
         where oi.id in (select (e.value)::uuid from jsonb_array_elements_text(v_opts) e) and oi.restaurant_id = r.id), 0);
    end if;
    v_line := v_unit * v_qty;
    v_sub := v_sub + v_line;
  end loop;

  if coalesce(p_payload->>'offer_code','') <> '' then
    select * into v_offer from menu.offers
     where restaurant_id = r.id and upper(code) = upper(p_payload->>'offer_code') and is_active
       and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at >= now())
       and (usage_limit is null or used_count < usage_limit) limit 1;
    if v_offer.id is not null and v_sub >= v_offer.min_order then
      v_disc := case v_offer.kind when 'percent' then round(v_sub * v_offer.value / 100.0, 2)
                                 when 'fixed' then least(v_offer.value, v_sub) else 0 end;
      update menu.offers set used_count = used_count + 1 where id = v_offer.id;
    end if;
  end if;

  if v_otype = 'delivery' then
    v_fee := coalesce((s->'delivery'->>'fee')::numeric, 0);
  end if;
  v_tax := round(greatest(v_sub - v_disc, 0) * coalesce((s->>'tax_rate')::numeric, 0) / 100.0, 2);
  v_total := greatest(v_sub - v_disc, 0) + v_fee + v_tax;
  v_num := menu.next_order_number(r.id);

  insert into menu.orders (restaurant_id, number, type, status, table_id, table_label, customer_name, customer_phone,
                           address, subtotal, discount, delivery_fee, tax, total, notes, source, created_by)
  values (r.id, v_num, v_otype, 'new', v_tbl.id, v_tbl.label,
          nullif(p_payload->'customer'->>'name',''), nullif(p_payload->'customer'->>'phone',''),
          nullif(p_payload->>'address',''), v_sub, v_disc, v_fee, v_tax, v_total,
          nullif(p_payload->>'notes',''), coalesce(nullif(p_payload->>'source',''),'qr'), auth.uid())
  returning * into o;

  for it in select * from jsonb_array_elements(p_payload->'items') loop
    v_qty := greatest(coalesce((it->>'qty')::int, 1), 1);
    select * into p from menu.products where id = (it->>'product_id')::uuid and restaurant_id = r.id;
    v_unit := coalesce(p.compare_price, p.price);
    v_opts := coalesce(it->'options', '[]'::jsonb);
    if jsonb_typeof(v_opts) = 'array' then
      v_unit := v_unit + coalesce((
        select sum(oi.price_delta) from menu.option_items oi
         where oi.id in (select (e.value)::uuid from jsonb_array_elements_text(v_opts) e) and oi.restaurant_id = r.id), 0);
    end if;
    insert into menu.order_items (restaurant_id, order_id, product_id, name_ar, name_en, qty, unit_price, options, line_total, notes)
    values (r.id, o.id, p.id, p.name_ar, p.name_en, v_qty, v_unit,
            coalesce((select jsonb_agg(jsonb_build_object('name', oi.name_ar, 'price', oi.price_delta))
                      from menu.option_items oi where oi.id in (select (e.value)::uuid from jsonb_array_elements_text(v_opts) e)), '[]'::jsonb),
            v_unit * v_qty, nullif(it->>'notes',''));
  end loop;

  -- loyalty earn on the order amount when the customer is known
  select * into ls from menu.loyalty_settings where restaurant_id = r.id;
  if ls.restaurant_id is not null and ls.is_active then
    if coalesce(p_payload->>'card_token','') <> '' then
      select * into card from menu.loyalty_cards where token = p_payload->>'card_token' and restaurant_id = r.id;
      if card.id is not null then select * into c from menu.customers where id = card.customer_id; end if;
    elsif coalesce(p_payload->'customer'->>'phone','') <> '' then
      select * into c from menu.customers
       where restaurant_id = r.id and phone = regexp_replace(p_payload->'customer'->>'phone','\s|-','','g');
    end if;

    if c.id is not null then
      if ls.mode in ('points','both') then
        v_pts := floor(v_total * ls.points_per_currency)::int;
        if v_pts > 0 then
          insert into menu.point_transactions(restaurant_id, customer_id, delta, kind, reason, order_id, balance_after, idempotency_key)
          values (r.id, c.id, v_pts, 'earn', 'طلب #' || v_num, o.id, c.points + v_pts, 'order:' || o.id);
        end if;
      end if;
      if ls.mode in ('stamps','both') then
        select * into camp from menu.stamp_campaigns where restaurant_id = r.id and is_active
          and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at >= now())
          order by created_at desc limit 1;
        v_goal := coalesce(camp.stamps_required, ls.stamp_goal);
        if v_goal > 0 then
          v_stamps := 1;
          insert into menu.stamp_transactions(restaurant_id, customer_id, campaign_id, delta, kind, order_id, idempotency_key)
          values (r.id, c.id, camp.id, 1, 'earn', o.id, 'order:' || o.id);
        end if;
      end if;
      update menu.customers set points = points + v_pts,
             stamps = case when v_stamps > 0 and (stamps + 1) >= v_goal then 0 else stamps + v_stamps end,
             total_spent = total_spent + v_total, visits = visits + 1, last_visit_at = now(),
             level_id = coalesce(menu.level_for(r.id, points + v_pts), level_id)
       where id = c.id;
      update menu.orders set customer_id = c.id, points_earned = v_pts, stamps_earned = v_stamps where id = o.id;
    end if;
  end if;

  insert into menu.events(restaurant_id, kind, entity_id, meta)
  values (r.id, 'order', o.id::text, jsonb_build_object('total', v_total, 'type', v_otype));
  perform menu.notify(r.id, 'order', 'طلب جديد #' || v_num, coalesce(o.customer_name, 'عميل') || ' — ' || v_total || ' ' || r.currency, 'staff',
                      jsonb_build_object('order_id', o.id));

  return jsonb_build_object('ok', true, 'order_id', o.id, 'number', v_num, 'total', v_total,
                            'points_earned', v_pts, 'stamps_earned', v_stamps);
end $$;

create or replace function menu.submit_review(p_slug text, p_name text, p_rating int, p_comment text default null)
returns jsonb language plpgsql security definer set search_path = menu, public, extensions as $$
declare v_rid uuid;
begin
  select id into v_rid from menu.restaurants where slug = p_slug and is_active;
  if v_rid is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if p_rating not between 1 and 5 then return jsonb_build_object('ok', false, 'error', 'bad_rating'); end if;
  if coalesce(trim(p_name),'') = '' then return jsonb_build_object('ok', false, 'error', 'bad_name'); end if;
  insert into menu.reviews(restaurant_id, customer_name, rating, comment, status)
  values (v_rid, trim(p_name), p_rating, nullif(trim(coalesce(p_comment,'')),''), 'pending');
  perform menu.notify(v_rid, 'review', 'تقييم جديد بانتظار المراجعة', trim(p_name) || ' — ' || p_rating || '/5', 'owner');
  return jsonb_build_object('ok', true);
end $$;

-- ========================================================== 6. analytics
create or replace function menu.analytics(p_restaurant uuid, p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = menu, public, extensions as $$
declare v_from timestamptz := now() - make_interval(days => greatest(p_days,1));
begin
  if not (menu.is_member(p_restaurant) or menu.is_super_admin()) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  return jsonb_build_object(
    'ok', true,
    'totals', (select jsonb_build_object(
        'revenue', coalesce(sum(total) filter (where status <> 'cancelled'), 0),
        'orders', count(*) filter (where status <> 'cancelled'),
        'cancelled', count(*) filter (where status = 'cancelled'),
        'aov', coalesce(round(avg(total) filter (where status <> 'cancelled'), 2), 0)
      ) from menu.orders where restaurant_id = p_restaurant and created_at >= v_from),
    'period', (select jsonb_build_object(
        'today', coalesce(sum(total) filter (where created_at::date = current_date and status <> 'cancelled'), 0),
        'week', coalesce(sum(total) filter (where created_at >= date_trunc('week', now()) and status <> 'cancelled'), 0),
        'month', coalesce(sum(total) filter (where created_at >= date_trunc('month', now()) and status <> 'cancelled'), 0),
        'today_orders', count(*) filter (where created_at::date = current_date and status <> 'cancelled'),
        'open_orders', count(*) filter (where status in ('new','preparing','ready'))
      ) from menu.orders where restaurant_id = p_restaurant),
    'customers', (select jsonb_build_object(
        'total', count(*),
        'new', count(*) filter (where created_at >= v_from),
        'active', count(*) filter (where last_visit_at >= v_from),
        'returning', count(*) filter (where visits > 1)
      ) from menu.customers where restaurant_id = p_restaurant),
    'traffic', (select jsonb_build_object(
        'menu_views', count(*) filter (where kind = 'menu_view'),
        'site_views', count(*) filter (where kind = 'site_view'),
        'qr_scans', count(*) filter (where kind = 'qr_scan'),
        'product_views', count(*) filter (where kind = 'product_view')
      ) from menu.events where restaurant_id = p_restaurant and created_at >= v_from),
    'daily', coalesce((select jsonb_agg(jsonb_build_object('day', d, 'revenue', rev, 'orders', cnt) order by d) from (
        select gs::date as d,
               coalesce(sum(o.total) filter (where o.status <> 'cancelled'), 0) as rev,
               count(o.id) filter (where o.status <> 'cancelled') as cnt
        from generate_series(current_date - (greatest(p_days,1) - 1), current_date, interval '1 day') gs
        left join menu.orders o on o.restaurant_id = p_restaurant and o.created_at::date = gs::date
        group by 1) x), '[]'::jsonb),
    'top_products', coalesce((select jsonb_agg(jsonb_build_object('name', name_ar, 'qty', qty, 'revenue', rev) order by rev desc) from (
        select oi.name_ar, sum(oi.qty)::int as qty, sum(oi.line_total) as rev
        from menu.order_items oi join menu.orders o on o.id = oi.order_id
        where oi.restaurant_id = p_restaurant and o.created_at >= v_from and o.status <> 'cancelled'
        group by 1 order by 3 desc limit 8) y), '[]'::jsonb),
    'top_categories', coalesce((select jsonb_agg(jsonb_build_object('name', name_ar, 'revenue', rev) order by rev desc) from (
        select coalesce(c.name_ar, 'غير مصنف') as name_ar, sum(oi.line_total) as rev
        from menu.order_items oi join menu.orders o on o.id = oi.order_id
        left join menu.products p on p.id = oi.product_id
        left join menu.categories c on c.id = p.category_id
        where oi.restaurant_id = p_restaurant and o.created_at >= v_from and o.status <> 'cancelled'
        group by 1 order by 2 desc limit 6) z), '[]'::jsonb),
    'by_type', (select jsonb_build_object(
        'dine_in', count(*) filter (where type = 'dine_in'),
        'takeaway', count(*) filter (where type = 'takeaway'),
        'delivery', count(*) filter (where type = 'delivery')
      ) from menu.orders where restaurant_id = p_restaurant and created_at >= v_from and status <> 'cancelled'),
    'loyalty', (select jsonb_build_object(
        'members', count(*),
        'active_members', count(*) filter (where last_visit_at >= v_from),
        'points_outstanding', coalesce(sum(points), 0),
        'stamps_outstanding', coalesce(sum(stamps), 0),
        'avg_spend', coalesce(round(avg(total_spent), 2), 0)
      ) from menu.customers where restaurant_id = p_restaurant),
    'points_issued', (select coalesce(sum(delta), 0) from menu.point_transactions
                       where restaurant_id = p_restaurant and delta > 0 and created_at >= v_from),
    'points_redeemed', (select coalesce(-sum(delta), 0) from menu.point_transactions
                       where restaurant_id = p_restaurant and delta < 0 and created_at >= v_from),
    'stamps_earned', (select count(*) from menu.stamp_transactions
                       where restaurant_id = p_restaurant and delta > 0 and created_at >= v_from),
    'rewards_redeemed', (select count(*) from menu.redemptions where restaurant_id = p_restaurant and status = 'redeemed'),
    'level_distribution', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'color', color, 'count', cnt) order by min_points) from (
        select l.name_ar as name, l.color, l.min_points, count(c.id)::int as cnt
        from menu.levels l left join menu.customers c on c.level_id = l.id
        where l.restaurant_id = p_restaurant group by l.id, l.name_ar, l.color, l.min_points) q), '[]'::jsonb),
    'recent_orders', coalesce((select jsonb_agg(jsonb_build_object(
        'id', o.id, 'number', o.number, 'total', o.total, 'status', o.status, 'type', o.type,
        'customer_name', o.customer_name, 'table_label', o.table_label, 'created_at', o.created_at,
        'items', (select count(*) from menu.order_items i where i.order_id = o.id)) order by o.created_at desc)
      from (select * from menu.orders where restaurant_id = p_restaurant order by created_at desc limit 8) o), '[]'::jsonb),
    'pending_reviews', (select count(*) from menu.reviews where restaurant_id = p_restaurant and status = 'pending')
  );
end $$;

-- ========================================================= 7. staff/team
create or replace function menu.add_staff(p_restaurant uuid, p_email text, p_password text, p_role text default 'staff',
                                           p_name text default null)
returns jsonb language plpgsql security definer set search_path = menu, public, extensions, auth as $$
declare v_uid uuid; v_email text := lower(trim(p_email));
begin
  if not (menu.has_role(p_restaurant, array['owner','manager']) or menu.is_super_admin()) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return jsonb_build_object('ok', false, 'error', 'invalid_email'); end if;
  if length(coalesce(p_password,'')) < 6 then return jsonb_build_object('ok', false, 'error', 'weak_password'); end if;
  if p_role not in ('owner','manager','cashier','staff','viewer') then return jsonb_build_object('ok', false, 'error', 'bad_role'); end if;

  select id into v_uid from auth.users where lower(email) = v_email;
  if v_uid is null then
    v_uid := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', v_email,
      crypt(p_password, gen_salt('bf')), now(),
      jsonb_build_object('provider','email','providers',jsonb_build_array('email')),
      jsonb_build_object('full_name', p_name), now(), now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_uid, v_uid::text, 'email',
      jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true), now(), now(), now());
  end if;

  insert into menu.members (restaurant_id, user_id, role, display_name, email, status)
  values (p_restaurant, v_uid, p_role::menu.member_role, coalesce(nullif(trim(p_name),''), split_part(v_email,'@',1)), v_email, 'active')
  on conflict (restaurant_id, user_id) do update set role = excluded.role, status = 'active', display_name = excluded.display_name;

  perform menu.log(p_restaurant, 'staff.add', 'member', v_uid::text, jsonb_build_object('role', p_role, 'email', v_email));
  return jsonb_build_object('ok', true, 'user_id', v_uid);
end $$;

-- ======================================================= 8. super admin
create or replace function menu.super_stats() returns jsonb
language plpgsql stable security definer set search_path = menu, public, extensions as $$
begin
  if not menu.is_super_admin() then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  return jsonb_build_object(
    'ok', true,
    'restaurants', (select count(*) from menu.restaurants),
    'active_restaurants', (select count(*) from menu.restaurants where is_active),
    'orders', (select count(*) from menu.orders),
    'revenue', (select coalesce(sum(total),0) from menu.orders where status <> 'cancelled'),
    'customers', (select count(*) from menu.customers),
    'members', (select count(*) from menu.members),
    'signups_30d', (select count(*) from menu.restaurants where created_at >= now() - interval '30 days'),
    'list', coalesce((select jsonb_agg(jsonb_build_object(
        'id', r.id, 'slug', r.slug, 'name_ar', r.name_ar, 'name_en', r.name_en, 'is_active', r.is_active,
        'plan', r.plan, 'created_at', r.created_at,
        'orders', (select count(*) from menu.orders o where o.restaurant_id = r.id),
        'revenue', (select coalesce(sum(total),0) from menu.orders o where o.restaurant_id = r.id and o.status <> 'cancelled'),
        'customers', (select count(*) from menu.customers c where c.restaurant_id = r.id))
      order by r.created_at desc) from menu.restaurants r), '[]'::jsonb)
  );
end $$;
