-- =====================================================================
--  04 — card entry point + starter loyalty seed + readable default slug
--  Applied to the live project; this file is the source of truth.
-- =====================================================================

-- ---------------------------------------------- readable slug for Arabic
-- A new restaurant named in Arabic used to fall back to the bare word
-- "restaurant" for every account. Transliterate instead, and drop a leading
-- generic word so "مطعم الشام الجديد" becomes alsham-aljadid.
create or replace function menu.slugify(p_text text) returns text
language plpgsql immutable as $$
declare
  s text;
  out text := '';
  ch text;
  m text;
  i int;
begin
  s := coalesce(p_text, '');
  s := regexp_replace(s, '^\s*(مطعم|مطاعم|مقهى|كافيه|كافي|كوفي|مطبخ|restaurant|restaurants|cafe|café|coffee|kitchen|the)\s+', '', 'i');
  s := regexp_replace(s, '[ً-ْـ]', '', 'g');       -- diacritics + tatweel
  for i in 1..length(s) loop
    ch := substr(s, i, 1);
    m := case ch
      when 'ا' then 'a' when 'أ' then 'a' when 'إ' then 'a' when 'آ' then 'a'
      when 'ب' then 'b' when 'ت' then 't' when 'ث' then 'th'
      when 'ج' then 'g' when 'ح' then 'h' when 'خ' then 'kh'
      when 'د' then 'd' when 'ذ' then 'z' when 'ر' then 'r' when 'ز' then 'z'
      when 'س' then 's' when 'ش' then 'sh' when 'ص' then 's' when 'ض' then 'd'
      when 'ط' then 't' when 'ظ' then 'z' when 'ع' then 'a' when 'غ' then 'gh'
      when 'ف' then 'f' when 'ق' then 'k' when 'ك' then 'k' when 'ل' then 'l'
      when 'م' then 'm' when 'ن' then 'n' when 'ه' then 'h' when 'ة' then 'h'
      when 'و' then 'w' when 'ؤ' then 'w' when 'ي' then 'y' when 'ى' then 'a'
      when 'ئ' then 'y' when 'ء' then '' when ' ' then '-' when '_' then '-'
      when '&' then '-' when '/' then '-'
      else lower(ch) end;
    out := out || coalesce(m, '');
  end loop;
  out := regexp_replace(lower(out), '[^a-z0-9]+', '-', 'g');
  out := btrim(out, '-');
  out := btrim(left(out, 40), '-');
  return coalesce(nullif(out, ''), 'restaurant');
end $$;

-- When the name transliterates to nothing usable, "restaurant" alone would
-- collide; give each account its own tail derived from the name.
create or replace function menu.unique_slug(p_base text) returns text
language plpgsql stable security definer set search_path = menu, public, extensions as $$
declare s text := menu.slugify(p_base); i int := 1;
begin
  if s = 'restaurant' then
    s := 'restaurant-' || substr(md5(coalesce(p_base, '')), 1, 5);
  end if;
  while exists (select 1 from menu.restaurants where slug = s) loop
    i := i + 1; s := menu.slugify(p_base) || '-' || i;
  end loop;
  return s;
end $$;

-- ------------------------------------------- starter loyalty for a tenant
-- Signup seeds settings + levels but used to leave rewards and the stamp
-- campaign empty, so a brand-new customer's card read "مفيش مكافآت لسه".
-- Idempotent: only fills what is missing, never overwrites the owner's work.
create or replace function menu.seed_loyalty_starter(p_restaurant uuid) returns jsonb
language plpgsql security definer set search_path = menu, public, extensions as $$
declare v_rewards int := 0; v_camps int := 0;
begin
  if p_restaurant is null or not exists (select 1 from menu.restaurants where id = p_restaurant) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  insert into menu.loyalty_settings (restaurant_id) values (p_restaurant)
  on conflict (restaurant_id) do nothing;

  update menu.loyalty_settings set
    stamp_goal = case when coalesce(stamp_goal, 0) <= 0 then 8 else stamp_goal end,
    stamp_reward_ar = coalesce(nullif(btrim(coalesce(stamp_reward_ar, '')), ''), 'صنف مجاني من اختيارك'),
    stamp_reward_en = coalesce(nullif(btrim(coalesce(stamp_reward_en, '')), ''), 'A free item of your choice'),
    updated_at = now()
  where restaurant_id = p_restaurant;

  if not exists (select 1 from menu.rewards where restaurant_id = p_restaurant) then
    insert into menu.rewards (restaurant_id, name_ar, name_en, description_ar, description_en, kind, points_cost, value, is_active)
    values
      (p_restaurant, 'مشروب مجاني', 'Free drink',
       'مكافأة بداية — عدّلها أو احذفها واعمل اللي يناسب مطعمك', 'Starter reward — edit or remove it',
       'free_item', 100, 0, true),
      (p_restaurant, 'خصم ١٠٪ على طلبك', '10% off your order',
       'مكافأة بداية — عدّلها أو احذفها واعمل اللي يناسب مطعمك', 'Starter reward — edit or remove it',
       'percent', 250, 10, true),
      (p_restaurant, 'طبق مجاني', 'Free dish',
       'مكافأة بداية — عدّلها أو احذفها واعمل اللي يناسب مطعمك', 'Starter reward — edit or remove it',
       'free_item', 500, 0, true);
    get diagnostics v_rewards = row_count;
  end if;

  if not exists (select 1 from menu.stamp_campaigns where restaurant_id = p_restaurant) then
    insert into menu.stamp_campaigns (restaurant_id, name_ar, name_en, stamps_required, reward_ar, reward_en, design, is_active)
    values (p_restaurant, 'كارت الأختام', 'Stamp card', 8,
            'صنف مجاني من اختيارك', 'A free item of your choice', 'bean', true);
    get diagnostics v_camps = row_count;
  end if;

  return jsonb_build_object('ok', true, 'rewards', v_rewards, 'campaigns', v_camps);
