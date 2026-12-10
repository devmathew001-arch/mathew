/* start.js — the one onboarding path for the systems that did not have one.
   Data, then the plan, then the transfer with its proof, then a request row the
   owner sees in the console. The teachers system keeps its own signup; this page
   sends a teacher visitor there instead of asking the same questions twice. */

const SB_URL = 'https://dgtqkiqvhqjxdbqrgjvp.supabase.co';
const SB_KEY = 'sb_publishable_soqqTER_J7m1LYxsc6o1xw_WjPbCJyB';

/* the same client the systems use, so the session a customer opens here is the
   one his own dashboard finds when it loads */
const sb = (window.supabase && window.supabase.createClient)
  ? window.supabase.createClient(SB_URL, SB_KEY)
  : null;

/* a phone is the identity; Supabase keeps an email under the hood and nobody
   types it */
function phoneEmail(phone) {
  return String(phone || '').replace(/\D/g, '') + '@phone.sahlahaly.app';
}

const SYS = {
  invites: {
    ar: 'دعوات',
    subAr: 'دعوة مناسبة بلينك، ضيوفك يفتحوها من أي موبايل من غير تحميل.',
    fields: [
      { name: 'event_type', ar: 'نوع المناسبة', type: 'select', options: ['زفاف', 'خطوبة', 'عيد ميلاد', 'كريسماس', 'مناسبة تانية'], required: true },
      { name: 'honoree', ar: 'اسم صاحب المناسبة أو العروسين', type: 'text', required: true, min: 3 },
      { name: 'event_date', ar: 'تاريخ المناسبة', type: 'date', required: true },
      { name: 'city', ar: 'المدينة أو القاعة', type: 'text', required: true },
      { name: 'guests', ar: 'عدد الضيوف المتوقع (اختياري)', type: 'number', required: false }
    ]
  },
  menu: {
    ar: 'منيو أونلاين',
    provision: 'menu',
    subAr: 'منيو بالصور والأسعار بلينك واحد، وطلباتك توصل في مكان واحد.',
    fields: [
      { name: 'business', ar: 'اسم المطعم أو الكافيه', type: 'text', required: true, min: 3 },
      { name: 'kind', ar: 'النشاط', type: 'select', options: ['مطعم', 'كافيه', 'حلويات', 'مخبوزات', 'تاني'], required: true },
      { name: 'area', ar: 'المنطقة', type: 'text', required: true },
      { name: 'instagram', ar: 'لينك إنستجرام', type: 'url' },
      { name: 'facebook', ar: 'لينك فيسبوك', type: 'url' },
      { name: 'tiktok', ar: 'لينك تيك توك', type: 'url' },
      { name: 'team_size', ar: 'عدد فريق العمل', type: 'select', options: ['من ١ لـ ٥', 'من ٥ لـ ١٠', 'أكتر من ١٠'], required: true },
      { name: 'expected_orders', ar: 'عدد الطلبات المتوقع في اليوم', type: 'select', options: ['أقل من ٥٠', 'من ٥٠ لـ ٢٠٠', 'من ٢٠٠ لـ ٥٠٠', 'أكتر من ٥٠٠'], required: true },
      { name: 'fulfilment', ar: 'إزاي بتوصّل الطلبات', type: 'checkboxes', required: true, options: [
        { v: 'delivery', ar: 'توصيل' }, { v: 'takeaway', ar: 'تيك أواي' }, { v: 'pickup', ar: 'استلام في المكان' }
      ] },
      { name: 'logo', ar: 'اللوجو', type: 'file' },
      { name: 'cover', ar: 'صورة الغلاف', type: 'file' }
    ]
  },
  bookings: {
    ar: 'حجوزات',
    provision: 'bookings',
    subAr: 'صفحة حجز بلينك، المواعيد بتتظبط لوحدها وكل حجز يوصلك.',
    fields: [
      { name: 'business', ar: 'اسم النشاط', type: 'text', required: true, min: 3 },
      { name: 'kind', ar: 'نوع النشاط', type: 'select', options: ['عيادة', 'صالون', 'مطعم', 'مركز تعليمي', 'تاني'], required: true },
      { name: 'area', ar: 'المنطقة', type: 'text', required: true }
    ]
  }
};

