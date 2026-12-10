/* start.js — the one onboarding path for the systems that did not have one.
   Data, then the plan, then the transfer with its proof, then a request row the
   owner sees in the console. The teachers system keeps its own signup; this page
   sends a teacher visitor there instead of asking the same questions twice. */

const SB_URL = 'https://dgtqkiqvhqjxdbqrgjvp.supabase.co';
const SB_KEY = 'sb_publishable_soqqTER_J7m1LYxsc6o1xw_WjPbCJyB';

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
    subAr: 'منيو بالصور والأسعار بلينك واحد، وطلباتك توصل في مكان واحد.',
    fields: [
      { name: 'business', ar: 'اسم المطعم أو الكافيه', type: 'text', required: true, min: 3 },
      { name: 'kind', ar: 'النشاط', type: 'select', options: ['مطعم', 'كافيه', 'حلويات', 'مخبوزات', 'تاني'], required: true },
      { name: 'branches', ar: 'عدد الفروع', type: 'number', required: true },
      { name: 'area', ar: 'المنطقة', type: 'text', required: true }
    ]
  },
  bookings: {
    ar: 'حجوزات',
    subAr: 'صفحة حجز بلينك، المواعيد بتتظبط لوحدها وكل حجز يوصلك.',
    fields: [
      { name: 'business', ar: 'اسم النشاط', type: 'text', required: true, min: 3 },
      { name: 'kind', ar: 'نوع النشاط', type: 'select', options: ['عيادة', 'صالون', 'مطعم', 'مركز تعليمي', 'تاني'], required: true },
      { name: 'branches', ar: 'عدد الفروع', type: 'number', required: true },
      { name: 'area', ar: 'المنطقة', type: 'text', required: true }
    ]
  }
};

const state = { system: '', step: 1, plans: [], plan: null, data: {} };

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
  $('back').hidden = n === 1;
  $('next').hidden = n === 3;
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
  } else {
    input = '<input id="' + id + '" name="' + f.name + '" type="' + f.type + '"' +
      (f.type === 'number' ? ' inputmode="numeric" min="1"' : '') + (f.required ? ' required' : '') + ' />';
  }
  return '<div class="field-block">' + label + input + '</div>';
}

function renderFields() {
  const cfg = SYS[state.system];
  const common = [
    { name: 'name', ar: 'الاسم بالكامل', type: 'text', required: true, min: 3 },
    { name: 'phone', ar: 'رقم الموبايل', type: 'tel', required: true },
    { name: 'email', ar: 'الإيميل (اختياري)', type: 'email', required: false }
  ];
  $('fields').innerHTML = (cfg.fields || []).concat(common).map(fieldHtml).join('');
}

function readFields() {
  const out = {};
  let firstBad = null;
  const cfg = SYS[state.system];
  (cfg.fields || []).concat([{ name: 'name', required: true, min: 3 }, { name: 'phone', required: true }]).forEach((f) => {
    const el = document.getElementById('f-' + f.name);
    if (!el) return;
    const v = String(el.value || '').trim();
    out[f.name] = v;
    el.removeAttribute('aria-invalid');
    if (f.required && !v && !firstBad) firstBad = el;
    if (f.min && v && v.length < f.min && !firstBad) firstBad = el;
    if (f.name === 'phone' && v && v.replace(/\D/g, '').length < 8 && !firstBad) firstBad = el;
  });
  const emailEl = document.getElementById('f-email');
  if (emailEl && emailEl.value && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(emailEl.value) && !firstBad) firstBad = emailEl;
  if (firstBad) {
    firstBad.setAttribute('aria-invalid', 'true');
    firstBad.focus();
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
    return '<label class="pick-card' + (state.plan === id ? ' on' : '') + '">' +
      '<input type="radio" name="plan" value="' + esc(id) + '"' + (state.plan === id ? ' checked' : '') + ' />' +
      '<b>' + esc(label) + '</b>' +
      '<span class="pick-price">' + money(price) + ' ج.م</span>' +
      '<span class="pick-note">' + esc(billing) + '</span>' +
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
  if (!t) {
    box.innerHTML = '<p class="start-hint">تفاصيل التحويل مش متظبطة عندنا لسه، فمفيش دفع أونلاين في الخطوة دي. ابعت طلبك عادي: بيتسجل باسمك وبالباقة اللي اخترتها، وبنكلمك على الرقم اللي كتبته عشان نرتب الدفع.</p>';
    $('send').disabled = false;
    $('send').innerHTML = '<span class="i18n-ar">ابعت الطلب</span><span class="i18n-en">Send the request</span>';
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

  const d = state.data || {};
  const detail = {};
  (SYS[state.system].fields || []).forEach((f) => { if (d[f.name]) detail[f.name] = d[f.name]; });
  detail.notes = (document.getElementById('ref') || {}).value || '';

  try {
    const res = await fetch(SB_URL + '/rest/v1/rpc/start_request', {
      method: 'POST',
      headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json' },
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

    const id = String(out.request_id || '').slice(0, 8).toUpperCase();
    $('start-form').hidden = true;
    $('start-dots').hidden = true;
    $('done-head').textContent = file ? 'وصلنا طلبك وإثبات التحويل' : 'وصلنا طلبك';
    $('done-body').innerHTML = 'رقم الطلب <b dir="ltr">' + esc(id) + '</b>، ' +
      esc(out.plan_label || plan.name_ar || '') + ' بمبلغ <b>' + money(out.amount) + ' ج.م</b>. ' +
      (file
        ? 'الطلب مستني موافقة صاحب النظام على التحويل، وأول ما يتقبل هيوصلك تأكيد على ' + esc(d.phone || d.email || '') + '.'
        : 'الدفع بالتحويل مش متظبط عندنا لسه، فمفيش فلوس اتخصمت. الطلب محفوظ ومستني، وهنكلمك على ' + esc(d.phone || d.email || '') + ' نرتب معاك التحويل.');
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

function boot() {
  const params = new URLSearchParams(location.search);
  const system = (params.get('system') || '').toLowerCase();

  if (system === 'teachers') {
    location.replace('teachers/app.html#/teacher/signup');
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
  setStep(1);
  renderPlans();

  $('next').addEventListener('click', next);
  $('back').addEventListener('click', () => setStep(Math.max(1, state.step - 1)));
  $('start-form').addEventListener('submit', (e) => { e.preventDefault(); send(); });

  if (window.SAH && window.SAH.ready) window.SAH.ready.then(() => { if (state.step === 2) renderPlans(); });
}

boot();
