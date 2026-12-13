-- Sahlahaly Menu — public menu publishing (slug, status, stats, table QRs)
-- Run against schema menu. Idempotent.

-- ---------------------------------------------------------------- slug
create or replace function menu.set_slug(p_restaurant uuid, p_slug text)
returns jsonb language plpgsql security definer set search_path = menu, public as $$
declare v_slug text; v_taken boolean;
begin
  if not (menu.has_role(p_restaurant, array['owner','manager']) or menu.is_super_admin()) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  v_slug := lower(btrim(coalesce(p_slug, '')));
  v_slug := regexp_replace(v_slug, '[^a-z0-9-]+', '-', 'g');
  v_slug := regexp_replace(v_slug, '-{2,}', '-', 'g');
  v_slug := btrim(v_slug, '-');
  if v_slug = '' or length(v_slug) > 42 then
    return jsonb_build_object('ok', false, 'error', 'bad_format');
  end if;
  if v_slug = any (array['app','site','card','scan','db','admin','api','menu','index','assets','r','m','null','undefined']) then
    return jsonb_build_object('ok', false, 'error', 'reserved');
  end if;
  select exists(select 1 from menu.restaurants where slug = v_slug and id <> p_restaurant) into v_taken;
  if v_taken then return jsonb_build_object('ok', false, 'error', 'taken'); end if;
  update menu.restaurants set slug = v_slug, updated_at = now() where id = p_restaurant;
  perform menu.log(p_restaurant, 'publish.slug', 'restaurant', p_restaurant::text, jsonb_build_object('slug', v_slug));
  return jsonb_build_object('ok', true, 'slug', v_slug);
exception when unique_violation then
  return jsonb_build_object('ok', false, 'error', 'taken');
end $$;

-- -------------------------------------------------------------- status
create or replace function menu.set_publish_status(p_restaurant uuid, p_active boolean)
returns jsonb language plpgsql security definer set search_path = menu, public as $$
begin
  if not (menu.has_role(p_restaurant, array['owner','manager']) or menu.is_super_admin()) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  update menu.restaurants set is_active = coalesce(p_active, true), updated_at = now() where id = p_restaurant;
  perform menu.log(p_restaurant, case when p_active then 'publish.live' else 'publish.paused' end,
                   'restaurant', p_restaurant::text, '{}'::jsonb);
  return jsonb_build_object('ok', true, 'is_active', coalesce(p_active, true));
end $$;

-- --------------------------------------------------------------- stats
create or replace function menu.publish_stats(p_restaurant uuid, p_days int default 30)
returns jsonb language plpgsql security definer set search_path = menu, public as $$
declare v_since timestamptz := now() - make_interval(days => greatest(coalesce(p_days, 30), 1));
begin
  if not (menu.is_member(p_restaurant) or menu.is_super_admin()) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  return jsonb_build_object(
    'ok', true,
    'visits', (select count(*) from menu.events where restaurant_id = p_restaurant and kind in ('menu_view','site_view') and created_at >= v_since),
    'scans', (select count(*) from menu.events where restaurant_id = p_restaurant and kind = 'qr_scan' and created_at >= v_since),
    'product_views', (select count(*) from menu.events where restaurant_id = p_restaurant and kind = 'product_view' and created_at >= v_since),
    'visitors', (select count(distinct session_id) from menu.events where restaurant_id = p_restaurant and kind in ('menu_view','site_view','qr_scan') and created_at >= v_since and session_id is not null),
    'last_event_at', (select max(created_at) from menu.events where restaurant_id = p_restaurant),
    'daily', coalesce((select jsonb_agg(x order by x->>'d') from (
        select jsonb_build_object('d', to_char(date_trunc('day', created_at), 'YYYY-MM-DD'),
                                  'visits', count(*) filter (where kind in ('menu_view','site_view')),
                                  'scans', count(*) filter (where kind = 'qr_scan')) as x
        from menu.events where restaurant_id = p_restaurant and created_at >= v_since
        group by date_trunc('day', created_at)) s), '[]'::jsonb),
    'top_products', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name_ar', p.name_ar, 'name_en', p.name_en, 'views', v.n, 'price', p.price) order by v.n desc) from (
        select entity_id, count(*) n from menu.events
        where restaurant_id = p_restaurant and kind = 'product_view' and created_at >= v_since and entity_id is not null
        group by entity_id order by n desc limit 8) v
      join menu.products p on p.id::text = v.entity_id), '[]'::jsonb),
    'top_tables', coalesce((select jsonb_agg(jsonb_build_object('label', coalesce(t.label, e.entity_id), 'scans', e.n) order by e.n desc) from (
        select entity_id, count(*) n from menu.events
        where restaurant_id = p_restaurant and kind = 'qr_scan' and created_at >= v_since and entity_id is not null
        group by entity_id order by n desc limit 8) e
      left join menu.dining_tables t on t.qr_token = e.entity_id), '[]'::jsonb)
  );
end $$;

-- ----------------------------------------------------- table QR tokens
create or replace function menu.ensure_table_qr(p_restaurant uuid, p_table uuid)
returns jsonb language plpgsql security definer set search_path = menu, public as $$
declare v_token text;
begin
  if not (menu.has_role(p_restaurant, array['owner','manager','cashier']) or menu.is_super_admin()) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  select qr_token into v_token from menu.dining_tables where id = p_table and restaurant_id = p_restaurant;
  if v_token is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  insert into menu.qr_codes(restaurant_id, table_id, kind, token, label)
  select p_restaurant, p_table, 'table', v_token, 'table'
  where not exists (select 1 from menu.qr_codes where token = v_token);
  return jsonb_build_object('ok', true, 'token', v_token);
end $$;

grant execute on function menu.set_slug(uuid, text) to authenticated;
grant execute on function menu.set_publish_status(uuid, boolean) to authenticated;
grant execute on function menu.publish_stats(uuid, int) to authenticated;
grant execute on function menu.ensure_table_qr(uuid, uuid) to authenticated;