const state = { system: '', step: 1, plans: [], plan: null, data: {}, account: null, accMode: 'signup', payLink: '' };

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => Number(n || 0).toLocaleString('ar-EG');

function warn(msg) {
  const el = $('start-warn');
  if (!el) return;
  if (!msg) { el.hidden = true; el.textContent = ''; return; }
  el.hidden = false;
  el.textContent = msg;
}

function payErr(msg) {
  const el = $('pay-err');
  if (!el) return;
  if (!msg) { el.hidden = true; el.textContent = ''; return; }
  el.hidden = false;
  el.textContent = msg;
}

function setStep(n) {
  state.step = n;
  document.querySelectorAll('.start-step').forEach((el) => { el.hidden = Number(el.dataset.step) !== n; });
  document.querySelectorAll('#start-dots span').forEach((el) => {
    const k = Number(el.dataset.step);
    el.classList.toggle('on', k === n);
    el.classList.toggle('done', k < n);
  });
  $('back').hidden = n <= 1;
  $('next').hidden = n === 3 || n === 0;
  /* the plan list only governs the next button while the plan step is showing */
  if (n !== 2) $('next').disabled = false;
  $('send').hidden = n !== 3;
  payErr('');
  const top = document.querySelector('.start-head');
  if (top) top.scrollIntoView({ block: 'start', behavior: 'smooth' });
}

function fieldHtml(f) {
  const id = 'f-' + f.name;
  const label = '<label for="' + id + '">' + esc(f.ar) + '</label>';
  let input;
  if (f.type === 'select') {
    input = '<select id="' + id + '" name="' + f.name + '"' + (f.required ? ' required' : '') + '>' +
      '<option value="">اختار</option>' +
      f.options.map((o) => '<option value="' + esc(o) + '">' + esc(o) + '</option>').join('') +
      '</select>';
  } else if (f.type === 'checkboxes') {
    input = '<div class="check-row" id="' + id + '">' + f.options.map((o) =>
      '<label class="check-pill"><input type="checkbox" name="' + id + '" value="' + esc(o.v) + '" />' +
      '<span>' + esc(o.ar) + '</span></label>').join('') + '</div>' +
      '<div class="pay-rule" id="' + id + '-rule" hidden></div>';
  } else if (f.type === 'file') {
    input = '<div class="file-pick">' +
      '<input class="file-input" id="' + id + '" name="' + f.name + '" type="file" accept="image/png,image/jpeg,image/webp" />' +
      '<label class="file-btn" for="' + id + '">اختر صورة</label>' +
      '<span class="file-name" id="' + id + '-name">مفيش صورة مختارة</span>' +
      '</div><small class="field-note">PNG أو JPG أو WEBP، أقل من ٤ ميجا.</small>';
  } else {
    input = '<input id="' + id + '" name="' + f.name + '" type="' + (f.type === 'url' ? 'url' : f.type) + '"' +
      (f.type === 'url' ? ' dir="ltr" placeholder="https://"' : '') +
      (f.type === 'number' ? ' inputmode="numeric" min="1"' : '') + (f.required ? ' required' : '') + ' />';
  }
  return '<div class="field-block' + (f.type === 'checkboxes' ? ' field-wide' : '') + '">' + label + input + '</div>';
}

/* the payment rule is a rule, not a line of copy: delivery is cash only for now,
   taking away or picking up in place can be cash or card */
function paymentMethodsFor(picked) {
  const out = [];
  const has = (k) => picked.indexOf(k) > -1;
  if (has('delivery')) out.push('cash');
  if (has('pickup') || has('takeaway')) {
    if (out.indexOf('cash') === -1) out.push('cash');
    out.push('card');
  }
  return out;
}

function paintPayRule() {
  const box = $('f-fulfilment-rule');
  if (!box) return;
  const picked = [...document.querySelectorAll('input[name="f-fulfilment"]:checked')].map((e) => e.value);
  if (!picked.length) { box.hidden = true; box.innerHTML = ''; return; }
  const label = { delivery: 'توصيل', takeaway: 'تيك أواي', pickup: 'استلام في المكان' };
  const pays = { delivery: 'كاش', takeaway: 'كاش أو فيزا', pickup: 'كاش أو فيزا' };
  box.hidden = false;
  box.innerHTML = '<b>الدفع لكل نوع:</b> ' +
    picked.map((k) => label[k] + ' <span class="muted">' + pays[k] + '</span>').join(' · ');
}

