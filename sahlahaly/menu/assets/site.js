/* Sahlahaly Menu — public restaurant site + digital menu */
import * as L from './lib.js?v=53';

const { ic, esc, money, num, t, L: pick } = L;
const app = document.getElementById('app');

const st = {
  slug: null, table: null, data: null, cart: [], lang: 'ar', cur: 'EGP',
  session: Math.random().toString(36).slice(2), filter: 'all', q: ''
};

/* demo photos ship a local resized copy; anything else falls back to the original */
const localImg = (url, kind) => {
  const m = String(url || '').match(/\/menu-media\/demo\/([^/?#]+)\.jpe?g$/i);
  return m ? `./assets/${kind}/${m[1]}.jpg` : url;
};
const thumbOf = url => localImg(url, 'thumbs');
const coverOf = url => localImg(url, 'covers');

function parseHash() {
  const h = location.hash || '';
  const m = h.match(/^#\/r\/([^?]+)/);
  const qs = new URLSearchParams((h.split('?')[1] || ''));
  return { slug: m ? decodeURIComponent(m[1]) : null, table: qs.get('t') };
}

function openNow(hours) {
  if (!hours) return true;
  const now = new Date();
  const key = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][now.getDay()];
  const h = hours[key];
  if (!h || h.closed) return false;
  const [oh, om] = (h.open || '00:00').split(':').map(Number);
  const [ch, cm] = (h.close || '23:59').split(':').map(Number);
  const mins = now.getHours() * 60 + now.getMinutes();
  const from = oh * 60 + om, to = ch * 60 + cm;
  return to < from ? (mins >= from || mins <= to) : (mins >= from && mins <= to);
}

async function boot() {
  const p = parseHash();
  st.slug = p.slug; st.table = p.table;
  L.initChrome();
  if (!st.slug) { app.innerHTML = `<div class="wrap" style="padding:60px 0">${L.emptyHTML || ''}
    <div class="card card-pad"><h2>اختار مطعم</h2><p class="muted">اللينك ناقص.</p></div></div>`; return; }
  let r;
  try {
    r = await L.api.rpc('public_site', { p_slug: st.slug });
  } catch (e) {
    r = { ok: false, body: null, offline: true };
  }
  if (!r.ok || !r.body?.ok) {
    app.innerHTML = `<div class="wrap" style="padding:80px 0"><div class="card card-pad">
      <h2>${r.offline ? 'النت فصل في النص' : 'المطعم غير متاح'}</h2>
      <p class="muted">${r.offline ? 'جرّب تحدّث الصفحة.' : 'تأكد من اللينك.'}</p>
      <button class="btn primary" onclick="location.reload()">${r.offline ? 'حدّث الصفحة' : 'إعادة المحاولة'}</button>
      </div></div>`;
    return;
  }
  st.data = r.body;
  const rest = st.data.restaurant;
  st.cur = rest.currency || 'EGP';
  st.lang = L.store.get('site_lang', rest.default_locale || 'ar');
  L.setLang(st.lang);
  document.documentElement.lang = st.lang;
  document.documentElement.dir = st.lang === 'ar' ? 'rtl' : 'ltr';
  document.documentElement.dataset.theme = rest.theme || 'dark';
  document.documentElement.dataset.tpl = rest.menu_theme || 'modern';
  document.documentElement.style.setProperty('--accent', rest.primary_color || '#8b5cf6');
  document.documentElement.style.setProperty('--accent-2', rest.accent_color || '#22d3ee');
  document.title = `${pick(rest, 'name')} — ${pick(rest, 'tagline') || ''}`;
  try {
    const pr = await L.api.rpc('restaurant_plan', { p_slug: st.slug });
    st.features = (pr.ok && pr.body && pr.body.features) || [];
  } catch (e) { st.features = []; }
  L.api.rpc('track', { p_slug: st.slug, p_kind: st.table ? 'qr_scan' : 'menu_view', p_entity: st.table || null, p_session: st.session, p_meta: st.table ? { table: st.table } : {} });
  render();
}

function tr(ar, en) { return st.lang === 'ar' ? ar : en; }

function render() {
  const d = st.data, rest = d.restaurant, s = rest.settings || {};
  const isOpen = openNow(s.hours);
  const cats = (d.categories || []).filter(c => c.is_active !== false);
  const prods = (d.products || []);
  const groups = (d.option_groups || []), items = (d.option_items || []);
  const reviews = d.reviews || [];
  const avg = reviews.length ? (reviews.reduce((a, b) => a + b.rating, 0) / reviews.length) : 0;
  const hours = s.hours || {};
  const savedCard = L.store.get('card_' + st.slug, null);
  const todayKey = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date().getDay()];
  const today = hours[todayKey] || {};

  const visible = prods.filter(p => st.filter === 'all' || p.category_id === st.filter)
    .filter(p => !st.q || (pick(p, 'name') + ' ' + (pick(p, 'description') || '')).toLowerCase().includes(st.q.toLowerCase()));

  app.innerHTML = `
  <header class="rest-hero">
    <div class="bg">${rest.cover_url ? `<img src="${esc(coverOf(rest.cover_url))}" data-full="${esc(rest.cover_url)}" onerror="this.onerror=null;this.src=this.dataset.full" alt="">` : ''}</div>
    <div class="wrap inner">
      ${rest.logo_url ? `<img class="rest-logo" src="${esc(rest.logo_url)}" alt="">` : `<div class="rest-logo" style="display:grid;place-items:center;font-size:28px">${esc((pick(rest, 'name') || 'R')[0])}</div>`}
      <div class="grow">
        <div class="row" style="gap:8px;margin-bottom:6px">
          <span class="badge ${isOpen ? 'ok' : 'bad'} dot">${isOpen ? tr('مفتوح دلوقتي', 'Open now') : tr('مقفول دلوقتي', 'Closed now')}</span>
          ${avg ? `<span class="badge warn">★ ${avg.toFixed(1)} · ${reviews.length}</span>` : ''}
          ${st.table ? `<span class="badge info">${tr('طلب من الترابيزة', 'Table order')}</span>` : ''}
        </div>
        <h1>${esc(pick(rest, 'name'))}</h1>
        <p class="lead">${esc(pick(rest, 'tagline') || '')}</p>
      </div>
      <div class="row" style="gap:8px">
        ${savedCard && (st.features || []).includes('loyalty_card') ? `<a class="btn sm primary" href="${L.cardURL(savedCard)}">${ic('card')} ${tr('كارتـي', 'My card')}</a>` : ''}
        <button class="btn sm" id="langBtn">${st.lang === 'ar' ? 'EN' : 'ع'}</button>
        ${rest.phone ? `<a class="btn sm" href="tel:${esc(rest.phone)}">${ic('phone')}</a>` : ''}
        ${rest.maps_url ? `<a class="btn sm" href="${esc(rest.maps_url)}" target="_blank">${ic('pin')}</a>` : ''}
      </div>
    </div>
  </header>

  <div class="wrap">
    <div class="cat-bar" id="catbar">
      <button class="chip ${st.filter === 'all' ? 'on' : ''}" data-cat="all">${tr('الكل', 'All')}</button>
      ${cats.map(c => `<button class="chip ${st.filter === c.id ? 'on' : ''}" data-cat="${c.id}">${esc(c.icon || '')} ${esc(pick(c, 'name'))}</button>`).join('')}
      <span class="grow"></span>
      <div class="search" style="max-width:220px">${ic('search')}<input id="q" placeholder="${tr('دور على طبق', 'Search dishes')}" value="${esc(st.q)}"></div>
    </div>

    ${(d.offers || []).length ? `<div class="grid g2 mt">${d.offers.map(o => `
      <div class="card card-pad" style="border-color:var(--accent-line);background:linear-gradient(120deg,var(--accent-soft),transparent)">
        <div class="spread"><b>${esc(pick(o, 'title'))}</b><span class="badge accent">${o.kind === 'percent' ? o.value + '%' : money(o.value, st.cur)}</span></div>
        <div class="small muted">${esc(pick(o, 'description') || '')}</div>
        ${o.code ? `<div class="mono small" style="margin-top:6px">${esc(o.code)}</div>` : ''}
      </div>`).join('')}</div>` : ''}

    <div class="mt" style="display:grid;gap:26px">
      ${cats.filter(c => visible.some(p => p.category_id === c.id) || (st.filter === c.id)).map(c => `
        <section>
          <div class="spread" style="margin-bottom:14px">
            <h2>${esc(c.icon || '')} ${esc(pick(c, 'name'))}</h2>
            <span class="muted small">${visible.filter(p => p.category_id === c.id).length}</span>
          </div>
          <div class="menu-grid">
            ${visible.filter(p => p.category_id === c.id).map((p, i) => dishCard(p, groups, items, i)).join('')}
          </div>
        </section>`).join('')}
      ${!visible.length ? `<div class="card card-pad"><div class="empty">${ic('search')}<b>${tr('مفيش نتايج', 'No results')}</b></div></div>` : ''}
    </div>

    ${(d.loyalty && d.loyalty.is_active && (st.features || []).includes('loyalty_card')) ? `<section class="mt loyalty-band">
      <div>
        <span class="badge accent">${ic('card')} ${tr('كارت الولاء', 'Loyalty card')}</span>
        <h2 style="margin-top:10px">${tr('اجمع نقاط أو أختام مع كل طلب', 'Earn points or stamps on every order')}</h2>
        <p class="muted small" style="margin-top:6px">${d.loyalty.mode === 'stamps' ? tr(`اجمع ${d.loyalty.stamp_goal} أختام وخد ${d.loyalty.stamp_reward_ar || 'مكافأة'}`, `Collect ${d.loyalty.stamp_goal} stamps for a reward`)
        : tr(`كل ${Math.round(1 / (d.loyalty.points_per_currency || 0.1))} ${st.cur} = ١ نقطة · ${d.loyalty.min_redeem_points} نقطة تكفي للاستبدال`,
             `Every ${Math.round(1 / (d.loyalty.points_per_currency || 0.1))} ${st.cur} = 1 point · ${d.loyalty.min_redeem_points} points to redeem`)}</p>
      </div>
      <div class="row wrap" style="gap:8px">
        ${savedCard
          ? `<a class="btn primary lg" href="${L.cardURL(savedCard)}">${ic('card')} ${tr('كارتـي', 'My card')}</a>`
          : `<button class="btn primary lg" id="joinBtn">${ic('gift')} ${tr('انضم للكارت', 'Join the card')}</button>`}
        <button class="btn lg" id="recoverBtn">${ic('search')} ${tr('عندي كارت', 'I have a card')}</button>
      </div>
    </section>` : ''}

    <section class="mt grid g2">
      <div class="card card-pad">
        <h3>${tr('عن المطعم', 'About')}</h3>
        <p class="small muted" style="margin-top:8px">${esc(pick(rest, 'about') || '')}</p>
        <div class="divider" style="margin:14px 0"></div>
        <div class="stack" style="gap:10px">
          ${rest.phone ? `<div class="row" style="gap:8px">${ic('phone')}<span class="small">${esc(rest.phone)}</span></div>` : ''}
          ${rest.address_ar ? `<div class="row" style="gap:8px">${ic('pin')}<span class="small">${esc(pick(rest, 'address'))}</span></div>` : ''}
          <div class="row" style="gap:8px">${ic('clock')}<span class="small">${tr('النهاردة', 'Today')}: ${today.closed ? tr('مقفول', 'Closed') : `${esc(today.open || '')} — ${esc(today.close || '')}`}</span></div>
        </div>
        <div class="row" style="gap:8px;margin-top:14px">
          ${rest.instagram ? `<a class="btn sm" href="https://instagram.com/${esc(rest.instagram)}" target="_blank">Instagram</a>` : ''}
          ${rest.facebook ? `<a class="btn sm" href="https://facebook.com/${esc(rest.facebook)}" target="_blank">Facebook</a>` : ''}
          ${rest.whatsapp ? `<a class="btn sm" href="https://wa.me/${esc(rest.whatsapp)}" target="_blank">WhatsApp</a>` : ''}
        </div>
      </div>
      <div class="card card-pad">
        <h3>${tr('تقييمات العملاء', 'Reviews')}</h3>
        ${reviews.length ? `<div class="stack" style="gap:12px;margin-top:10px">${reviews.slice(0, 3).map(v => `
          <div><div class="row" style="gap:6px"><b class="small">${esc(v.customer_name)}</b>
            <span style="color:var(--warn);font-size:12px">${'★'.repeat(v.rating)}</span></div>
            <div class="small muted">${esc(v.comment || '')}</div></div>`).join('')}</div>`
        : `<p class="small muted" style="margin-top:8px">${tr('لسه مفيش تقييمات.', 'No reviews yet.')}</p>`}
        <div class="divider" style="margin:14px 0"></div>
        <button class="btn sm" id="reviewBtn">${ic('star')} ${tr('اكتب تقييم', 'Write a review')}</button>
      </div>
    </section>

    <footer class="site-foot">
      <span>${esc(pick(rest, 'name'))} · ${tr('منيو رقمي', 'Digital menu')}</span>
      <span class="row" style="gap:6px">${ic('sparkle')} Sahlahaly</span>
    </footer>
  </div>

  <button class="btn order-talk" id="talkBtn" title="${tr('اطلب بالكلام أو بالشات', 'Order by voice or chat')}">${ic('sparkle')}<span>${tr('اطلب بالكلام', 'Order by voice')}</span></button>
  ${st.cart.length ? `<button class="btn primary cart-fab" id="cartBtn">${ic('bag')} ${tr('طلبك', 'Your order')} · ${st.cart.reduce((a, b) => a + b.qty, 0)} · ${money(cartTotal(), st.cur)}</button>` : ''}`;

  // wiring
  document.getElementById('langBtn').onclick = () => {
    st.lang = st.lang === 'ar' ? 'en' : 'ar';
    L.store.set('site_lang', st.lang);
    L.setLang(st.lang);
    render();
  };
  app.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { st.filter = b.dataset.cat; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
  const q = document.getElementById('q');
  q.oninput = L.debounce(() => { st.q = q.value; render(); document.getElementById('q').focus(); }, 320);
  app.querySelectorAll('[data-dish]').forEach(b => b.onclick = () => openDish(b.dataset.dish, groups, items));
  const cartBtn = document.getElementById('cartBtn');
  if (cartBtn) cartBtn.onclick = openCart;
  const talkBtn = document.getElementById('talkBtn');
  if (talkBtn) talkBtn.onclick = () => openTalk(prods);
  const join = document.getElementById('joinBtn');
  if (join) join.onclick = openJoin;
  const recover = document.getElementById('recoverBtn');
  if (recover) recover.onclick = openRecover;
  const rv = document.getElementById('reviewBtn');
  if (rv) rv.onclick = openReview;
}

function dishCard(p, groups, items, index = 99) {
  const raw = Array.isArray(p.images) ? p.images[0] : (typeof p.images === 'string' ? p.images.replace(/^\["?|"?\"]$/g, '') : null);
  const img = raw || null;
  const price = p.compare_price || p.price;
  return `<article class="card dish" data-dish="${p.id}">
    <div class="tile">${img ? `<img src="${esc(thumbOf(img))}" data-full="${esc(img)}" onerror="this.onerror=null;this.src=this.dataset.full" alt="${esc(pick(p, 'name'))}" loading="${index < 6 ? 'eager' : 'lazy'}" decoding="async" ${index < 3 ? 'fetchpriority="high"' : ''}>` : `<div class="ph">${ic('flame')}</div>`}</div>
    <div class="body">
      <div class="row" style="gap:6px;align-items:flex-start">
        <b style="font-size:15px;flex:1">${esc(pick(p, 'name'))}</b>
        ${(p.labels || []).includes('bestseller') ? `<span class="badge accent tiny">${tr('الأكثر طلباً', 'Bestseller')}</span>` : ''}
        ${(p.labels || []).includes('new') ? `<span class="badge info tiny">${tr('جديد', 'New')}</span>` : ''}
      </div>
      <div class="small muted" style="line-height:1.5">${esc(pick(p, 'description') || '')}</div>
      <div class="row" style="gap:10px;font-size:11.5px;color:var(--muted)">
        ${p.calories ? `<span>${p.calories} ${tr('سعرة', 'kcal')}</span>` : ''}
        ${p.prep_minutes ? `<span>${p.prep_minutes} ${tr('دقيقة', 'min')}</span>` : ''}
        ${(p.allergens || []).length ? `<span>${esc(p.allergens.join(' · '))}</span>` : ''}
      </div>
      <div class="price-row">
        <b class="price">${money(price, st.cur)}</b>
        ${p.compare_price ? `<span class="was">${money(p.price, st.cur)}</span>` : ''}
        <span class="grow"></span>
        ${p.is_available ? `<button class="btn primary sm">${ic('plus')} ${tr('أضف', 'Add')}</button>`
          : `<span class="badge bad">${tr('خلص النهاردة', 'Sold out')}</span>`}
      </div>
    </div>
  </article>`;
}

function cartTotal() { return st.cart.reduce((a, i) => a + i.price * i.qty, 0); }

function openDish(id, groups, items) {
  const p = st.data.products.find(x => x.id === id);
  L.api.rpc('track', { p_slug: st.slug, p_kind: 'product_view', p_entity: id, p_session: st.session });
  const gs = groups.filter(g => g.product_id === id);
  const chosen = {};
  const body = `<div class="stack" style="gap:16px">
    ${(Array.isArray(p.images) ? p.images[0] : null) ? `<div class="tile" style="aspect-ratio:16/9"><img src="${esc(p.images[0])}" alt="" loading="eager"></div>` : ''}
    <p class="small muted" style="margin:0">${esc(pick(p, 'description') || '')}</p>
    ${gs.map(g => `<div class="stack" style="gap:8px">
      <div class="spread"><b class="small">${esc(pick(g, 'name'))}</b>${g.is_required ? `<span class="badge accent tiny">${tr('مطلوب', 'Required')}</span>` : ''}</div>
      <div class="row" style="gap:8px">
        ${items.filter(i => i.group_id === g.id).map(i => `<label class="chip" data-g="${g.id}" data-i="${i.id}" data-p="${i.price_delta}">
          ${esc(pick(i, 'name'))}${i.price_delta ? ` +${money(i.price_delta, st.cur)}` : ''}</label>`).join('')}
      </div></div>`).join('')}
    <div class="spread"><span class="muted small">${tr('الكمية', 'Quantity')}</span>
      <div class="qty"><button data-q="-">−</button><span id="qty">1</span><button data-q="+">+</button></div></div>
  </div>`;
  const m = L.modal({
    title: pick(p, 'name'), body,
    footer: `<button class="btn" data-x2>${tr('إلغاء', 'Cancel')}</button>
      <button class="btn primary" data-add>${tr('أضف للطلب', 'Add to order')} · <span id="ptotal">${money(p.compare_price || p.price, st.cur)}</span></button>`
  });
  let qty = 1;
  const price = () => (p.compare_price || p.price) + Object.values(chosen).reduce((a, b) => a + b.price, 0);
  const refresh = () => { m.el.querySelector('#qty').textContent = qty; m.el.querySelector('#ptotal').textContent = money(price() * qty, st.cur); };
  m.el.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { qty = Math.max(1, qty + (b.dataset.q === '+' ? 1 : -1)); refresh(); });
  m.el.querySelectorAll('[data-g]').forEach(c => c.onclick = () => {
    const g = gs.find(x => x.id === c.dataset.g);
    if (g.kind === 'single') {
      m.el.querySelectorAll(`[data-g="${g.id}"]`).forEach(x => x.classList.remove('on'));
      chosen[g.id] = { id: c.dataset.i, price: +c.dataset.p, name: c.textContent.trim() };
      c.classList.add('on');
    } else {
      if (chosen[g.id + c.dataset.i]) { delete chosen[g.id + c.dataset.i]; c.classList.remove('on'); }
      else { chosen[g.id + c.dataset.i] = { id: c.dataset.i, price: +c.dataset.p, name: c.textContent.trim() }; c.classList.add('on'); }
    }
    refresh();
  });
  m.el.querySelector('[data-x2]').onclick = m.close;
  m.el.querySelector('[data-add]').onclick = () => {
    const missing = gs.find(g => g.is_required && !Object.keys(chosen).some(k => k === g.id || k.startsWith(g.id)));
    if (missing) return L.toast(tr('اختار ' + pick(missing, 'name'), 'Choose ' + pick(missing, 'name')), 'bad');
    st.cart.push({ product_id: p.id, name: pick(p, 'name'), qty, price: price(), options: Object.values(chosen).map(o => o.id), option_names: Object.values(chosen).map(o => o.name) });
    m.close(); L.toast(tr('تمت الإضافة', 'Added')); render();
  };
  refresh();
}

function openCart() {
  const total = cartTotal();
  const s = st.data.restaurant.settings || {};
  const fee = Number(s.delivery?.fee || 0);
  const taxRate = Number(s.tax_rate || 0);
  const body = `<div class="stack" style="gap:14px">
    ${st.cart.map((i, idx) => `<div class="line-item">
      <div class="grow"><div class="cell-main">${esc(i.name)}</div>
        ${i.option_names.length ? `<div class="cell-sub">${esc(i.option_names.join(' · '))}</div>` : ''}</div>
      <div class="qty"><button data-m="${idx}">−</button><span>${i.qty}</span><button data-p="${idx}">+</button></div>
      <b class="num" style="width:80px;text-align:end">${money(i.price * i.qty, st.cur)}</b></div>`).join('')}
    <div class="f2">
      <div class="field"><label>${tr('نوع الطلب', 'Order type')}</label>
        <select id="otype">
          ${s.order_modes?.dine_in !== false ? `<option value="dine_in">${tr('صالة', 'Dine-in')}</option>` : ''}
          ${s.order_modes?.takeaway !== false ? `<option value="takeaway">${tr('تيك أواي', 'Takeaway')}</option>` : ''}
          ${s.order_modes?.delivery ? `<option value="delivery">${tr('دليفري', 'Delivery')}</option>` : ''}
        </select></div>
      <div class="field"><label>${tr('الاسم', 'Name')}</label><input id="oname" placeholder="${tr('اسمك', 'Your name')}"></div>
      <div class="field"><label>${tr('الموبايل', 'Phone')}</label><input id="ophone" placeholder="01xxxxxxxxx"></div>
      <div class="field"><label>${tr('كود خصم', 'Promo code')}</label><input id="ocode" placeholder="LUNCH15"></div>
    </div>
    <div class="f2" id="odeliv" style="display:${(s.order_modes?.delivery && (st.lastType === 'delivery')) ? 'grid' : 'none'}">
      <div class="field"><label>${tr('عنوان التوصيل (الشارع ورقم العمارة)', 'Delivery address (street and building)')}</label><input id="oaddr" placeholder="${tr('مثال: ١٢ شارع ٩، المعادي، الدور ٣', 'e.g. 12 Street 9, Maadi, floor 3')}"></div>
      <div class="field"><label>${tr('علامة مميزة قريبة', 'Nearest landmark')}</label><input id="olmk" placeholder="${tr('مثال: جنب صيدلية العزبي', 'e.g. next to the pharmacy')}"></div>
    </div>
    <div class="field"><label>${tr('ملاحظات', 'Notes')}</label><textarea id="onotes" placeholder="${tr('أي ملاحظات للمطبخ', 'Anything for the kitchen')}"></textarea></div>
    <div class="stack" style="gap:6px">
      <div class="spread small"><span class="muted">${tr('الإجمالي', 'Subtotal')}</span><b class="num">${money(total, st.cur)}</b></div>
      <div class="spread small"><span class="muted">${tr('ضريبة', 'Tax')} ${taxRate}%</span><b class="num">${money(total * taxRate / 100, st.cur)}</b></div>
      <div class="spread"><span>${tr('الإجمالي النهائي', 'Total')}</span><b class="num" style="font-size:18px">${money(total * (1 + taxRate / 100), st.cur)}</b></div>
    </div></div>`;
  const m = L.modal({
    title: tr('طلبك', 'Your order'), body,
    footer: `<button class="btn" data-x2>${tr('رجوع', 'Back')}</button>
      <button class="btn primary" data-send>${ic('check')} ${tr('تأكيد الطلب', 'Place order')}</button>`
  });
  m.el.querySelector('[data-x2]').onclick = m.close;
  {
    const sel = m.el.querySelector('#otype');
    const box = m.el.querySelector('#odeliv');
    if (sel && box) {
      sel.onchange = () => { st.lastType = sel.value; box.style.display = sel.value === 'delivery' ? 'grid' : 'none'; };
      if (sel.value === 'delivery') box.style.display = 'grid';
    }
  }
  m.el.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { st.cart[+b.dataset.p].qty++; m.close(); openCart(); });
  m.el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
    const i = +b.dataset.m; st.cart[i].qty--;
    if (st.cart[i].qty <= 0) st.cart.splice(i, 1);
    m.close(); st.cart.length ? openCart() : render();
  });
  m.el.querySelector('[data-send]').onclick = async () => {
    /* an order with no name and no phone reaches the kitchen with nobody to call,
       so a customer ordering off a link has to leave a mobile number first */
    const nameEl = m.el.querySelector('#oname');
    const phoneEl = m.el.querySelector('#ophone');
    const cName = (nameEl.value || '').trim();
    const cPhone = (phoneEl.value || '').replace(/\s+/g, '');
    const phoneOk = /^01[0125]\d{8}$/.test(cPhone);
    if (!st.table) {
      if (cName.length < 2) { L.toast(tr('اكتب اسمك الأول.', 'Write your name first.'), 'bad'); nameEl.focus(); return; }
      if (!phoneOk) { L.toast(tr('اكتب رقم موبايل صح (٠١…) عشان المطعم يوصلك.', 'Write a valid mobile number (01…) so the restaurant can reach you.'), 'bad'); phoneEl.focus(); return; }
    } else if (cPhone && !phoneOk) {
      L.toast(tr('رقم الموبايل مش مظبوط.', 'That mobile number does not look right.'), 'bad'); phoneEl.focus(); return;
    }
    const otype = m.el.querySelector('#otype').value;
    st.lastType = otype;
    let addr = null;
    if (otype === 'delivery') {
      const aEl = m.el.querySelector('#oaddr'), lEl = m.el.querySelector('#olmk');
      const a = (aEl.value || '').trim(), l = (lEl.value || '').trim();
      if (a.length < 8) { L.toast(tr('اكتب عنوان التوصيل: الشارع ورقم العمارة.', 'Write the delivery address: street and building.'), 'bad'); aEl.focus(); return; }
      if (l.length < 2) { L.toast(tr('اكتب علامة مميزة قريبة عشان الدليفري يلاقيك.', 'Add a nearby landmark so the driver finds you.'), 'bad'); lEl.focus(); return; }
      addr = a + ' — ' + l;
    }
    const payload = {
      type: otype,
      address: addr,
      table_token: st.table || undefined,
      customer: { name: cName || null, phone: cPhone || null },
      notes: m.el.querySelector('#onotes').value || null,
      offer_code: m.el.querySelector('#ocode').value || null,
      items: st.cart.map(i => ({ product_id: i.product_id, qty: i.qty, options: i.options }))
    };
    const btn = m.el.querySelector('[data-send]');
    btn.disabled = true;
    const r = await L.api.rpc('place_order', { p_slug: st.slug, p_payload: payload });
    btn.disabled = false;
    if (!r.ok || r.body?.ok === false) return L.toast(r.body?.error || t('error'), 'bad');
    st.cart = [];
    m.close();
    const gwCfg = (window.SZPay && st.data && st.data.restaurant)
      ? await window.SZPay.config('restaurant', st.data.restaurant.id) : { enabled: false };
    const payNow = gwCfg && gwCfg.enabled;
    const done = L.modal({
      title: tr('تم استلام طلبك', 'Order received'),
      body: `<div class="stack" style="align-items:center;gap:12px;text-align:center;padding:10px 0">
        <div class="avatar" style="width:64px;height:64px;border-radius:20px;background:var(--accent-soft)">${ic('check')}</div>
        <h2>${tr('طلبك في المطبخ', 'Your order is in')}</h2>
        <p class="muted">${tr('رقم الطلب', 'Order no.')} <b class="mono">#${r.body.number}</b></p>
        <p class="small muted">${tr('هيتواصلوا معاك لو محتاجين حاجة.', 'We will reach out if anything is needed.')}</p>
        ${payNow ? `<p class="small muted">${tr('تقدر تدفع دلوقتي بالكارت على صفحة المطعم.', 'You can pay now by card on the restaurant page.')}</p>` : ''}
      </div>`,
      footer: `${payNow ? `<button class="btn primary block" data-pay>${ic('card')} ${tr('ادفع أونلاين', 'Pay online')} · ${money(r.body.total, st.cur)}</button>` : ''}
        <button class="btn ${payNow ? '' : 'primary'} block" data-ok>${tr('تمام', 'Done')}</button>`
    });
    done.el.querySelector('[data-ok]').onclick = () => { done.close(); render(); };
    const payBtn = done.el.querySelector('[data-pay]');
    if (payBtn) payBtn.onclick = async () => {
      payBtn.disabled = true;
      const res = await window.SZPay.go({
        kind: 'restaurant', tenant: st.data.restaurant.id, purpose: 'order',
        ref: { order_id: r.body.order_id },
        customer: { name: cName || '', phone: cPhone || '' },
        description: tr('طلب #', 'Order #') + r.body.number,
        returnTo: L.publicSiteURL(st.slug)
      });
      payBtn.disabled = false;
      if (res && res.error) { L.toast(window.SZPay.say(res.error), 'bad'); }
    };
    render();
  };
}

function openJoin() {
  const fields = [
    { name: 'name', label: tr('الاسم', 'Name') },
    { name: 'phone', label: tr('الموبايل', 'Phone'), placeholder: '01xxxxxxxxx' },
    { name: 'birthday', label: tr('عيد الميلاد (اختياري)', 'Birthday (optional)'), type: 'date' },
    { name: 'email', label: tr('الإيميل (اختياري — نبعتلك الكارت عليه)', 'Email (optional — we send the card there)'), type: 'email', full: true }
  ];
  const m = L.modal({
    title: tr('كارت الولاء', 'Loyalty card'),
    body: `<p class="small muted" style="margin-bottom:12px">${tr('سجّل مرة واحدة واجمع نقاط مع كل طلب.', 'Register once and earn on every order.')}</p>
      <div class="f2">${L.buildForm(fields)}</div>`,
    footer: `<button class="btn" data-x2>${t('cancel')}</button><button class="btn primary" data-ok>${tr('انضم', 'Join')}</button>`
  });
  m.el.querySelector('[data-x2]').onclick = m.close;
  m.el.querySelector('[data-ok]').onclick = async () => {
    const v = L.readForm(m.body, fields);
    const r = await L.api.rpc('join_loyalty', { p_slug: st.slug, p_name: v.name, p_phone: v.phone, p_birthday: v.birthday, p_email: v.email || null });
    if (!r.ok || r.body?.ok === false) return L.toast(r.body?.error || t('error'), 'bad');
    L.api.rpc('track', { p_slug: st.slug, p_kind: 'loyalty_join', p_session: st.session });
    L.store.set('card_' + st.slug, r.body.token);
    m.close();
    location.href = L.cardURL(r.body.token);
  };
}

function openRecover() {
  const fields = [
    { name: 'phone', label: tr('رقم الموبايل اللي سجلت بيه', 'The phone you joined with'), placeholder: '01xxxxxxxxx' },
    { name: 'card_no', label: tr('رقم الكارت المطبوع على كارتك', 'Card number printed on your card'), placeholder: 'M1234567' }
  ];
  const m = L.modal({
    title: tr('استرجع كارتك', 'Get your card back'),
    body: `<p class="small muted" style="margin-bottom:12px">${tr('اكتب رقم الموبايل ورقم الكارت اللي مطبوع على كارتك (أو اللي في رسالة الانضمام) وهنجيبهولك.',
      'Enter your phone and the card number printed on your card (or in your join message) and we will bring it back.')}</p>
      <div class="f2">${L.buildForm(fields)}</div>`,
    footer: `<button class="btn" data-x2>${t('cancel')}</button><button class="btn primary" data-ok>${tr('هات الكارت', 'Find my card')}</button>`
  });
  m.el.querySelector('[data-x2]').onclick = m.close;
  m.el.querySelector('[data-ok]').onclick = async () => {
    const v = L.readForm(m.body, fields);
    const btn = m.el.querySelector('[data-ok]');
    btn.disabled = true;
    const r = await L.api.rpc('recover_card', { p_slug: st.slug, p_phone: v.phone, p_card_no: v.card_no });
    btn.disabled = false;
    if (!r.ok || !r.body?.ok) {
      const err = (r.body && r.body.error) || '';
      const msg = err === 'no_match' ? tr('الموبايل ورقم الكارت مش متطابقين. راجع الرقم، أو اعمل كارت جديد.', 'The phone and card number do not match. Check the number, or start a new card.')
        : err === 'bad_input' ? tr('اكتب رقم الموبايل ورقم الكارت', 'Enter both your phone and your card number')
        : err === 'plan_required' ? tr('كارت الولاء مش متاح في باقة المطعم الحالية', 'The card is not on this restaurant plan')
        : err === 'no_card' ? tr('مفيش كارت بالرقم ده هنا. تقدر تعمل واحد جديد في ثانية.', 'No card with that number here. You can make one in a second.')
        : err === 'bad_phone' ? tr('اكتب رقم موبايل صحيح', 'Enter a valid phone number')
        : t('error');
      return L.toast(msg, 'bad');
    }
    L.store.set('card_' + st.slug, r.body.token);
    m.close();
    location.href = L.cardURL(r.body.token);
  };
}

function openReview() {
  const fields = [
    { name: 'customer_name', label: tr('الاسم', 'Name') },
    { name: 'rating', label: tr('التقييم', 'Rating'), type: 'select', options: [5, 4, 3, 2, 1].map(n => ({ value: n, label: '★'.repeat(n) })) },
    { name: 'comment', label: tr('تعليقك', 'Your comment'), type: 'textarea' }
  ];
  const m = L.modal({
    title: tr('تقييمك', 'Your review'), body: `<div class="f2">${L.buildForm(fields, { rating: 5 })}</div>`,
    footer: `<button class="btn" data-x2>${t('cancel')}</button><button class="btn primary" data-ok>${t('save')}</button>`
  });
  m.el.querySelector('[data-x2]').onclick = m.close;
  m.el.querySelector('[data-ok]').onclick = async () => {
    const v = L.readForm(m.body, fields);
    const r = await L.api.rpc('submit_review', { p_slug: st.slug, p_name: v.customer_name, p_rating: Number(v.rating), p_comment: v.comment });
    if (!r.ok || r.body?.ok === false) return L.toast(r.body?.error || t('error'), 'bad');
    m.close(); L.toast(tr('شكراً! تقييمك هيظهر بعد المراجعة.', 'Thanks! Your review appears after approval.'));
  };
}

boot();
window.addEventListener('hashchange', boot);


/* ---------------------------------------------- order by chat or voice */
/* No AI key is configured, so orders are understood by matching dish names
   and quantities locally. If a key is added later, parseOrder() is the seam:
   call the model first, fall back to this matcher. */
const AI_KEY_CONFIGURED = false;

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const STOP_WORDS = new Set(['عايز', 'عاوز', 'اريد', 'ابغي', 'ممكن', 'لو', 'سمحت', 'فضلك', 'من', 'مع', 'كمان', 'برضه', 'بس', 'علي', 'على', 'انا', 'هات', 'هاتلي', 'اضف', 'ضيف', 'اطلب', 'طلب', 'الطلب', 'ده', 'دي', 'please', 'want', 'would', 'like', 'add', 'order', 'some', 'and', 'the', 'for', 'me', 'can', 'you', 'give', 'i']);
const NUM_WORDS = { 'واحد': 1, 'اتنين': 2, 'اثنين': 2, 'تلاته': 3, 'ثلاثه': 3, 'اربعه': 4, 'خمسه': 5, 'سته': 6, 'سبعه': 7, 'تمنيه': 8, 'تسعه': 9, 'عشره': 10 };

function normAr(str) {
  return String(str || '').toLowerCase()
    .replace(/[\u064B-\u0652]/g, '')
    .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, d => String(AR_DIGITS.indexOf(d)))
    .replace(/[^\w\s\u0600-\u06FF]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

function parseOrder(text, prods) {
  const t = normAr(text);
  const found = [];
  (prods || []).forEach(p => {
    const full = normAr(pick(p, 'name'));
    if (!full) return;
    const short = full.split(' ').slice(0, 2).join(' ');
    let at = t.indexOf(full);
    if (at < 0 && short.length > 3) at = t.indexOf(short);
    if (at < 0) return;
    const before = t.slice(Math.max(0, at - 16), at).trim();
    let qty = 1;
    const digits = before.match(/(\d+)\s*$/);
    if (digits) qty = Math.max(1, Math.min(20, Number(digits[1])));
    else {
      const last = before.split(' ').pop();
      if (NUM_WORDS[last]) qty = NUM_WORDS[last];
    }
    found.push({ p, qty });
  });
  /* one line per dish, quantities summed if mentioned twice */
  const byId = new Map();
  found.forEach(f => {
    const cur = byId.get(f.p.id);
    if (cur) cur.qty += f.qty; else byId.set(f.p.id, { p: f.p, qty: f.qty });
  });
  /* whatever is left over is something the customer asked for that we do not have */
  let rest = ' ' + t + ' ';
  found.forEach(f => {
    const full = normAr(pick(f.p, 'name'));
    const short = full.split(' ').slice(0, 2).join(' ');
    [full, short].forEach(form => {
      if (form && form.length > 3) rest = rest.split(form).join(' ');
    });
  });
  const missing = rest.split(/\s+/)
    .map(w => (w.length > 3 && w[0] === 'و' ? w.slice(1) : w))
    .filter(w => w && w.length > 2 && !STOP_WORDS.has(w) && !/^\d+$/.test(w))
    .slice(0, 4);
  return { items: [...byId.values()], missing };
}

function openTalk(prods) {
  const m = L.modal({
    title: tr('اطلب بالكلام أو بالشات', 'Order by voice or chat'),
    body: `<div class="talk">
      <div class="talk-log" id="talkLog"><div class="talk-msg bot">${tr('اكتب أو اتكلم: مثلاً "عايز ٢ كباب وكولا".', 'Type or speak, e.g. "two kebab and a cola".')}</div></div>
      <div class="talk-row">
        <input id="talkIn" placeholder="${tr('طلبك…', 'Your order…')}" autocomplete="off">
        <button class="btn primary" id="talkSend">${ic('plus')}</button>
        <button class="btn" id="talkMic" title="${tr('اتكلم', 'Speak')}">${ic('bell')}</button>
      </div>
    </div>`,
    footer: `<button class="btn" data-x3>${tr('إلغاء', 'Cancel')}</button><button class="btn primary" data-x4>${tr('روح للسلة', 'Go to cart')}</button>`
  });
  const log = m.el.querySelector('#talkLog');
  const input = m.el.querySelector('#talkIn');
  const say = (text, who) => {
    const d = document.createElement('div');
    d.className = 'talk-msg ' + (who || 'bot');
    d.textContent = text;
    log.appendChild(d);
    log.scrollTop = log.scrollHeight;
  };
  const handle = text => {
    if (!text || !text.trim()) return;
    say(text, 'me');
    const parsed = parseOrder(text, prods);
    const hits = parsed.items || [];
    const missing = parsed.missing || [];
    if (!hits.length) {
      const guess = (prods || []).slice(0, 3).map(p => pick(p, 'name')).join('، ');
      say(tr('مش لاقي الأصناف دي في المنيو. جرّب اسم الطبق زي ما هو مكتوب، مثلاً: ' + guess, 'I could not find those on the menu. Try a dish name as written, e.g. ' + guess));
      return;
    }
    hits.forEach(h => {
      const line = st.cart.find(i => i.product_id === h.p.id && !(i.options || []).length);
      if (line) line.qty += h.qty;
      else st.cart.push({ product_id: h.p.id, name: pick(h.p, 'name'), qty: h.qty, price: h.p.compare_price || h.p.price, options: [], option_names: [] });
    });
    say(hits.map(h => `${h.qty} × ${pick(h.p, 'name')} — ${money((h.p.compare_price || h.p.price) * h.qty, st.cur)}`).join('\n') +
      '\n' + tr('ضفتهم لطلبك.', 'Added to your order.'), 'ok');
    if (missing.length) {
      say(tr('مش لاقي: ' + missing.join('، ') + '. مش موجود في المنيو، فمضفتوش.', 'Not found: ' + missing.join(', ') + '. Not on the menu, so I did not add it.'), 'warn');
    }
    render();
  };
  m.el.querySelector('#talkSend').onclick = () => { const v = input.value; input.value = ''; handle(v); input.focus(); };
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { const v = input.value; input.value = ''; handle(v); } });
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const mic = m.el.querySelector('#talkMic');
  if (!SR) { mic.disabled = true; mic.title = tr('المتصفح ده مش بيدعم الكلام', 'This browser has no speech recognition'); }
  else mic.onclick = () => {
    const rec = new SR();
    rec.lang = st.lang === 'ar' ? 'ar-EG' : 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    mic.classList.add('rec');
    rec.onresult = ev => { const txt = ev.results[0][0].transcript; handle(txt); };
    rec.onerror = () => say(tr('مش سامع، جرّب تاني أو اكتب.', 'Did not catch that, try again or type.'));
    rec.onend = () => mic.classList.remove('rec');
    rec.start();
  };
  m.el.querySelector('[data-x3]').onclick = m.close;
  m.el.querySelector('[data-x4]').onclick = () => { m.close(); st.cart.length ? openCart() : render(); };
  setTimeout(() => input.focus(), 200);
}

