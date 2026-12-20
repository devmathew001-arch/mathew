/* =========================================================================
   Sahlahaly Menu — NFC tap page settings (owner)
   Saves into menu.restaurants.settings.tap
   ========================================================================= */

const CFG = { url: 'https://jnyyjbezwmmliosktxsa.supabase.co', key: 'sb_publishable_CmWy0qDoU250H_OjFwJJjw_uMQDqF6J', schema: 'menu' };
const $ = s => document.querySelector(s);
const qp = new URLSearchParams(location.search);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const LS = {
  get(k, d) { try { const v = localStorage.getItem('shm:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('shm:' + k, JSON.stringify(v)); } catch {} }
};

let session = LS.get('session', null);
const state = { rest: null, cfg: {}, preview: qp.get('preview') === '1', counts: {} };

function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('show'), 2400);
}

async function api(path, { method = 'GET', body, prefer } = {}) {
  const headers = { apikey: CFG.key, 'Accept-Profile': CFG.schema, 'Content-Profile': CFG.schema };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (prefer) headers.Prefer = prefer;
  if (session?.access_token) headers.Authorization = 'Bearer ' + session.access_token;
  const r = await fetch(CFG.url + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!r.ok) { const e = new Error((data && (data.message || data.error)) || 'request_failed'); e.status = r.status; e.body = data; throw e; }
  return data;
}
const rpc = (fn, args = {}) => api('/rest/v1/rpc/' + fn, { method: 'POST', body: args });

async function refreshSession() {
  if (!session?.refresh_token) return null;
  try {
    const r = await fetch(`${CFG.url}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST', headers: { apikey: CFG.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: session.refresh_token })
    });
    if (!r.ok) return null;
    const j = await r.json();
    session = { ...j, user: j.user || session.user };
    LS.set('session', session);
    return session;
  } catch { return null; }
}

/* --------------------------------------------------------------- bootstrap */
async function boot() {
  if (state.preview) {
    state.rest = {
      id: 'preview', slug: 'elnakhla', name_ar: 'مطعم النخلة', logo_url: null, plan: 'premium',
      settings: {
        tap: {
          google_review: 'https://g.page/r/demo/review', wifi: { ssid: 'ElNakhla_Guest', pass: 'nakhla2027' },
          feedback: true, stickers: [1, 2, 3, 4, 5].map(n => ({ code: 'st-' + n, label: 'ترابيزة ' + n }))
        }
      }
    };
    state.counts = { 'st-1': 184, 'st-2': 141, 'st-3': 96, 'st-4': 58, 'st-5': 22 };
    return draw();
  }

  if (!session) return gate('سجّل دخول الأول عشان تعدّل صفحة المطعم.', './index.html');
  if (session.expires_at && session.expires_at * 1000 < Date.now() + 30000) await refreshSession();

  let list = null;
  try { list = await rpc('my_restaurants'); } catch (e) {}
  if (!list || !list.length) return gate('مفيش مطعم على الحساب ده.', './index.html');

  const wanted = qp.get('r');
  const pick = wanted ? list.find(x => x.slug === wanted) || list[0] : list[0];
  const rows = await api(`/rest/v1/restaurants?id=eq.${pick.restaurant_id}&select=id,slug,name_ar,logo_url,plan,settings`);
  state.rest = rows[0];
  state.cfg = ((state.rest.settings || {}).tap) || {};

  try {
    const ev = await api(`/rest/v1/events?restaurant_id=eq.${state.rest.id}&kind=eq.qr_scan&select=entity_id&limit=500`);
    ev.forEach(e => { state.counts[e.entity_id] = (state.counts[e.entity_id] || 0) + 1; });
  } catch (e) {}

  draw();
}

function gate(msg, href) {
  $('.grid').innerHTML = `<section class="card" style="grid-column:1/-1;text-align:center;padding:34px">
    <b style="font-size:15px">${esc(msg)}</b>
    <div style="margin-block-start:14px"><a class="btn primary" href="${href}">دخول</a></div></section>`;
}

/* ------------------------------------------------------------------ render */
function base() {
  const canon = /(^|\.)sahlahaly\.com$/i.test(location.hostname);
  return canon ? 'https://sahlahaly.com/menu/' : location.origin + location.pathname.replace(/[^/]*$/, '');
}

function stickerLink(code) {
  return `${base()}tap.html?r=${encodeURIComponent(state.rest.slug)}&s=${encodeURIComponent(code)}`;
}

function draw() {
  const r = state.rest, c = state.cfg;
  document.documentElement.style.setProperty('--accent', '#e0b15c');
  $('#restName').textContent = '— ' + (r.name_ar || '');
  $('#restLogo').innerHTML = r.logo_url ? `<img src="${esc(r.logo_url)}" alt="">` : (r.name_ar || 'S').trim().charAt(0);

  if (!c.stickers || !c.stickers.length) c.stickers = [1, 2, 3, 4, 5].map(n => ({ code: 'st-' + n, label: 'ترابيزة ' + n }));

  $('#fReview').value = c.google_review || '';
  $('#fSsid').value = (c.wifi && c.wifi.ssid) || '';
  $('#fPass').value = (c.wifi && c.wifi.pass) || '';
  $('#fMenu').value = c.menu_url || '';
  setSw('#swFeedback', c.feedback !== false);
  setSw('#swWifi', c.wifi_on !== false);

  const planOk = ['premium', 'pro'].includes(String(r.plan || ''));
  $('#planCard').hidden = false;
  $('#planCard').innerHTML = planOk
    ? `<div class="plan"><span class="ic">✨</span><div><b>صفحة التاتش مفعّلة على الباقة</b>
        <p>باقة Premium فيها صفحة التاتش، ومنها ٥ استيكرات. زوّد الهاردوير من الكارت اللي تحت.</p></div>
        <div class="price">1,150<span style="font-size:11px;font-weight:700;color:var(--muted)"> ج.م</span></div></div>`
    : `<div class="plan"><span class="ic">🔒</span><div><b>صفحة التاتش في باقة Premium بس</b>
        <p>الباقة ١١٥٠ ج.م وفيها الصفحة (منيو + تقييم جوجل + صندوق الاقتراحات). الباقات التانية ملهاش الصفحة.</p></div>
        <div class="price">1,150<span style="font-size:11px;font-weight:700;color:var(--muted)"> ج.م</span></div></div>`;

  $('#hwState').innerHTML = (c.hardware_order && c.hardware_order.at)
    ? `<span class="ok">وصل طلب هاردوير</span> — ${esc(c.hardware_order.choice === 'card' ? 'كارت واحد' : '٥ استيكرات')} · ${esc(c.hardware_order.at.slice(0, 10))}`
    : 'لسه مطلبتش هاردوير.';

  drawStickers();
  drawStats();
}

function setSw(sel, on) { const b = $(sel); b.setAttribute('aria-checked', on ? 'true' : 'false'); }
function getSw(sel) { return $(sel).getAttribute('aria-checked') === 'true'; }

function drawStickers() {
  const host = $('#stickList');
  host.innerHTML = state.cfg.stickers.map((s, i) => `
    <div class="stick" data-i="${i}">
      <div class="qr" data-qr="${esc(s.code)}"></div>
      <div class="info">
        <input value="${esc(s.label || '')}" data-lab="${i}" aria-label="اسم الاستيكر">
        <div class="link">${esc(stickerLink(s.code))}</div>
      </div>
      <div class="cnt">${state.counts[s.code] || 0} لمسة</div>
      <div class="acts">
        <button class="icon-btn" data-copy="${esc(s.code)}" title="انسخ اللينك" type="button">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="12" height="12" rx="2.4"/><path d="M15 5.5A2.5 2.5 0 0 0 12.5 3H5.5A2.5 2.5 0 0 0 3 5.5v7A2.5 2.5 0 0 0 5.5 15"/></svg>
        </button>
        <button class="icon-btn" data-del="${i}" title="امسح" type="button">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13"/></svg>
        </button>
      </div>
    </div>`).join('');

  host.querySelectorAll('[data-qr]').forEach(node => {
    if (!window.QRCode) return;
    node.innerHTML = '';
    new window.QRCode(node, { text: stickerLink(node.dataset.qr), width: 90, height: 90, correctLevel: window.QRCode.CorrectLevel.M, colorDark: '#17140f', colorLight: '#ffffff' });
  });
  host.querySelectorAll('[data-lab]').forEach(inp => {
    inp.oninput = () => { state.cfg.stickers[Number(inp.dataset.lab)].label = inp.value; };
  });
  host.querySelectorAll('[data-copy]').forEach(b => {
    b.onclick = async () => {
      const link = stickerLink(b.dataset.copy);
      try { await navigator.clipboard.writeText(link); toast('اتنسخ'); }
      catch { toast(link); }
    };
  });
  host.querySelectorAll('[data-del]').forEach(b => {
    b.onclick = () => {
      if (state.cfg.stickers.length <= 1) return toast('سيب استيكر واحد على الأقل');
      state.cfg.stickers.splice(Number(b.dataset.del), 1);
      drawStickers();
    };
  });
}

function drawStats() {
  const rows = state.cfg.stickers.map(s => ({ label: s.label || s.code, n: state.counts[s.code] || 0 }));
  const total = rows.reduce((a, b) => a + b.n, 0);
  $('#stats').innerHTML = rows.map(r => `<div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid var(--line)">
      <span>${esc(r.label)}</span><b>${r.n}</b></div>`).join('')
    + `<div style="display:flex;justify-content:space-between;padding:9px 0"><span style="color:var(--muted)">الإجمالي</span><b>${total}</b></div>`;
}

/* ------------------------------------------------------------------ saving */
async function save() {
  const cfg = {
    ...state.cfg,
    google_review: $('#fReview').value.trim(),
    wifi: { ssid: $('#fSsid').value.trim(), pass: $('#fPass').value },
    wifi_on: getSw('#swWifi'),
    feedback: getSw('#swFeedback'),
    menu_url: $('#fMenu').value.trim(),
    stickers: state.cfg.stickers,
    updated_at: new Date().toISOString()
  };
  state.cfg = cfg;
  if (state.preview) { toast('معاينة — مفيش حفظ'); return; }
  const btn = $('#saveBtn'); btn.disabled = true;
  try {
    const settings = { ...(state.rest.settings || {}), tap: cfg };
    await api(`/rest/v1/restaurants?id=eq.${state.rest.id}`, { method: 'PATCH', body: { settings }, prefer: 'return=minimal' });
    state.rest.settings = settings;
    toast('اتحفظ');
  } catch (e) {
    toast(e.status === 401 || e.status === 403 ? 'مش مسموح — سجّل دخول تاني' : 'مش قادرين نحفظ، جرّب تاني');
  } finally { btn.disabled = false; }
}

async function orderHardware() {
  const choice = document.querySelector('input[name="hw"]:checked').value;
  const address = $('#hAddr').value.trim(), phone = $('#hPhone').value.trim(), phone2 = $('#hPhone2').value.trim(), email = $('#hEmail').value.trim();
  if (address.length < 8) return toast('اكتب العنوان بالتفصيل');
  if (phone.replace(/\D/g, '').length < 8) return toast('رقم الموبايل مش مظبوط');
  if (!/^\S+@\S+\.\S+$/.test(email)) return toast('الإيميل مش مظبوط');
  const order = { choice, price: 270, shipping: 60, address, phone, phone2, email, at: new Date().toISOString(), status: 'requested' };
  state.cfg.hardware_order = order;
  $('#hwState').innerHTML = `<span class="ok">وصل طلب هاردوير</span> — ${esc(choice === 'card' ? 'كارت واحد' : '٥ استيكرات')} · ${esc(order.at.slice(0, 10))}`;
  await save();
  toast('وصل طلبك — هنتواصل معاك للتأكيد');
}

/* -------------------------------------------------------------------- wire */
$('#saveBtn').onclick = save;
$('#orderHw').onclick = orderHardware;
$('#addStick').onclick = () => {
  const n = state.cfg.stickers.length + 1;
  state.cfg.stickers.push({ code: 'st-' + n + '-' + Math.random().toString(36).slice(2, 5), label: 'ترابيزة ' + n });
  drawStickers();
};
$('#swFeedback').onclick = () => setSw('#swFeedback', !getSw('#swFeedback'));
$('#swWifi').onclick = () => setSw('#swWifi', !getSw('#swWifi'));
document.querySelectorAll('#hwPick label').forEach(l => {
  l.onclick = () => {
    document.querySelectorAll('#hwPick label').forEach(x => x.classList.remove('on'));
    l.classList.add('on');
    l.querySelector('input').checked = true;
  };
});
$('#printBtn').onclick = () => {
  const sheet = $('#printSheet');
  sheet.innerHTML = state.cfg.stickers.map(s => `<div class="tag"><b>${esc(state.rest.name_ar || '')}</b><div class="qr" data-pq="${esc(s.code)}"></div><span>${esc(s.label || '')}</span><span>${esc(stickerLink(s.code))}</span></div>`).join('');
  sheet.querySelectorAll('[data-pq]').forEach(node => {
    if (!window.QRCode) return;
    new window.QRCode(node, { text: stickerLink(node.dataset.pq), width: 128, height: 128, correctLevel: window.QRCode.CorrectLevel.M, colorDark: '#000', colorLight: '#fff' });
  });
  setTimeout(() => window.print(), 120);
};

boot();