function renderFields() {
  const cfg = SYS[state.system];
  const common = [
    { name: 'name', ar: 'الاسم بالكامل', type: 'text', required: true, min: 3 },
    { name: 'phone', ar: 'رقم الموبايل', type: 'tel', required: true },
    { name: 'email', ar: 'الإيميل (اختياري)', type: 'email', required: false }
  ];
  $('fields').innerHTML = (cfg.fields || []).concat(common).map(fieldHtml).join('');
  document.querySelectorAll('input[name="f-fulfilment"]').forEach((c) => c.addEventListener('change', paintPayRule));
  document.querySelectorAll('#fields input[type="file"]').forEach((inp) => {
    inp.addEventListener('change', () => {
      const out = document.getElementById(inp.id + '-name');
      if (!out) return;
      const f = inp.files && inp.files[0];
      out.textContent = f ? f.name : 'مفيش صورة مختارة';
      out.classList.toggle('on', !!f);
    });
  });
}

function readFields() {
  const out = {};
  let firstBad = null;
  const cfg = SYS[state.system];
  (cfg.fields || []).concat([{ name: 'name', required: true, min: 3 }, { name: 'phone', required: true }]).forEach((f) => {
    if (f.type === 'file') return;
    if (f.type === 'checkboxes') {
      const boxes = [...document.querySelectorAll('input[name="f-' + f.name + '"]')];
      const picked = boxes.filter((b) => b.checked).map((b) => b.value);
      out[f.name] = picked;
      if (f.required && !picked.length && !firstBad) firstBad = boxes[0] || null;
      return;
    }
    const el = document.getElementById('f-' + f.name);
    if (!el) return;
    const v = String(el.value || '').trim();
    out[f.name] = v;
    el.removeAttribute('aria-invalid');
    if (f.required && !v && !firstBad) firstBad = el;
    if (f.min && v && v.length < f.min && !firstBad) firstBad = el;
    if (f.name === 'phone' && v && v.replace(/\D/g, '').length < 8 && !firstBad) firstBad = el;
    if (f.type === 'url' && v && !/^https?:\/\/[^\s]+\.[^\s]+$/i.test(v) && !firstBad) firstBad = el;
  });
  const emailEl = document.getElementById('f-email');
  if (emailEl && emailEl.value && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(emailEl.value) && !firstBad) firstBad = emailEl;
  if (firstBad) {
    if (firstBad.setAttribute) firstBad.setAttribute('aria-invalid', 'true');
    if (firstBad.focus) firstBad.focus();
    warn('راجع الحقول اللي فيها مشكلة، وبعدين كمّل.');
    return null;
  }
  warn('');
  return out;
}

function plansFor(system) {
  if (window.SAH && window.SAH.byProduct) {
    const live = window.SAH.byProduct(system) || [];
    if (live.length) return live;
  }
  return state.plans;
}

function renderPlans() {
  const list = plansFor(state.system);
  const box = $('plans');
  if (!list.length) {
    box.innerHTML = '<p class="start-hint">الباقات مش متاحة دلوقتي. جرّب تاني بعد شوية أو كلّمنا على واتساب.</p>';
    if (state.step === 2) $('next').disabled = true;
    return;
  }
  if (state.step === 2) $('next').disabled = false;
  box.innerHTML = list.map((p) => {
    const id = p.id;
    const label = p.name_ar || p.name || id;
    const price = Number(p.price_egp != null ? p.price_egp : p.price);
    const billing = (p.billing === 'month' || p.billing === 'monthly') ? 'اشتراك شهري' : 'دفعة واحدة';
    const feats = Array.isArray(p.features) ? p.features.filter(Boolean) : [];
    return '<label class="pick-card' + (state.plan === id ? ' on' : '') + '">' +
      '<input type="radio" name="plan" value="' + esc(id) + '"' + (state.plan === id ? ' checked' : '') + ' />' +
      '<b>' + esc(label) + '</b>' +
      '<span class="pick-price">' + money(price) + ' ج.م</span>' +
      '<span class="pick-note">' + esc(billing) + '</span>' +
      (feats.length ? '<ul class="pick-feats">' + feats.map((f) => '<li>' + esc(f) + '</li>').join('') + '</ul>' : '') +
      '</label>';
  }).join('');
  box.querySelectorAll('input[name="plan"]').forEach((r) => {
    r.addEventListener('change', () => {
      state.plan = r.value;
      box.querySelectorAll('.pick-card').forEach((c) => c.classList.toggle('on', c.contains(r) && r.checked));
      paintPlanHint();
    });
  });
  paintPlanHint();
}