end $$;

-- ------------------------------------------------------- signup + seeding
create or replace function menu.signup(p_email text, p_password text, p_name text, p_restaurant_name text, p_slug text default null)
returns jsonb
language plpgsql
security definer
set search_path = menu, public, extensions, auth
as $$
declare
  v_uid uuid := gen_random_uuid();
  v_email text := lower(trim(p_email));
  v_slug text;
  v_rid uuid;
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

  v_slug := case when coalesce(trim(p_slug),'') = '' then menu.unique_slug(p_restaurant_name)
                 else menu.unique_slug(p_slug) end;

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

  -- starter rewards + stamp campaign so a first customer's card is not empty
  perform menu.seed_loyalty_starter(v_rid);

  perform menu.log(v_rid, 'restaurant.create', 'restaurant', v_rid::text, jsonb_build_object('slug', v_slug));
  perform menu.notify(v_rid, 'welcome', 'أهلاً بيك في سهلهالي', 'ابدأ بإضافة الأقسام والأطباق', 'owner');

  return jsonb_build_object('ok', true, 'user_id', v_uid, 'restaurant_id', v_rid, 'slug', v_slug);
end $$;

-- -------------------------------------------------- recover a card by phone
-- The card token lives in the customer's browser; if they lose it, the phone
-- they joined with brings the card back.
create or replace function menu.card_by_phone(p_slug text, p_phone text) returns jsonb
language plpgsql security definer set search_path = menu, public, extensions as $$
declare r menu.restaurants; c menu.customers; card menu.loyalty_cards; v_tail text;
begin
  v_tail := right(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), 9);
  if length(v_tail) < 8 then return jsonb_build_object('ok', false, 'error', 'bad_phone'); end if;

  select * into r from menu.restaurants where slug = p_slug and is_active;
  if r.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;

  select * into c from menu.customers
   where restaurant_id = r.id
     and right(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g'), 9) = v_tail
   order by created_at
   limit 1;
  if c.id is null then return jsonb_build_object('ok', false, 'error', 'no_card'); end if;

  select * into card from menu.loyalty_cards where customer_id = c.id order by issued_at limit 1;
  if card.id is null then
    insert into menu.loyalty_cards (restaurant_id, customer_id, card_no)
    values (r.id, c.id, 'C' || lpad((floor(random()*10000000))::text, 7, '0'))
    returning * into card;
  end if;

  return jsonb_build_object('ok', true, 'token', card.token, 'name', c.name,
                            'points', c.points, 'stamps', c.stamps, 'slug', r.slug);
end $$;

grant execute on function menu.seed_loyalty_starter(uuid) to anon, authenticated, service_role;
grant execute on function menu.card_by_phone(text, text) to anon, authenticated, service_role;
grant execute on function menu.slugify(text) to anon, authenticated, service_role;
grant execute on function menu.unique_slug(text) to anon, authenticated, service_role;

-- ------------------------------------------------------- backfill existing
-- Restaurants created before this fix have no rewards / no campaign and an
-- empty stamp reward, so their customers' cards read empty.
do $$
declare r record;
begin
  for r in select id from menu.restaurants loop
    perform menu.seed_loyalty_starter(r.id);
  end loop;
end $$;

-- --------------------------------------------- optional email when joining
-- The customer can leave an email so the card can reach them there too.
create or replace function menu.join_loyalty(p_slug text, p_name text, p_phone text,
  p_birthday date default null, p_email text default null)
returns jsonb
language plpgsql
security definer
set search_path = menu, public, extensions
as $$
declare r menu.restaurants; s menu.loyalty_settings; c menu.customers; card menu.loyalty_cards;
        v_phone text := regexp_replace(coalesce(p_phone,''), '\s|-', '', 'g');
        v_email text := nullif(btrim(coalesce(p_email,'')), '');
begin
  select * into r from menu.restaurants where slug = p_slug and is_active;
  if r.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if length(v_phone) < 7 then return jsonb_build_object('ok', false, 'error', 'bad_phone'); end if;
  if coalesce(trim(p_name),'') = '' then return jsonb_build_object('ok', false, 'error', 'bad_name'); end if;
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return jsonb_build_object('ok', false, 'error', 'bad_email');
  end if;

  select * into s from menu.loyalty_settings where restaurant_id = r.id;
  if s.restaurant_id is null or not s.is_active then
    return jsonb_build_object('ok', false, 'error', 'loyalty_off');
  end if;

  select * into c from menu.customers where restaurant_id = r.id and phone = v_phone;
  if c.id is null then
    insert into menu.customers (restaurant_id, name, phone, email, birthday, level_id)
    values (r.id, trim(p_name), v_phone, v_email, p_birthday, menu.level_for(r.id, 0))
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
           birthday = coalesce(p_birthday, birthday),
           email = coalesce(v_email, email)
     where id = c.id returning * into c;
  end if;

  select * into card from menu.loyalty_cards where customer_id = c.id;
  if card.id is null then
    insert into menu.loyalty_cards (restaurant_id, customer_id, card_no)
    values (r.id, c.id, 'C' || lpad((floor(random()*10000000))::text, 7, '0'))
    returning * into card;
  end if;

  return jsonb_build_object('ok', true, 'token', card.token, 'name', c.name, 'email', c.email,
                            'points', c.points, 'stamps', c.stamps, 'slug', r.slug);
end $$;

grant execute on function menu.join_loyalty(text, text, text, date, text) to anon, authenticated, service_role;
