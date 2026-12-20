/* =========================================================================
   Sahlahaly Menu — NFC tap page
   One link per sticker: tap.html?r=<slug>&s=<sticker-code>
   Layout mirrors the reference pass page: cover, round logo, name, stamps,
   QR button, action rows, socials, wordmark.
   ========================================================================= */

const CFG = {
  url: 'https://jnyyjbezwmmliosktxsa.supabase.co',
  key: 'sb_publishable_CmWy0qDoU250H_OjFwJJjw_uMQDqF6J',
  schema: 'menu'
};

/* --------------------------------------------------------------- helpers */
const qp = new URLSearchParams(location.search);
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tr = (ar, en) => (state.lang === 'ar' ? ar : en);

async function rpc(fn, args = {}) {
  try {
    const r = await fetch(`${CFG.url}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: CFG.key, Authorization: 'Bearer ' + CFG.key, 'Content-Type': 'application/json', 'Content-Profile': CFG.schema },
      body: JSON.stringify(args)
    });
    return { ok: r.ok, status: r.status, body: await r.json().catch(() => null) };
  } catch { return { ok: false, body: null }; }
}

const LS = {
  get(k, d) { try { const v = localStorage.getItem('shm:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('shm:' + k, JSON.stringify(v)); } catch {} }
};

function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('show'), 2400);
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast(tr('اتنسخ', 'Copied')); return true; } catch {}
  try {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove();
    toast(ok ? tr('اتنسخ', 'Copied') : text); return ok;
  } catch { return false; }
}

/* ------------------------------------------------------------------ icons */
const I = {
  qr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><path d="M14 14h3v3h-3zM20 14v.01M20 20v.01M14 20v.01M17 20v.01M20 17v.01"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="3" width="16" height="18" rx="3" fill="#f59a23"/><path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/></svg>',
  wifi: '<svg viewBox="0 0 24 24" fill="none" stroke="#1fae62" stroke-width="2" stroke-linecap="round"><path d="M2.5 8.6a15 15 0 0 1 19 0"/><path d="M5.6 12.3a10.4 10.4 0 0 1 12.8 0"/><path d="M8.7 16a6 6 0 0 1 6.6 0"/><circle cx="12" cy="19.4" r="1.3" fill="#1fae62" stroke="none"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="#4f6bff"><rect x="3" y="6" width="18" height="14" rx="3.4"/><path d="M3 8.4 12 13l9-4.6" stroke="#fff" stroke-width="1.6" fill="none" stroke-linejoin="round"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="#00a69a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 3h3l1.5 4-2 1.5a12 12 0 0 0 6.5 6.5L17 13l4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 5.2 2 2 0 0 1 6.5 3z"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="#e24242" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20.4 4.9 13a4.6 4.6 0 0 1 6.5-6.5l.6.6.6-.6A4.6 4.6 0 0 1 19.1 13z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="m12 2.6 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z"/></svg>',
  ig: '<svg viewBox="0 0 24 24"><defs><linearGradient id="igg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#fdc468"/><stop offset=".5" stop-color="#df4996"/><stop offset="1" stop-color="#5b4ee5"/></linearGradient></defs><rect x="2.6" y="2.6" width="18.8" height="18.8" rx="5.4" fill="url(#igg)"/><circle cx="12" cy="12" r="4.1" fill="none" stroke="#fff" stroke-width="1.9"/><circle cx="17.4" cy="6.6" r="1.25" fill="#fff"/></svg>',
  tt: '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="6" fill="#111"/><path d="M15.6 6.2h-1.9v8.3a2 2 0 1 1-1.6-1.96V10.6a4 4 0 1 0 3.6 3.98V9.2a4.2 4.2 0 0 0 2.5.82V8.1a2.3 2.3 0 0 1-2.6-1.9z" fill="#fff"/></svg>',
  fb: '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="6" fill="#1877f2"/><path d="M13.6 20v-6.2h2.1l.35-2.5h-2.45V9.7c0-.72.24-1.2 1.28-1.2h1.27V6.26c-.6-.08-1.3-.14-2-.14-1.98 0-3.3 1.2-3.3 3.4v1.78H8.7v2.5h2.15V20z" fill="#fff"/></svg>',
  google: '<svg viewBox="0 0 48 48"><path fill="#4285F4" d="M45.1 24.5c0-1.6-.1-2.8-.4-4.1H24v7.5h12c-.2 2-1.5 5-4.4 7l6.7 5.2c4-3.7 6.8-9.1 6.8-15.6z"/><path fill="#34A853" d="M24 46c6 0 11-2 14.6-5.4l-6.9-5.4c-1.9 1.3-4.4 2.2-7.7 2.2-5.9 0-10.9-3.9-12.7-9.2l-7.1 5.5C7.8 41 15.3 46 24 46z"/><path fill="#FBBC05" d="M11.3 28.2A13.6 13.6 0 0 1 10.6 24c0-1.5.3-2.9.7-4.2l-7.1-5.5A22 22 0 0 0 2 24c0 3.5.8 6.9 2.2 9.7z"/><path fill="#EA4335" d="M24 10.6c4.2 0 7 1.8 8.6 3.3l6.1-6C35 4.3 30 2 24 2 15.3 2 7.8 7 4.2 14.3l7.1 5.5C13.1 14.5 18.1 10.6 24 10.6z"/></svg>',
  gpay: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21.6 12.2c0-.6-.05-1.2-.16-1.75H12v3.3h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.75 3-4.3 3-7.05z"/><path d="M12 22c2.7 0 4.95-.9 6.6-2.4l-3.2-2.5c-.9.6-2.05.95-3.4.95-2.6 0-4.8-1.75-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z" opacity=".85"/><path d="M6.4 13.95a6 6 0 0 1 0-3.9V7.45H3.1a10 10 0 0 0 0 9.1z" opacity=".7"/><path d="M12 6c1.47 0 2.8.5 3.85 1.5l2.85-2.85A10 10 0 0 0 3.1 7.45l3.3 2.6C7.2 7.75 9.4 6 12 6z" opacity=".9"/></svg>'
};

/* ------------------------------------------------------------------ state */
const state = {
  lang: qp.get('lang') || LS.get('site_lang', 'ar'),
  slug: qp.get('r') || '',
  sticker: qp.get('s') || '',
  table: qp.get('t') || '',
  demo: qp.get('demo') === '1',
  site: null, rest: null, tap: {}, card: null, token: null
};

function demoConfig(site) {
  return {
    enabled: true,
    google_review: site.restaurant.maps_url || 'https://maps.google.com',
    wifi: { ssid: 'ElNakhla_Guest', pass: 'nakhla2027' },
    feedback: true,
    stickers: [
      { code: 'st-1', label: 'ترابيزة 1' }, { code: 'st-2', label: 'ترابيزة 2' }, { code: 'st-3', label: 'ترابيزة 3' },
      { code: 'st-4', label: 'الكاشير' }, { code: 'st-5', label: 'الشباك' }
    ]
  };
}

/* ---------------------------------------------------------------- routing */
function baseDir() {
  const canon = /(^|\.)sahlahaly\.com$/i.test(location.hostname);
  return canon ? 'https://sahlahaly.com/menu/' : location.origin + location.pathname.replace(/[^/]*$/, '');
}

function menuURL() {
  const canon = /(^|\.)sahlahaly\.com$/i.test(location.hostname);
  const custom = state.tap.menu_url;
  if (custom) return custom;
  const base = canon ? `/menu/${encodeURIComponent(state.slug)}` : `./site.html#/r/${encodeURIComponent(state.slug)}`;
  const tbl = state.tap.table || state.table;
  return tbl ? `${base}?t=${encodeURIComponent(tbl)}` : base;
}
const cardURL = token => `./card.html#/c/${encodeURIComponent(token || '')}`;

function socialURL(kind, value) {
  const v = String(value || '').trim();
  if (!v) return '';
  if (/^https?:\/\//i.test(v)) return v;
  const h = v.replace(/^@/, '');
  return kind === 'instagram' ? `https://instagram.com/${h}` : kind === 'tiktok' ? `https://tiktok.com/@${h}` : `https://facebook.com/${h}`;
}

const stickerLabel = () => ((state.tap.stickers || []).find(x => x.code === state.sticker) || {}).label || '';

/* ------------------------------------------------------------------- boot */
async function boot() {
  document.documentElement.lang = state.lang;
  document.documentElement.dir = state.lang === 'ar' ? 'rtl' : 'ltr';
  $('#langBtn').textContent = state.lang === 'ar' ? 'English' : 'العربية';

  if (!state.slug) return dead(tr('الرابط ناقص', 'This link is incomplete'),
    tr('افتح الصفحة من الاستيكر اللي على الترابيزة.', 'Open it from the sticker on the table.'));

  const r = await rpc('public_site', { p_slug: state.slug });
  if (!r.ok || !r.body || r.body.ok === false || !r.body.restaurant) {
    return dead(tr('المطعم مش موجود', 'Restaurant not found'), tr('اتأكد من اللينك أو كلّم المطعم.', 'Check the link or ask the restaurant.'));
  }
  state.site = r.body;
  state.rest = r.body.restaurant;
  state.tap = state.demo ? demoConfig(state.site) : ((state.rest.settings || {}).tap || {});
  if (state.table) state.tap.table = state.table;

  document.title = `${state.rest.name_ar || state.rest.name_en || ''} — ${tr('اطلب وقيّم', 'Order & review')}`;
  const tc = document.querySelector('meta[name="theme-color"]');
  if (tc) tc.setAttribute('content', '#ffffff');

  state.token = state.demo ? (qp.get('card') === '1' ? 'demo-card' : null) : LS.get('card_' + state.slug, null);
  if (state.token) await loadCard();

  render();
  logTap();

  const o = qp.get('open');
  if (o === 'qr') openQr();
  else if (o === 'feedback') openFeedback();
  else if (o === 'wifi') openWifi();
  else if (o === 'join') openJoin();
  else if (o === 'menu') openMenu();
  else if (o === 'wallet') openWallet();
}

async function loadCard() {
  if (state.demo) { state.card = { name: 'ماتيو', points: 120, stamps: 3, token: 'demo-card', membership_no: 'C0041820' }; return; }
  const r = await rpc('card_by_token', { p_token: state.token });
  if (r.ok && r.body && r.body.ok) {
    state.card = { name: r.body.customer.name, points: r.body.customer.points, stamps: r.body.customer.stamps, token: r.body.card.token, membership_no: r.body.customer.membership_no };
  } else { state.token = null; state.card = null; }
}

function logTap() {
  if (state.demo) return;
  const key = 'tap:' + state.slug + ':' + (state.sticker || 'direct');
  try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch {}
  let sid = null;
  try { sid = sessionStorage.getItem('tap:sid') || (sessionStorage.setItem('tap:sid', Math.random().toString(36).slice(2, 10)), sessionStorage.getItem('tap:sid')); } catch {}
  rpc('track', {
    p_slug: state.slug, p_kind: 'qr_scan', p_entity: state.sticker || 'direct', p_session: sid,
    p_meta: { page: 'tap', label: stickerLabel() || null, table: state.tap.table || null, v: 1 }
  });
}

/* ----------------------------------------------------------------- render */
function render() {
  const rest = state.rest, loy = state.site.loyalty || {}, goal = loy.stamp_goal || 8;
  const stamps = state.card ? (state.card.stamps || 0) : 0;
  const name = state.lang === 'ar' ? (rest.name_ar || rest.name_en) : (rest.name_en || rest.name_ar);
  const tagline = state.lang === 'ar' ? (rest.tagline_ar || rest.tagline_en || '') : (rest.tagline_en || rest.tagline_ar || '');
  const cover = rest.cover_url || rest.logo_url || '';
  const reward = state.lang === 'ar' ? (loy.stamp_reward_ar || loy.stamp_reward_en) : (loy.stamp_reward_en || loy.stamp_reward_ar);
  const line = state.card
    ? tr(`${stamps} / ${goal} أختام على ${reward || 'هدية من المطعم'}`, `${stamps} / ${goal} stamps towards ${reward || 'a treat'}`)
    : tr(`${goal} أختام على ${reward || 'هدية من المطعم'}`, `${goal} stamps towards ${reward || 'a treat'}`);

  $('#heroImg').innerHTML = `${cover ? `<img id="coverImg" src="${esc(cover)}" alt="">` : ''}`;
  const logo = $('#logo');
  logo.hidden = false;
  logo.innerHTML = rest.logo_url ? `<img src="${esc(rest.logo_url)}" alt="">` : esc((name || 'S').trim().charAt(0));

  $('#head').innerHTML = `<h1>${esc(name)}</h1>${tagline ? `<p>${esc(tagline)}</p>` : ''}`;

  $('#stamps').innerHTML = `
    <div class="sline"><span class="heart">${I.heart}</span><span class="txt">${esc(line)}</span></div>
    <div class="dots">${Array.from({ length: Math.min(goal, 12) }).map((_, i) => `<i class="${i < stamps ? 'on' : ''}"></i>`).join('')}</div>`;

  const cta = $('#qrCta');
  cta.hidden = false;
  cta.innerHTML = `${I.qr}<span>${state.card ? tr('اعرض كود الكارت', 'Show my QR code') : tr('اعمل كارت المطعم', 'Get my loyalty card')}</span>`;
  cta.onclick = () => state.card ? openQr() : openJoin();

  $('#list').innerHTML = rows();
  $('#list').querySelectorAll('[data-k]').forEach(b => { b.onclick = () => onRow(b.dataset.k); });

  const socials = [];
  if (rest.instagram) socials.push(`<a href="${esc(socialURL('instagram', rest.instagram))}" target="_blank" rel="noopener" aria-label="Instagram">${I.ig}</a>`);
  if (rest.tiktok) socials.push(`<a href="${esc(socialURL('tiktok', rest.tiktok))}" target="_blank" rel="noopener" aria-label="TikTok">${I.tt}</a>`);
  if (rest.facebook) socials.push(`<a href="${esc(socialURL('facebook', rest.facebook))}" target="_blank" rel="noopener" aria-label="Facebook">${I.fb}</a>`);
  $('#socials').innerHTML = socials.join('');
  $('#socials').hidden = !socials.length;

  $('#wordmark').innerHTML = `${I.heart}<span>${tr('من', 'by')}</span> <b>Sahlahaly</b>`;
  $('#langBtn').onclick = () => {
    state.lang = state.lang === 'ar' ? 'en' : 'ar';
    LS.set('site_lang', state.lang);
    document.documentElement.lang = state.lang;
    document.documentElement.dir = state.lang === 'ar' ? 'rtl' : 'ltr';
    $('#langBtn').textContent = state.lang === 'ar' ? 'English' : 'العربية';
    render();
  };
}

function row(k, icon, label, sub) {
  return `<button class="row" type="button" data-k="${k}">
    <span class="ic">${icon}</span>
    <span class="lab">${esc(label)}${sub ? `<span class="sub">${sub}</span>` : ''}</span>
  </button>`;
}

function rows() {
  const t = state.tap, rest = state.rest, out = [];
  out.push(row('menu', I.menu, tr('المنيو', 'View Menu')));
  if (t.google_review) out.push(row('google', I.google, tr('قيّمنا على جوجل', 'Leave a Google Review')));
  if (t.feedback !== false) out.push(row('feedback', I.chat, tr('صندوق الاقتراحات', 'Suggestion Box')));
  if (t.wifi && t.wifi.ssid && t.wifi_on !== false) out.push(row('wifi', I.wifi, tr('اتصل بالواي فاي', 'Connect to Wi-Fi')));
  if (rest.phone) out.push(row('call', I.phone, tr('كلّم المطعم', 'Call the restaurant')));
  if (rest.maps_url) out.push(row('map', I.pin, tr('مكان المطعم', 'Find us')));
  return out.join('');
}

function onRow(k) {
  if (k === 'menu') return openMenu();
  if (k === 'google') return openGoogle();
  if (k === 'feedback') return openFeedback();
  if (k === 'wifi') return openWifi();
  if (k === 'call') return location.href = 'tel:' + String(state.rest.phone).replace(/[^\d+]/g, '');
  if (k === 'map') return window.open(state.rest.maps_url, '_blank', 'noopener');
}

/* ----------------------------------------------------------------- sheets */
function openMenu() {
  sheet({
    title: tr('المنيو', 'The menu'),
    sub: stickerLabel() ? tr(`طلبك هيتحسب على ${stickerLabel()}`, `Your order goes to ${stickerLabel()}`) : '',
    body: `<div class="menu-open">
      <div class="menu-preview"><div class="banner"></div>
        <div class="txt"><b>${esc(state.lang === 'ar' ? state.rest.name_ar : state.rest.name_en)}</b>
        <p>${tr('المنيو بيفتح في صفحة المطعم، وطلبك بيوصل المطبخ على طول.', 'Opens the restaurant menu; your order lands in the kitchen.')}</p></div></div>
      <button class="btn primary" id="goMenu" type="button">${I.menu} ${tr('افتح المنيو', 'Open the menu')}</button>
    </div>`
  });
  $('#goMenu').onclick = () => { location.href = menuURL(); };
}

function openGoogle() {
  sheet({
    title: tr('تقييم على جوجل', 'Google review'),
    sub: tr('هتفتح صفحة المطعم على جوجل ماب.', 'Opens the restaurant on Google Maps.'),
    body: `<div class="done">
        <span class="tick" style="background:#eef3fe;color:#4285F4"><span style="width:26px;height:26px;display:grid">${I.google}</span></span>
        <b>${tr('دقيقة من وقتك بتفرق', 'A minute of yours goes a long way')}</b>
        <p>${tr('قول رأيك بصراحة — الناس بتقرا التقييمات قبل ما تيجي.', 'Be honest — people read reviews before they come.')}</p>
      </div>
      <div class="sheet-actions">
        <button class="btn primary" id="gGo" type="button">${tr('افتح جوجل', 'Open Google')}</button>
        <button class="btn ghost" id="gCancel" type="button">${tr('مش دلوقتي', 'Not now')}</button>
      </div>`
  });
  $('#gCancel').onclick = closeSheet;
  $('#gGo').onclick = () => { window.open(state.tap.google_review, '_blank', 'noopener'); closeSheet(); };
}

function openWifi() {
  const w = state.tap.wifi || {};
  sheet({
    title: tr('الواي فاي', 'Wi-Fi'),
    sub: tr('الشبكة والباسورد.', 'Network and password.'),
    body: `<div class="wifi-card">
        <div class="wifi-line"><span class="k">${tr('الشبكة', 'Network')}</span><span class="v">${esc(w.ssid || '')}</span></div>
        <div class="wifi-line"><span class="k">${tr('الباسورد', 'Password')}</span><span class="v">${esc(w.pass || '')}</span>
          <button type="button" id="copyPass">${tr('انسخ', 'Copy')}</button></div>
      </div>
      <p class="hint">${tr('لو مش لاقي الشبكة: الإعدادات ← واي فاي ← اختار الشبكة دي.', 'If you cannot see it: Settings → Wi-Fi → pick the network.')}</p>`
  });
  $('#copyPass').onclick = () => copyText(w.pass || '');
}

function openFeedback() {
  sheet({
    title: tr('صندوق الاقتراحات', 'Honest feedback'),
    sub: tr('اتكلم براحتك — الرسالة بتوصل من غير اسم.', 'Speak freely — it reaches us without your name.'),
    body: `<div class="stars" id="stars">${Array.from({ length: 5 }).map((_, i) => `<button type="button" data-v="${i + 1}" aria-label="${i + 1}">${I.star}</button>`).join('')}</div>
      <div class="field" style="margin-block-start:6px">
        <label for="fbText">${tr('قولنا إيه اللي عجبك أو إيه اللي نصلحه', 'What did you love, or what should we fix?')}</label>
        <textarea id="fbText" placeholder="${tr('مثال: الأكل جامد بس الانتظار كان طويل…', 'e.g. Food was great, the wait was long…')}"></textarea>
      </div>
      <p class="err" id="fbErr" hidden></p>
      <div class="sheet-actions">
        <button class="btn primary" id="fbSend" type="button">${tr('ابعت', 'Send')}</button>
        <button class="btn ghost" id="fbCancel" type="button">${tr('إلغاء', 'Cancel')}</button>
      </div>`
  });
  let rating = 0;
  const stars = $('#stars');
  stars.querySelectorAll('button').forEach(b => {
    b.onclick = () => {
      rating = Number(b.dataset.v);
      stars.querySelectorAll('button').forEach(x => x.classList.toggle('on', Number(x.dataset.v) <= rating));
    };
  });
  $('#fbCancel').onclick = closeSheet;
  $('#fbSend').onclick = async () => {
    const text = $('#fbText').value.trim(), err = $('#fbErr');
    if (!rating) { err.hidden = false; err.textContent = tr('اختار تقييم من النجوم الأول', 'Pick a star rating first'); return; }
    if (text.length < 3) { err.hidden = false; err.textContent = tr('اكتب سطر واحد على الأقل', 'Write at least one line'); return; }
    const btn = $('#fbSend'); btn.disabled = true; btn.textContent = tr('بيبعت…', 'Sending…');
    const r = state.demo ? { ok: true, body: { ok: true } }
      : await rpc('submit_review', { p_slug: state.slug, p_name: tr('زائر', 'Guest'), p_rating: rating, p_comment: text });
    if (!r.ok || !r.body || r.body.ok === false) {
      btn.disabled = false; btn.textContent = tr('ابعت', 'Send');
      err.hidden = false; err.textContent = tr('مش قادرين نبعت دلوقتي، جرّب تاني', 'Could not send right now, try again');
      return;
    }
    sheet({ title: tr('وصلت', 'Sent'), sub: '', body: `<div class="done"><span class="tick">${I.check}</span>
      <b>${tr('شكرًا على وقتك', 'Thanks for taking the time')}</b>
      <p>${tr('المطعم هيقرا رسالتك.', 'The restaurant will read it.')}</p>
      <button class="btn primary" id="fbDone" type="button" style="margin-block-start:6px;min-width:150px">${tr('تمام', 'Done')}</button></div>` });
    $('#fbDone').onclick = closeSheet;
  };
}

function openJoin() {
  sheet({
    title: tr('كارت المطعم', 'Loyalty card'),
    sub: tr('اسمك ورقم موبايلك وبس — النقاط بتتجمع لوحدها.', 'Just your name and phone.'),
    body: `<div class="field"><label for="jName">${tr('الاسم', 'Name')}</label><input id="jName" autocomplete="name" placeholder="${tr('اسمك', 'Your name')}"></div>
      <div class="field"><label for="jPhone">${tr('رقم الموبايل', 'Phone')}</label><input id="jPhone" inputmode="tel" autocomplete="tel" placeholder="01xxxxxxxxx"></div>
      <div class="field"><label for="jEmail">${tr('الإيميل (اختياري)', 'Email (optional)')}</label><input id="jEmail" inputmode="email" autocomplete="email" placeholder="you@email.com"></div>
      <div class="field"><label for="jBday">${tr('عيد ميلادك (اختياري)', 'Birthday (optional)')}</label><input id="jBday" type="date"></div>
      <p class="err" id="jErr" hidden></p>
      <p class="hint">${tr('بالضغط على «اعمل الكارت» بتوافق إن المطعم يحفظ اسمك ورقمك لنظام النقاط.', 'By continuing you agree the restaurant keeps your name and number for its points system.')}</p>
      <div class="sheet-actions"><button class="btn primary" id="jGo" type="button">${tr('اعمل الكارت', 'Get my card')}</button></div>`
  });
  $('#jGo').onclick = async () => {
    const name = $('#jName').value.trim(), phone = $('#jPhone').value.trim(), bday = $('#jBday').value || null;
    const email = ($('#jEmail').value || '').trim() || null;
    const err = $('#jErr');
    if (name.length < 2) { err.hidden = false; err.textContent = tr('اكتب اسمك', 'Enter your name'); return; }
    if (phone.replace(/\D/g, '').length < 8) { err.hidden = false; err.textContent = tr('رقم الموبايل مش مظبوط', 'That phone number looks off'); return; }
    const btn = $('#jGo'); btn.disabled = true; btn.textContent = tr('بنجهز كارتك…', 'Making your card…');
    if (state.demo) { state.token = 'demo-card'; state.card = { name, points: 0, stamps: 0, token: 'demo-card', membership_no: 'C0000001' }; closeSheet(); render(); return openQr(); }
    /* p_email keeps the call on the 5-arg overload; without it Postgres reports an ambiguous function */
    const r = await rpc('join_loyalty', { p_slug: state.slug, p_name: name, p_phone: phone, p_birthday: bday, p_email: email });
    if (!r.ok || !r.body || r.body.ok === false) {
      btn.disabled = false; btn.textContent = tr('اعمل الكارت', 'Get my card');
      err.hidden = false;
      err.textContent = (r.body && r.body.error === 'loyalty_off')
        ? tr('المطعم مش مفعّل الكارت دلوقتي', 'The card is off at this restaurant right now')
        : tr('مش قادرين نعمل الكارت، جرّب تاني', 'Could not make the card, try again');
      return;
    }
    state.token = r.body.token;
    LS.set('card_' + state.slug, state.token);
    await loadCard();
    closeSheet(); render(); openQr();
  };
}

function openQr() {
  const c = state.card || {}, loy = state.site.loyalty || {}, goal = loy.stamp_goal || 8;
  sheet({
    title: tr('كود الكارت', 'Your card code'),
    sub: tr('خلي الكاشير يمسح الكود عشان يحسب نقاطك.', 'Staff scan this to add your points.'),
    body: `<div class="pass-mini">
        <div><div class="b">${esc(state.lang === 'ar' ? state.rest.name_ar : state.rest.name_en)}</div><div class="n">${esc(c.name || '')}</div></div>
        <div class="v"><b>${c.points || 0}</b><span>${tr('نقطة', 'points')}</span></div>
        <div class="v"><b>${c.stamps || 0}/${goal}</b><span>${tr('أختام', 'stamps')}</span></div>
      </div>
      <div class="qr-wrap"><div class="qr-box" id="qrBox"></div><div class="qr-meta">${esc(c.membership_no || '')}</div></div>
      <button class="gwallet" id="walletBtn" type="button" style="margin-block-start:14px">${I.gpay} ${tr('أضف الكارت لمحفظة جوجل', 'Add to Google Wallet')}</button>
      <div class="sheet-actions">
        <a class="btn ghost" id="qrOpen" href="${cardURL(state.token)}">${tr('افتح الكارت', 'Open my card')}</a>
        <button class="btn ghost" id="qrCopy" type="button">${tr('انسخ اللينك', 'Copy link')}</button>
      </div>`
  });
  const box = $('#qrBox');
  if (window.QRCode && box) new window.QRCode(box, { text: state.token || '', width: 196, height: 196, correctLevel: window.QRCode.CorrectLevel.M, colorDark: '#1c1c1e', colorLight: '#ffffff' });
  $('#walletBtn').onclick = () => { closeSheet(); setTimeout(openWallet, 260); };
  $('#qrCopy').onclick = () => copyText(baseDir() + cardURL(state.token).replace(/^\.\//, ''));
}

/* --------------------------------------------- wallet pass (3D + saving) */
async function walletSaveLink(token) {
  try {
    const r = await fetch(`${CFG.url}/functions/v1/wallet-pass`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CFG.key, Authorization: 'Bearer ' + CFG.key },
      body: JSON.stringify({ token })
    });
    if (!r.ok) return null;
    const j = await r.json().catch(() => null);
    return j && j.saveUrl ? j.saveUrl : null;
  } catch { return null; }
}

function openWallet() {
  const c = state.card || {}, loy = state.site.loyalty || {}, goal = loy.stamp_goal || 8;
  const rest = state.rest;
  const color = rest.primary_color || '#1c1c1e';

  sheet({ title: tr('بنبني كارتك', 'Building your pass'), sub: '', body: `<div class="building"><div class="bar"><i></i></div><p>${tr('بنجهز الكارت…', 'Building your pass…')}</p></div>` });

  setTimeout(() => {
    $('#sheetTitle').textContent = tr('كارتك جاهز', 'Your pass is ready');
    $('#sheetSub').textContent = tr('ضيفه على محفظة جوجل — يفضل معاك على الموبايل.', 'Add it to Google Wallet and keep it on your phone.');
    $('#sheetBody').innerHTML = `
      <div class="wallet-stage" id="stage">
        <div class="pass3d" id="pass3d" style="--pcolor:${esc(color)}">
          <div class="p-top">
            <span class="lg">${rest.logo_url ? `<img src="${esc(rest.logo_url)}" alt="">` : esc((rest.name_ar || 'S').charAt(0))}</span>
            <span class="nm">${esc(state.lang === 'ar' ? rest.name_ar : rest.name_en)}</span>
            <span class="st">${tr('أختام', 'STAMPS')}<b>${c.stamps || 0}/${goal}</b></span>
          </div>
          ${rest.cover_url ? `<div class="p-cover"><img src="${esc(rest.cover_url)}" alt=""></div>` : ''}
          <div class="p-body">
            <div class="rw">${esc(loy.stamp_reward_ar || tr('مكافأة', 'Reward'))} · ${goal} ${tr('أختام', 'stamps')}</div>
            <div class="p-dots">${Array.from({ length: Math.min(goal, 10) }).map((_, i) => `<i class="${i < (c.stamps || 0) ? 'on' : ''}"></i>`).join('')}</div>
            <div class="p-qr" id="pQr"></div>
            <div class="p-foot">${esc(c.name || '')} · ${esc(c.membership_no || '')}</div>
          </div>
        </div>
      </div>
      <button class="gwallet" id="gwalletBtn" type="button" style="margin-block-start:16px">${I.gpay} ${tr('أضف لمحفظة جوجل', 'Add to Google Wallet')}</button>
      <p class="hint" style="text-align:center">${tr('بيفتح على جوجل ويلت — على أندرويد أو آيفون.', 'Opens in Google Wallet — Android or iPhone.')}</p>`;

    const q = $('#pQr');
    if (window.QRCode && q) new window.QRCode(q, { text: state.token || '', width: 120, height: 120, correctLevel: window.QRCode.CorrectLevel.M, colorDark: '#1c1c1e', colorLight: '#ffffff' });

    // 3D tilt: pointer + device motion, spring back when idle
    const el = $('#pass3d'), stage = $('#stage');
    let raf = null, tx = 0, ty = 0, cx = 0, cy = 0;
    const loop = () => {
      cx += (tx - cx) * 0.12; cy += (ty - cy) * 0.12;
      el.style.transform = `rotateX(${(-cy).toFixed(2)}deg) rotateY(${cx.toFixed(2)}deg) translateZ(0)`;
      raf = (Math.abs(tx - cx) > .05 || Math.abs(ty - cy) > .05) ? requestAnimationFrame(loop) : null;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
    const move = e => {
      const r = stage.getBoundingClientRect();
      const p = e.touches ? e.touches[0] : e;
      tx = ((p.clientX - r.left) / r.width - .5) * 22;
      ty = ((p.clientY - r.top) / r.height - .5) * 16;
      kick();
    };
    stage.addEventListener('pointermove', move);
    stage.addEventListener('touchmove', move, { passive: true });
    stage.addEventListener('pointerleave', () => { tx = 0; ty = 0; kick(); });
    stage.addEventListener('touchend', () => { tx = 0; ty = 0; kick(); });
    window.addEventListener('deviceorientation', e => {
      if (e.gamma == null) return;
      tx = Math.max(-18, Math.min(18, e.gamma * .6));
      ty = Math.max(-14, Math.min(14, ((e.beta || 0) - 40) * .3));
      kick();
    }, { passive: true });

    $('#gwalletBtn').onclick = async () => {
      const btn = $('#gwalletBtn');
      btn.disabled = true;
      if (state.demo) { toast(tr('معاينة — محفظة جوجل بتشتغل على كارت حقيقي', 'Preview — Wallet works with a real card')); btn.disabled = false; return; }
      const link = await walletSaveLink(state.token);
      btn.disabled = false;
      if (!link) return toast(tr('محفظة جوجل مش متاحة دلوقتي — جرّب بعدين', 'Google Wallet is not available right now'));
      window.location.href = link;
    };
  }, 1050);
}

/* ----------------------------------------------------------------- sheets */
function sheet({ title, sub = '', body }) {
  $('#sheetTitle').textContent = title;
  $('#sheetSub').textContent = sub;
  $('#sheetBody').innerHTML = body;
  const scrim = $('#scrim'), sh = $('#sheet');
  scrim.hidden = false; sh.hidden = false;
  requestAnimationFrame(() => { scrim.classList.add('open'); sh.classList.add('open'); });
  document.body.classList.add('locked');
  $('#sheetX').onclick = closeSheet;
  scrim.onclick = closeSheet;
  sh.scrollTop = 0;
}
function closeSheet() {
  const scrim = $('#scrim'), sh = $('#sheet');
  scrim.classList.remove('open'); sh.classList.remove('open');
  document.body.classList.remove('locked');
  setTimeout(() => { scrim.hidden = true; sh.hidden = true; }, 250);
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

(function wireDrag() {
  const sh = $('#sheet');
  let start = 0, dy = 0, on = false;
  sh.addEventListener('touchstart', e => {
    if (e.target.closest('input,textarea,button,a')) return;
    if (sh.scrollTop > 0) return;
    start = e.touches[0].clientY; on = true; dy = 0; sh.style.transition = 'none';
  }, { passive: true });
  sh.addEventListener('touchmove', e => {
    if (!on) return;
    dy = e.touches[0].clientY - start;
    if (dy > 0) sh.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  sh.addEventListener('touchend', () => {
    if (!on) return;
    on = false; sh.style.transition = ''; sh.style.transform = '';
    if (dy > 90) closeSheet();
  });
})();

function dead(title, text) {
  $('#page').innerHTML = `<div class="dead"><h1>${esc(title)}</h1><p>${esc(text)}</p></div>`;
}

addEventListener('scroll', () => {
  const img = $('#coverImg'); if (!img) return;
  const y = Math.min(window.scrollY || 0, 200);
  img.style.transform = `scale(1.04) translateY(${y * 0.1}px)`;
}, { passive: true });

boot();