function chosenPlan() {
  return plansFor(state.system).find((p) => p.id === state.plan) || null;
}

function paintPlanHint() {
  const p = chosenPlan();
  const hint = $('plan-hint');
  if (!hint) return;
  if (!p) { hint.textContent = 'اختار الباقة اللي تناسبك.'; return; }
  const price = Number(p.price_egp != null ? p.price_egp : p.price);
  const billing = (p.billing === 'month' || p.billing === 'monthly') ? 'في الشهر' : 'مرة واحدة';
  hint.textContent = (p.name_ar || p.name || p.id) + ': ' + money(price) + ' ج.م ' + billing + '.';
}

function bankDetails() {
  const t = (window.SAH && window.SAH.settings && window.SAH.settings.transfer) || null;
  if (!t || (!t.bank_name && !t.account_number && !t.instapay)) return null;
  return t;
}

function renderTransfer() {
  const box = $('transfer-box');
  const t = bankDetails();
  const p = chosenPlan();
  const price = p ? Number(p.price_egp != null ? p.price_egp : p.price) : 0;
  if (state.payLink) {
    box.innerHTML = '<p class="start-hint">الدفع على لينك آمن. اضغط «ادفع وافتح نظامي»: بيتفتح لينك الدفع في تاب جديد، وطلبك بيتسجل عندنا مستني تأكيد الدفع، ونظامك بيفتح على طول في نفس الوقت.</p>' +
      '<p class="start-hint"><a class="btn btn-glass" href="' + esc(state.payLink) + '" target="_blank" rel="noopener">افتح لينك الدفع</a></p>';
    $('send').disabled = false;
    $('send').innerHTML = '<span class="i18n-ar">ادفع وافتح نظامي</span><span class="i18n-en">Pay and open my system</span>';
    $('proof-block').hidden = true;
    $('proof').required = false;
    return;
  }
  if (!t) {
    box.innerHTML = '<p class="start-hint">مفيش دفع أونلاين متوصل عندنا لسه، ومش هنطلب منك تحوّل دلوقتي. اضغط «افتح نظامي»: طلبك بيتسجل باسمك وبالباقة اللي اخترتها مستني الدفع، ونظامك بيفتح على طول، وبنكلمك على الرقم اللي كتبته نرتب الدفع. مفيش فلوس بتتخصم في الخطوة دي.</p>';
    $('send').disabled = false;
    $('send').innerHTML = '<span class="i18n-ar">افتح نظامي</span><span class="i18n-en">Open my system</span>';
    $('proof-block').hidden = true;
    $('proof').required = false;
    return;
  }
  $('send').disabled = false;
  $('send').innerHTML = '<span class="i18n-ar">ابعت الطلب مع إثبات التحويل</span><span class="i18n-en">Send the request with the transfer proof</span>';
  $('proof-block').hidden = false;
  $('proof').required = true;
  const rows = [
    t.bank_name ? ['البنك', t.bank_name] : null,
    t.account_name ? ['اسم الحساب', t.account_name] : null,
    t.account_number ? ['رقم الحساب', t.account_number] : null,
    t.instapay ? ['إنستا باي', t.instapay] : null,
    t.wallet ? ['محفظة', t.wallet] : null
  ].filter(Boolean);
  box.innerHTML = '<div class="pay-methods">' + rows.map((r) =>
    '<div class="pay-method"><span>' + esc(r[0]) + '</span><b dir="ltr">' + esc(r[1]) + '</b></div>').join('') + '</div>' +
    '<p class="start-hint">حوّل <b>' + money(price) + ' ج.م</b> على أي وسيلة من دول، وبعدين ارفع صورة التحويل تحت. الطلب بيتسجل مستني موافقة صاحب النظام، وأول ما يتأكد هيتفعّل.</p>';
}

