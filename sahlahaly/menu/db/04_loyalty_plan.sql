-- Sahlahaly Menu - loyalty card closeout: plans, plan gate, starter seed, unique slugs, card recovery
-- Idempotent. Run against schema menu.

insert into menu.plans (code, name_ar, name_en, price_monthly, features, sort_order) values
  ('free',    'مجاني',  'Free',    0,   '["menu","orders"]'::jsonb, 1),
  ('starter', 'ستارتر', 'Starter', 199, '["menu","orders","offers","analytics"]'::jsonb, 2),
  ('pro',     'برو',    'Pro',     349, '["menu","orders","offers","analytics","loyalty_card","wallet"]'::jsonb, 3)
on conflict (code) do update set name_ar = excluded.name_ar, name_en = excluded.name_en,
  price_monthly = excluded.price_monthly, features = excluded.features, sort_order = excluded.sort_order;

create or replace function menu.plan_allows(p_restaurant uuid, p_feature text) returns boolean
language sql stable security definer set search_path = menu, public as $$
  select coalesce((select p.features ? p_feature from menu.restaurants r
                    join menu.plans p on p.code = r.plan where r.id = p_restaurant), false);
$$;

create or replace function menu.plan_of(p_restaurant uuid) returns jsonb
language sql stable security definer set search_path = menu, public as $$
  select jsonb_build_object('plan', r.plan, 'price', p.price_monthly, 'name_ar', p.name_ar, 'name_en', p.name_en,
                            'features', coalesce(p.features, '[]'::jsonb))
  from menu.restaurants r left join menu.plans p on p.code = r.plan where r.id = p_restaurant;
$$;

create or replace function menu.restaurant_plan(p_slug text) returns jsonb
language sql stable security definer set search_path = menu, public as $$
  select jsonb_build_object('ok', true, 'plan', r.plan,
                            'features', coalesce((select p.features from menu.plans p where p.code = r.plan), '[]'::jsonb))
  from menu.restaurants r where r.slug = p_slug;
$$;

create or replace function menu.slug_from_name(p_name text) returns text
language plpgsql immutable as $$
declare s text := coalesce(p_name, ''); m record;
begin
  s := replace(s, 'لا', 'la');
  for m in select * from (values
    ('ا','a'),('أ','a'),('إ','e'),('آ','a'),('ب','b'),('ت','t'),('ث','th'),('ج','j'),('ح','h'),('خ','kh'),
    ('د','d'),('ذ','dh'),('ر','r'),('ز','z'),('س','s'),('ش','sh'),('ص','s'),('ض','d'),('ط','t'),('ظ','z'),
    ('ع','a'),('غ','gh'),('ف','f'),('ق','q'),('ك','k'),('ل','l'),('م','m'),('ن','n'),('ه','h'),('و','w'),
    ('ي','y'),('ى','a'),('ة','h'),('ء',''),('ؤ','o'),('ئ','e')
  ) v(ar, en) loop
    s := replace(s, m.ar, m.en);
  end loop;
  s := lower(s);
  s := regexp_replace(s, '[^a-z0-9]+', '-', 'g');
  s := regexp_replace(s, '-{2,}', '-', 'g');
  s := btrim(s, '-');
  if s = '' or length(s) < 3 then s := 'matam'; end if;
  return left(s, 32);
end $$;