function next() {
  if (state.step === 1) {
    const data = readFields();
    if (!data) return;
    state.data = data;
    setStep(2);
    renderPlans();
    return;
  }
  if (state.step === 2) {
    if (!state.plan) { warn('اختار الباقة الأول.'); return; }
    warn('');
    setStep(3);
    renderTransfer();
  }
}


function sessionBits() {
  const raw = localStorage.getItem('sb-dgtqkiqvhqjxdbqrgjvp-auth-token');
  try {
    const j = JSON.parse(raw || 'null');
    if (!j) return { token: null, uid: null };
    return {
      token: j.access_token || (j.currentSession && j.currentSession.access_token) || null,
      uid: (j.user && j.user.id) || (j.currentSession && j.currentSession.user && j.currentSession.user.id) || null
    };
  } catch (e) { return { token: null, uid: null }; }
}

/* the logo and the cover go to the venue's own folder, so only its owner can write there */
async function uploadVenueMedia(file, kind) {
  const s = sessionBits();
  if (!s.token || !s.uid || !file) return null;
  if (file.size > 4 * 1024 * 1024) return null;
  if (['image/png', 'image/jpeg', 'image/webp'].indexOf(file.type) === -1) return null;
  const ext = (String(file.name).split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 4) || 'jpg';
  const path = s.uid + '/' + kind + '-' + Date.now().toString(36) + '.' + ext;
  const r = await fetch(SB_URL + '/storage/v1/object/venue-media/' + path, {
    method: 'POST',
    headers: { apikey: SB_KEY, Authorization: 'Bearer ' + s.token, 'Content-Type': file.type, 'x-upsert': 'true' },
    body: file
  });
  if (!r.ok) return null;
  return SB_URL + '/storage/v1/object/public/venue-media/' + path;
}

async function saveVenueProfile(extra) {
  const s = sessionBits();
  if (!s.token) return null;
  const r = await fetch(SB_URL + '/rest/v1/rpc/save_venue_profile', {
    method: 'POST',
    headers: { apikey: SB_KEY, Authorization: 'Bearer ' + s.token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_extra: extra })
  });
  return r.ok ? r.json().catch(() => null) : null;
}

/* the system itself, created as the signed-in customer, on the free first week */
async function provisionSystem(d, plan, system) {
  try {
    const token = sessionBits().token;
    if (!token) return null;

    const fn = system === 'bookings' ? 'provision_bookings' : 'provision_menu_venue';
    const args = system === 'bookings'
      ? { p_name: d.business || d.name, p_plan_id: plan.id, p_country: 'EG', p_contact: d.phone }
      : { p_name: d.business || d.name, p_plan_id: plan.id, p_country: 'EG', p_contact: d.phone, p_kind: d.kind || 'restaurant' };

    const r = await fetch(SB_URL + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: { apikey: SB_KEY, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(args)
    });
    if (!r.ok) return null;
    const j = await r.json().catch(() => null);
    return j && j.venue_id ? j : null;
  } catch (e) {
    return null;
  }
}

async function send() {
  payErr('');
  const plan = chosenPlan();
  if (!plan) { payErr('اختار الباقة الأول.'); return; }
  const transfer = bankDetails();
  const fileEl = $('proof');
  const file = transfer && fileEl && fileEl.files ? fileEl.files[0] : null;
  if (transfer && !file) { payErr('ارفع صورة التحويل الأول.'); return; }
  if (file && file.size > 8 * 1024 * 1024) { payErr('الصورة كبيرة. خليها أقل من 8 ميجا.'); return; }
  if (file && ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'].indexOf(file.type) === -1) {
    payErr('الصورة لازم تكون PNG أو JPG أو WEBP أو PDF.');
    return;
  }
  const btn = $('send');
  btn.disabled = true;
  btn.textContent = 'بيبعث…';

  if (state.payLink) { try { window.open(state.payLink, '_blank', 'noopener'); } catch (e) {} }

  const d = state.data || {};
  const detail = {};
  (SYS[state.system].fields || []).forEach((f) => {
    const v = d[f.name];
    if (!v || (Array.isArray(v) && !v.length)) return;
    detail[f.name] = Array.isArray(v) ? v.join(', ') : v;
  });
  if (Array.isArray(d.fulfilment) && d.fulfilment.length) {
    detail.payment_methods = paymentMethodsFor(d.fulfilment).join(', ');
  }
  detail.notes = (document.getElementById('ref') || {}).value || '';

  let tok = SB_KEY;
  try {
    const ss = sb && (await sb.auth.getSession());
    const at = ss && ss.data && ss.data.session && ss.data.session.access_token;
    if (at) tok = at;
  } catch (e) { /* no session: the request is filed as a guest */ }

  try {
    const res = await fetch(SB_URL + '/rest/v1/rpc/start_request', {
      method: 'POST',
      headers: { apikey: SB_KEY, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        p_system: state.system,
        p_plan_id: plan.id,
        p_name: d.name,
        p_contact: d.phone,
        p_email: d.email || null,
        p_data: detail
      })
    });
    if (!res.ok) {
      const text = await res.text();
      if (text.indexOf('too_many_requests') > -1) { payErr('فيه طلبات كتير بنفس الرقم النهاردة. كلّمنا على واتساب.'); throw new Error('rate'); }
      if (text.indexOf('unknown_plan') > -1) { payErr('الباقة دي مش متاحة دلوقتي. اختار باقة تانية.'); throw new Error('plan'); }
      throw new Error('request ' + res.status);
    }
    const out = await res.json();

    if (file) {
      const up = await fetch(SB_URL + '/storage/v1/object/transfer-proofs/' + out.proof_path, {
        method: 'POST',
        headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': file.type, 'x-upsert': 'false' },
        body: file
      });
      if (!up.ok) throw new Error('upload ' + up.status);

      await fetch(SB_URL + '/rest/v1/rpc/attach_request_proof', {
        method: 'POST',
        headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_request_id: out.request_id })
      }).catch(() => null);
    }

    /* only the menu system lives in this database. bookings is its own system
       with its own database and login, created by the setup wizard, so nothing
       is provisioned here for it — the request and payment rows are the record. */
    const prov = (state.account && SYS[state.system].provision === 'menu')
      ? await provisionSystem(d, plan, 'menu')
      : null;

    if (prov && SYS[state.system].provision === 'menu') {
      const logoEl = document.getElementById('f-logo');
      const coverEl = document.getElementById('f-cover');
      const logo = logoEl && logoEl.files && logoEl.files[0] ? await uploadVenueMedia(logoEl.files[0], 'logo') : null;
      const cover = coverEl && coverEl.files && coverEl.files[0] ? await uploadVenueMedia(coverEl.files[0], 'cover') : null;
      await saveVenueProfile({
        instagram: d.instagram || '', facebook: d.facebook || '', tiktok: d.tiktok || '',
        team_size: d.team_size || '', expected_orders: d.expected_orders || '',
        fulfilment: d.fulfilment || [],
        payment_methods: paymentMethodsFor(d.fulfilment || []),
        logo_url: logo || '', cover_url: cover || ''
      }).catch(() => null);
    }

    const id = String(out.request_id || '').slice(0, 8).toUpperCase();
    $('start-form').hidden = true;
    $('start-dots').hidden = true;
    $('done-head').textContent = file ? 'وصلنا طلبك وإثبات التحويل' : 'وصلنا طلبك';
    $('done-body').innerHTML = 'رقم الطلب <b dir="ltr">' + esc(id) + '</b>، ' +
      esc(out.plan_label || plan.name_ar || '') + ' بمبلغ <b>' + money(out.amount) + ' ج.م</b>. ' +
      (file
        ? 'الطلب مستني موافقة صاحب النظام على التحويل، وأول ما يتقبل هيوصلك تأكيد على ' + esc(d.phone || d.email || '') + '.'
        : 'الدفع بالتحويل مش متظبط عندنا لسه، فمفيش فلوس اتخصمت. الطلب محفوظ ومستني، وهنكلمك على ' + esc(d.phone || d.email || '') + ' نرتب معاك التحويل.');
    if (SYS[state.system].provision === 'bookings') {
      /* the booking system is its own app with its own database and login:
         a buyer who just paid creates it in the wizard, which ends by signing
         him into his dashboard. Nothing here pretends a system already exists. */
      $('done-body').innerHTML += '<br><br>خطوة أخيرة: اضبط نظام الحجوزات من المعالج — الخدمات والمواعيد — ' +
        'وهو بيعمل النظام وبيدخلك على لوحتك على طول.';
      $('done-actions').innerHTML =
        '<a class="btn btn-solid" href="setup.html">' +
        '<span class="i18n-ar">اضبط نظام الحجوزات</span><span class="i18n-en">Set up my booking system</span></a>' +
        '<a class="btn btn-glass" href="index.html"><span class="i18n-ar">رجوع للموقع</span><span class="i18n-en">Back to the site</span></a>';
    } else if (prov) {
      const until = prov.trial_ends_at ? new Date(prov.trial_ends_at) : null;
      const when = until ? until.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' }) : '';
      const biz = esc(d.business || '');
      $('done-head').textContent = 'نظامك فتح';
      $('done-body').innerHTML =
        'المنيو بتاع <b>' + biz + '</b> جاهز على لينك <b dir="ltr">' + esc(prov.slug || '') + '</b>. ' +
        'أسبوع مجاني لحد <b>' + esc(when) + '</b>' + (file ? '، وطلب الدفع اللي بعتّه مستني تأكيد التحويل.' : '، وطلب الدفع محفوظ عندنا وهنرتب معاك التحويل.') +
        ' من لوحة نظامك تقدر تضيف الأصناف والصور والأسعار وتستقبل الطلبات.';
      $('done-actions').innerHTML =
        '<a class="btn btn-solid" href="demo/dashboard.html">' +
        '<span class="i18n-ar">افتح نظامي</span><span class="i18n-en">Open my system</span></a>' +
        '<a class="btn btn-glass" href="demo/menu.html?v=' + encodeURIComponent(prov.slug || '') + '">' +
        '<span class="i18n-ar">شوف المنيو</span><span class="i18n-en">See my menu</span></a>' +
        '<a class="btn btn-glass" href="index.html"><span class="i18n-ar">رجوع للموقع</span><span class="i18n-en">Back to the site</span></a>';
    }
    $('done').hidden = false;
    $('done').scrollIntoView({ block: 'center', behavior: 'smooth' });
  } catch (e) {
    if (!/rate|plan/.test(String(e && e.message))) {
      payErr('مش عارف أبعت الطلب دلوقتي. جرّب تاني، أو كلّمنا على واتساب.');
    }
    btn.disabled = false;
    btn.textContent = 'ابعت الطلب مع إثبات التحويل';
  }
}