create or replace function menu.starter_loyalty(p_restaurant uuid) returns void
language plpgsql security definer set search_path = menu, public as $$
begin
  insert into menu.loyalty_settings (restaurant_id) values (p_restaurant)
  on conflict (restaurant_id) do nothing;

  if not exists (select 1 from menu.rewards where restaurant_id = p_restaurant) then
    insert into menu.rewards (restaurant_id, name_ar, name_en, description_ar, description_en, kind, value, points_cost, is_active)
    values (p_restaurant, 'خصم 10%', '10% off', 'خصم 10% على أي طلب', '10% off any order', 'percent', 10, 50, true),
           (p_restaurant, 'مشروب مجاني', 'Free drink', 'أي مشروب من المنيو', 'Any drink on the menu', 'free_item', 0, 120, true);
  end if;

  if not exists (select 1 from menu.stamp_campaigns where restaurant_id = p_restaurant) then
    insert into menu.stamp_campaigns (restaurant_id, name_ar, name_en, stamps_required, reward_ar, reward_en, is_active)
    values (p_restaurant, 'كارت الأختام', 'Stamp card', 8, 'طبق رئيسي مجاني', 'A free main dish', true);
  end if;

  if not exists (select 1 from menu.levels where restaurant_id = p_restaurant) then
    insert into menu.levels (restaurant_id, name_ar, name_en, color, min_points, benefits_ar, benefits_en, sort_order) values
      (p_restaurant, 'برونزي', 'Bronze', '#cd7f32', 0,    'خصم ترحيبي على أول طلب', 'Welcome discount on the first order', 1),
      (p_restaurant, 'فضي',   'Silver', '#c0c0c0', 250,  'نقاط مضاعفة يوم الأربع', 'Double points on Wednesdays', 2),
      (p_restaurant, 'ذهبي',  'Gold',   '#ffd700', 750,  'طبق مجاني كل شهر', 'One free dish every month', 3),
      (p_restaurant, 'بلاتيني','Platinum','#7c5cff', 1500,'دعوة لتجربة الأطباق الجديدة', 'Invitations to new dish tastings', 4);
  end if;
end $$;

create or replace function menu.restaurants_seed_loyalty() returns trigger
language plpgsql security definer set search_path = menu, public as $$
begin
  perform menu.starter_loyalty(new.id);
  return new;
end $$;

drop trigger if exists restaurants_seed_loyalty on menu.restaurants;
create trigger restaurants_seed_loyalty after insert on menu.restaurants
for each row execute function menu.restaurants_seed_loyalty();

select menu.starter_loyalty(id) from menu.restaurants;

create or replace function menu.recover_card(p_slug text, p_phone text, p_card_no text)
returns jsonb language plpgsql security definer set search_path = menu, public as $$
declare v_rid uuid;
        v_phone text := regexp_replace(coalesce(p_phone, ''), '\s|-', '', 'g');
        card menu.loyalty_cards;
begin
  select id into v_rid from menu.restaurants where slug = p_slug and is_active;
  if v_rid is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if not menu.plan_allows(v_rid, 'loyalty_card') then return jsonb_build_object('ok', false, 'error', 'plan_required'); end if;
  if length(v_phone) < 7 or coalesce(trim(p_card_no), '') = '' then
    return jsonb_build_object('ok', false, 'error', 'bad_input');
  end if;
  select lc.* into card from menu.loyalty_cards lc
    join menu.customers c on c.id = lc.customer_id
   where lc.restaurant_id = v_rid and c.phone = v_phone
     and (upper(lc.card_no) = upper(trim(p_card_no))
          or upper(coalesce(c.membership_no, '')) = upper(trim(p_card_no)))
   limit 1;
  if card.id is null then return jsonb_build_object('ok', false, 'error', 'no_match'); end if;
  return jsonb_build_object('ok', true, 'token', card.token);
end $$;

-- plan-gated loyalty functions
create or replace function menu.join_loyalty(p_slug text, p_name text, p_phone text, p_birthday date default null)
returns jsonb language plpgsql security definer set search_path = menu, public, extensions as $$
declare r menu.restaurants; s menu.loyalty_settings; c menu.customers; card menu.loyalty_cards;
        v_phone text := regexp_replace(coalesce(p_phone,''), '\s|-', '', 'g');
begin
  select * into r from menu.restaurants where slug = p_slug and is_active;
  if r.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if not menu.plan_allows(r.id, 'loyalty_card') then return jsonb_build_object('ok', false, 'error', 'plan_required'); end if;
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
  if not menu.plan_allows(r.id, 'loyalty_card') then return jsonb_build_object('ok', false, 'error', 'plan_required'); end if;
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
    'plan', r.plan,
    'features', coalesce((select p.features from menu.plans p where p.code = r.plan), '[]'::jsonb),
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

grant execute on function menu.plan_allows(uuid, text) to anon, authenticated;
grant execute on function menu.plan_of(uuid) to authenticated;
grant execute on function menu.restaurant_plan(text) to anon, authenticated;
grant execute on function menu.recover_card(text, text, text) to anon, authenticated;
grant execute on function menu.starter_loyalty(uuid) to authenticated;