/* ------------------------------------------------------------- account -- */

function accSay(msg) {
  const el = $('acc-warn');
  if (!el) return;
  if (!msg) { el.hidden = true; el.textContent = ''; return; }
  el.hidden = false;
  el.textContent = msg;
}

function accPaint() {
  const sw = $('acc-switch');
  const go = $('acc-go');
  if (!sw || !go) return;
  const signup = state.accMode !== 'signin';
  go.innerHTML = signup
    ? '<span class="i18n-ar">اعمل حساب وكمّل</span><span class="i18n-en">Create the account and continue</span>'
    : '<span class="i18n-ar">دخول وكمّل</span><span class="i18n-en">Sign in and continue</span>';
  sw.innerHTML = signup
    ? '<span class="i18n-ar">عندي حساب بالفعل</span><span class="i18n-en">I already have an account</span>'
    : '<span class="i18n-ar">معنديش حساب</span><span class="i18n-en">I do not have an account</span>';
}

async function accSubmit() {
  if (!sb) { accSay('مش عارف أفتح الحساب دلوقتي. جرّب تاني.'); return; }
  const phone = ($('acc-phone').value || '').replace(/\D/g, '');
  const pass = $('acc-pass').value || '';
  if (phone.length < 8) { accSay('اكتب رقم موبايل صح.'); return; }
  if (pass.length < 6) { accSay('كلمة السر ٦ حروف على الأقل.'); return; }
  const btn = $('acc-go');
  btn.disabled = true;
  accSay('');
  try {
    let res;
    if (state.accMode === 'signin') {
      res = await sb.auth.signInWithPassword({ email: phoneEmail(phone), password: pass });
    } else {
      res = await sb.auth.signUp({ email: phoneEmail(phone), password: pass, options: { data: { phone } } });
    }
    if (res.error) {
      const m = String(res.error.message || '');
      if (/already registered|already been registered/i.test(m)) {
        state.accMode = 'signin'; accPaint();
        accSay('الرقم ده عليه حساب بالفعل. اكتب كلمة السر واضغط دخول.');
      } else if (/Invalid login credentials/i.test(m)) {
        accSay('الرقم أو كلمة السر مش مظبوطين.');
      } else if (/Password should/i.test(m)) {
        accSay('كلمة السر ٦ حروف على الأقل.');
      } else {
        accSay('مش عارف أكمّل بالحساب دلوقتي: ' + m);
      }
      btn.disabled = false;
      return;
    }
    if (!res.data || !res.data.session) {
      state.accMode = 'signin'; accPaint();
      accSay('الحساب اتعمل. اضغط دخول بنفس الرقم وكلمة السر.');
      btn.disabled = false;
      return;
    }
    state.account = { phone };
    setStep(1);
  } catch (e) {
    accSay('النت قطع. جرّب تاني.');
  }
  btn.disabled = false;
}

function accWire() {
  if (!$('acc-go')) return;
  accPaint();
  $('acc-go').addEventListener('click', accSubmit);
  $('acc-switch').addEventListener('click', () => {
    state.accMode = state.accMode === 'signin' ? 'signup' : 'signin';
    accSay('');
    accPaint();
  });
  $('acc-skip').addEventListener('click', () => { state.account = null; setStep(1); });
  $('acc-pass').addEventListener('keydown', (e) => { if (e.key === 'Enter') accSubmit(); });
}

async function accBoot() {
  if (!sb) { setStep(0); return; }
  try {
    const { data } = await sb.auth.getSession();
    const user = data && data.session && data.session.user;
    if (user) {
      const phone = (user.user_metadata && user.user_metadata.phone) || '';
      state.account = { phone };
      setStep(1);
      return;
    }
  } catch (e) { /* fall through to the gate */ }
  setStep(0);
}

function boot() {
  const params = new URLSearchParams(location.search);
  const system = (params.get('system') || '').toLowerCase();

  if (system === 'teachers') {
    location.replace('teachers/app.html#/teacher/signup');
    return;
  }
  /* an invitation is bought first and built after the transfer is accepted */
  if (system === 'invites') {
    location.replace('invite-setup.html');
    return;
  }
  if (!SYS[system]) {
    warn('النظام ده مش معروف. ارجع للموقع واختار نظام من الأربعة.');
    $('start-form').hidden = true;
    return;
  }

  state.system = system;
  document.title = 'ابدأ ' + SYS[system].ar + ' — سهلهالي';
  $('start-sub').textContent = SYS[system].subAr;
  renderFields();
  accWire();
  accBoot();
  renderPlans();

  $('next').addEventListener('click', next);
  $('back').addEventListener('click', () => setStep(Math.max(1, state.step - 1)));
  $('start-form').addEventListener('submit', (e) => { e.preventDefault(); send(); });

  if (window.SAH && window.SAH.ready) window.SAH.ready.then(() => { if (state.step === 2) renderPlans(); });

  /* the payment link is a switch: while it is empty the pay step just opens the system */
  fetch(SB_URL + '/rest/v1/v_public_settings?select=key,value&key=eq.payment_link', { headers: { apikey: SB_KEY } })
    .then((r) => (r.ok ? r.json() : []))
    .then((rows) => { state.payLink = (rows && rows[0] && rows[0].value) || ''; if (state.step === 3) renderTransfer(); })
    .catch(() => null);
}

boot();
