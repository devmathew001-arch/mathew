/* ==========================================================================
   sahlahaly — buy page
   The order is assembled in the browser and handed to WhatsApp as a ready
   message to the support number, with the same text offered as an email link
   underneath. Nothing is charged here, no licence key is issued, and no
   backend is invented: the page prepares the message and shows the order
   reference the customer quotes back to us.
   ========================================================================== */

import { modules, packages, launchOffer, bulk } from './content.js?v=2';

const SB_URL = 'https://dgtqkiqvhqjxdbqrgjvp.supabase.co';
const SB_KEY = 'sb_publishable_soqqTER_J7m1LYxsc6o1xw_WjPbCJyB';

const root = document.documentElement;
const MAIL_TO = 'support@sahlahaly.com';
const WA_NUMBER = '201289301046';
const DRAFT_KEY = 'sahlahaly-order-draft';

/* ---------- language ---------- */

const STORE_KEY = 'sahlahaly-lang';

function setLang(lang) {
  const next = lang === 'en' ? 'en' : 'ar';
  root.lang = next;
  root.dir = next === 'en' ? 'ltr' : 'rtl';
  const label = document.getElementById('lang-label');
  if (label) label.textContent = next === 'en' ? 'عربي' : 'EN';
  try { localStorage.setItem(STORE_KEY, next); } catch (e) { /* private mode */ }
}

function initLang() {
  let saved = null;
  try { saved = localStorage.getItem(STORE_KEY); } catch (e) { /* ignore */ }
  setLang(saved || 'ar');
  const btn = document.getElementById('lang');
  if (btn) btn.addEventListener('click', () => setLang(root.lang === 'ar' ? 'en' : 'ar'));
}

/* ---------- what can be ordered ---------- */

function renderPick() {
  const box = document.getElementById('pick');
  if (!box) return;

  const rows = modules.map(m => ({
    id: m.id,
    ar: m.ar.title,
    en: m.en.title,
    soon: false,
    subAr: '',
    subEn: ''
  }));

  /* the big numbers are their own path: priced by count, so a quote */
  rows.push({
    id: 'bulk',
    ar: 'دعوات بالجملة',
    en: 'Bulk invitations',
    soon: false,
    subAr: `${bulk.minGuests} دعوة أو أكثر — حسب العدد، اطلب عرض سعر`,
    subEn: `${bulk.minGuests} invitations or more — priced by count, ask for a quote`
  });

  box.innerHTML = rows.map((row, i) => `
    <label class="pick-item">
      <input type="radio" name="system" value="${row.id}" ${i === 0 ? 'checked' : ''} />
      <span class="pick-text">
        <span class="pick-name"><span class="i18n-ar">${row.ar}</span><span class="i18n-en">${row.en}</span></span>
        <span class="pick-sub"><span class="i18n-ar">${row.subAr}</span><span class="i18n-en">${row.subEn}</span></span>
      </span>
    </label>`).join('');

  if (!box.dataset.wired) { box.dataset.wired = '1'; box.addEventListener('change', syncMode); }
  syncMode();
}

/* ---------- the packages ---------- */

let chosenPack = null;
let fromQuery = false;

function renderPacks() {
  const grid = document.getElementById('packs-grid');
  if (!grid) return;

  const onOffer = launchOffer.left > 0;
  grid.innerHTML = packages.map((pack) => {
    const now = onOffer ? pack.launch : pack.price;
    return `
    <article class="pack" data-pack="${pack.id}">
      ${onOffer ? `<span class="pack-badge"><span class="i18n-ar">عرض الافتتاح</span><span class="i18n-en">Launch offer</span></span>` : ''}
      <h3><span class="i18n-ar">${pack.ar}</span><span class="i18n-en">${pack.en}</span></h3>
      <p class="pack-price">
        <span class="pack-now">${now}</span>
        ${onOffer ? `<s class="pack-was">${pack.price}</s>` : ''}
        <span class="pack-cur"><span class="i18n-ar">ج.م</span><span class="i18n-en">EGP</span></span>
      </p>
      <ul class="pack-items">
        ${pack.items.map(it => `<li><span class="i18n-ar">${it.ar}</span><span class="i18n-en">${it.en}</span></li>`).join('')}
      </ul>
      <p class="pack-live"><span class="i18n-ar">${pack.live.ar}</span><span class="i18n-en">${pack.live.en}</span></p>
      <button class="btn btn-glass pack-btn" type="button" data-pack="${pack.id}">
        <span class="i18n-ar">اطلب ${pack.ar}</span>
        <span class="i18n-en">Order ${pack.en}</span>
      </button>
    </article>`;
  }).join('');

  const spots = document.getElementById('spots');
  const spotsEn = document.getElementById('spots-en');
  if (spots) spots.textContent = String(launchOffer.left);
  if (spotsEn) spotsEn.textContent = String(launchOffer.left);
  const ribbon = document.getElementById('launch');
  if (ribbon && !onOffer) ribbon.hidden = true;

  if (!grid.dataset.wired) {
    grid.dataset.wired = '1';
    grid.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-pack]');
      if (!btn) return;
      pickPack(btn.dataset.pack);
    });
  }
}

function packById(id) {
  return packages.find(p => p.id === id) || null;
}

function showChip(pack) {
  const chip = document.getElementById('pack-chip');
  if (!chip) return;
  const onOffer = launchOffer.left > 0;
  const now = onOffer ? pack.launch : pack.price;
  chip.innerHTML = `
      <span class="i18n-ar">الباقة المختارة: <b>${pack.ar}</b> — <b>${now} ج.م</b>${onOffer ? ` (بدل <s>${pack.price}</s>)` : ''}</span>
      <span class="i18n-en">Chosen package: <b>${pack.en}</b> — <b>${now} EGP</b>${onOffer ? ` (was <s>${pack.price}</s>)` : ''}</span>`;
  chip.hidden = false;
}

function pickPack(id) {
  const pack = packById(id);
  if (!pack) return;

  chosenPack = id;
  const radio = document.querySelector('input[name="system"][value="invites"]');
  if (radio) radio.checked = true;
  syncMode();
  showChip(pack);

  const form = document.getElementById('order-form');
  if (form) form.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ---------- what the form asks for ---------- */

/* the panel sends people here with their choice already made */
function applyQuery() {
  let q = null;
  try { q = new URLSearchParams(location.search); } catch (e) { return; }
  const sys = q.get('system');
  const packId = q.get('pack');
  if (sys) {
    const radio = document.querySelector(`input[name="system"][value="${sys}"]`);
    if (radio) { radio.checked = true; fromQuery = true; }
  }
  if (packId) {
    const pack = packById(packId);
    if (pack) {
      chosenPack = packId;
      const radio = document.querySelector('input[name="system"][value="invites"]');
      if (radio) { radio.checked = true; fromQuery = true; }
    }
  }
  syncMode();
  if (chosenPack && pickedSystem() === 'invites') showChip(packById(chosenPack));
}

function pickedSystem() {
  const picked = document.querySelector('input[name="system"]:checked');
  return picked ? picked.value : '';
}

function syncMode() {
  const isBulk = pickedSystem() === 'bulk';
  const bulkBox = document.getElementById('bulk-fields');
  if (bulkBox) bulkBox.hidden = !isBulk;

  /* a quote and an invitation come from a couple, not a business */
  const business = document.getElementById('f-business');
  if (business) business.hidden = isBulk || pickedSystem() === 'invites';

  const subAr = document.getElementById('submit-ar');
  const subEn = document.getElementById('submit-en');
  if (subAr) subAr.textContent = isBulk ? 'اطلب عرض سعر على واتساب' : 'ابعت الطلب على واتساب';
  if (subEn) subEn.textContent = isBulk ? 'Ask for a quote on WhatsApp' : 'Send the order on WhatsApp';

  const chip = document.getElementById('pack-chip');
  if (chip && isBulk) chip.hidden = true;
  if (!isBulk && chosenPack) {
    const pack = packById(chosenPack);
    if (pack && pickedSystem() === 'invites') {
      if (chip) chip.hidden = false;
    } else if (chip) {
      chip.hidden = true;
    }
  }
}

/* ---------- order ---------- */


function systemLabel(id) {
  const m = modules.find(x => x.id === id);
  return m ? `${m.ar.title} / ${m.en.title}` : id;
}

/* a field that stops the order has to say so, in place */
function clearErrors(form) {
  form.querySelectorAll('.field-err').forEach((el) => el.remove());
  form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
}

function markError(el, ar, en) {
  if (!el) return;
  el.setAttribute('aria-invalid', 'true');
  const p = document.createElement('p');
  p.className = 'field-err';
  p.innerHTML = `<span class="i18n-ar">${ar}</span><span class="i18n-en">${en}</span>`;
  const block = el.closest('.field-block') || el.parentNode;
  block.appendChild(p);
}

function showFirst(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const block = el.closest('.field-block') || el;
  block.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.focus({ preventScroll: true });
}

function initForm() {
  const form = document.getElementById('order-form');
  const done = document.getElementById('done');
  const mailEl = document.getElementById('mail-fallback');
  if (!form) return;

  const fields = ['name', 'business', 'phone', 'email', 'notes'];

  /* the draft survives a reload, a closed tab or a dead battery */
  function saveDraft() {
    const draft = {};
    fields.forEach((k) => { const el = document.getElementById(k); if (el) draft[k] = el.value; });
    const picked = document.querySelector('input[name="system"]:checked');
    if (picked) draft.system = picked.value;
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch (e) { /* private mode */ }
  }

  function loadDraft() {
    let draft = null;
    try { draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch (e) { return; }
    if (!draft) return;
    fields.forEach((k) => { const el = document.getElementById(k); if (el && draft[k]) el.value = draft[k]; });
    if (draft.system && !fromQuery) {
      const radio = document.querySelector(`input[name="system"][value="${draft.system}"]`);
      if (radio) radio.checked = true;
    }
  }

  loadDraft();
  wirePayMethod();
  form.addEventListener('input', (event) => {
    saveDraft();
    const el = event.target;
    if (el && el.getAttribute && el.getAttribute('aria-invalid')) {
      el.removeAttribute('aria-invalid');
      const block = el.closest('.field-block');
      const err = block && block.querySelector('.field-err');
      if (err) err.remove();
    }
  });
  form.addEventListener('change', saveDraft);

  form.addEventListener('submit', (event) => {
    event.preventDefault();

    const get = (id) => (document.getElementById(id)?.value || '').trim();
    const picked = document.querySelector('input[name="system"]:checked');
    const data = {
      name: get('name'),
      business: get('business'),
      phone: get('phone'),
      email: get('email'),
      notes: get('notes'),
      system: picked ? picked.value : ''
    };

    const isBulk = data.system === 'bulk';
    const isInvites = data.system === 'invites';
    const guests = isBulk ? Number(get('guests')) : 0;
    const eventDate = isBulk ? get('event-date') : '';

    clearErrors(form);

    /* a couple ordering an invitation has no business name and no inbox yet,
       so the invitation asks for a name and a number and nothing more */
    const required = (isBulk || isInvites) ? ['name', 'phone'] : ['name', 'business', 'phone', 'email'];
    const missing = required.filter((k) => !data[k]);
    if (missing.length) {
      missing.forEach((k) => markError(document.getElementById(k), 'الحقل ده مطلوب', 'This field is required'));
      showFirst(missing[0]);
      return;
    }
    if (isBulk && !(guests >= bulk.minGuests)) {
      markError(document.getElementById('guests'), `محتاجين ${bulk.minGuests} دعوة أو أكثر`, `We need ${bulk.minGuests} invitations or more`);
      showFirst('guests');
      return;
    }
    if (!isBulk && data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email)) {
      markError(document.getElementById('email'), 'الإيميل مش مظبوط', 'That email does not look right');
      showFirst('email');
      return;
    }

    const pack = !isBulk && data.system === 'invites' ? packById(chosenPack) : null;
    const onOffer = launchOffer.left > 0;

    const payMethod = (document.querySelector('input[name="pay"]:checked') || {}).value || 'wa';
    if (payMethod === 'transfer') {
      sendTransfer(data);
      return;
    }

    /* one readable line per fact, so the message reads like an order and not a wall */
    const lines = isBulk
      ? [
          'طلب عرض سعر — دعوات بالجملة — سهلها لي',
          '',
          `عدد الدعوات: ${guests}`,
          eventDate ? `تاريخ المناسبة: ${eventDate}` : null,
          `الاسم: ${data.name}`,
          `الموبايل: ${data.phone}`,
          data.business ? `النشاط: ${data.business}` : null,
          data.email ? `الإيميل: ${data.email}` : null,
          data.notes ? `ملاحظات: ${data.notes}` : null,
          '',
          'السعر بيتحدد حسب العدد، فمحتاج عرض سعر.',
          'الطلب جاي من صفحة الشراء على موقع سهلها لي.'
        ].filter(line => line !== null)
      : [
          'طلب شراء نظام — سهلها لي',
          '',
          `النظام: ${systemLabel(data.system)}`,
          pack ? `الباقة: ${pack.ar} — ${onOffer ? pack.launch : pack.price} ج.م${onOffer ? ` (عرض الافتتاح، بدل ${pack.price})` : ''}` : null,
          `الاسم: ${data.name}`,
          data.business ? `النشاط: ${data.business}` : null,
          `الموبايل: ${data.phone}`,
          data.email ? `الإيميل: ${data.email}` : null,
          data.notes ? `ملاحظات: ${data.notes}` : null,
          '',
          'الطلب جاي من صفحة الشراء على موقع سهلها لي.'
        ].filter(line => line !== null);

    const text = lines.join('\n');
    const subject = `${isBulk ? 'طلب عرض سعر' : 'طلب شراء نظام'} — سهلها لي`;
    const waUrl = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(text)}`;
    const mailUrl = `mailto:${MAIL_TO}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;

    const doneHead = document.getElementById('done-head');
    if (doneHead) {
      doneHead.innerHTML = isBulk
        ? '<span class="i18n-ar">افتح واتساب وابعت طلب عرض السعر</span><span class="i18n-en">Open WhatsApp and send the quote request</span>'
        : '<span class="i18n-ar">افتح واتساب وابعت الرسالة</span><span class="i18n-en">Open WhatsApp and send the message</span>';
    }

    if (mailEl) mailEl.href = mailUrl;
    if (done) done.classList.add('is-open');

    /* WhatsApp is the primary route: it works with no mail client set up */
    const opened = window.open(waUrl, '_blank', 'noopener');
    if (!opened) window.location.href = waUrl;
  });
}

/* ---------- transfer as a payment method ---------- */
/* The amount is never taken from this page. The order is created by a
   function on the server that reads the price of the chosen plan row and
   issues the one storage path the proof may be uploaded to. */

function bankDetails() {
  const t = (window.SAH && window.SAH.settings && window.SAH.settings.transfer) || null;
  if (!t || (!t.bank_name && !t.account_number && !t.instapay)) return null;
  return t;
}

const PRODUCT_OF_SYSTEM = { invites: 'invites', menu: 'menu', bookings: 'bookings', teachers: 'teachers' };

function plansFor(system) {
  const product = PRODUCT_OF_SYSTEM[system];
  if (!product || !window.SAH || !window.SAH.byProduct) return [];
  return window.SAH.byProduct(product) || [];
}

function wirePayMethod() {
  const box = document.getElementById('transfer-box');
  const radios = document.querySelectorAll('input[name="pay"]');
  if (!box || !radios.length) return;

  const planSelect = document.getElementById('pay-plan');
  const amountOut = document.getElementById('pay-amount');

  const fillPlans = () => {
    const system = pickedSystem();
    const plans = plansFor(system);
    planSelect.innerHTML = plans.length
      ? plans.map(p => '<option value="' + p.id + '" data-price="' + p.price_egp + '">' +
          String(p.name_ar).replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c]) +
          ' — ' + p.price_egp + ' ج.م ' + (p.billing === 'month' ? 'شهري' : 'مرة واحدة') + '</option>').join('')
      : '<option value="">مفيش باقة متاحة للنظام ده</option>';
    if (system === 'invites' && chosenPack && planSelect.querySelector('option[value="invite_' + chosenPack + '"]')) {
      planSelect.value = 'invite_' + chosenPack;
    }
    showAmount();
  };

  const showAmount = () => {
    const opt = planSelect.options[planSelect.selectedIndex];
    amountOut.textContent = opt && opt.dataset.price ? opt.dataset.price : '—';
  };

  const paint = () => {
    const system = pickedSystem();
    const transferOk = !!PRODUCT_OF_SYSTEM[system] && plansFor(system).length > 0 && !!bankDetails();
    const chosen = (document.querySelector('input[name="pay"]:checked') || {}).value === 'transfer';
    const transferRadio = document.querySelector('input[name="pay"][value="transfer"]');
    if (transferRadio) {
      transferRadio.disabled = !transferOk;
      if (!transferOk && chosen) {
        const wa = document.querySelector('input[name="pay"][value="wa"]');
        if (wa) wa.checked = true;
      }
    }
    const on = chosen && transferOk;
    box.hidden = !on;
    const subAr = document.getElementById('submit-ar');
    const subEn = document.getElementById('submit-en');
    if (subAr) subAr.textContent = on ? 'ابعت الطلب مع إثبات التحويل' : 'ابعت الطلب على واتساب';
    if (subEn) subEn.textContent = on ? 'Send the order with the transfer proof' : 'Send the order on WhatsApp';
    if (!on) return;

    fillPlans();

    const t = bankDetails();
    const info = document.getElementById('bank-info');
    if (info) {
      info.innerHTML = t
        ? ['bank_name', 'account_name', 'account_number', 'instapay']
            .filter(k => t[k])
            .map(k => '<div class="bank-line"><span>' +
              ({ bank_name: 'البنك', account_name: 'اسم الحساب', account_number: 'رقم الحساب', instapay: 'إنستاباي' })[k] +
              '</span><b dir="ltr">' + String(t[k]).replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c]) + '</b></div>')
            .join('') + (t.note ? '<p class="buy-hint">' + String(t.note).replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c]) + '</p>' : '')
        : '';
    }
  };

  radios.forEach(r => r.addEventListener('change', paint));
  planSelect.addEventListener('change', showAmount);
  document.querySelectorAll('input[name="system"]').forEach(r => r.addEventListener('change', paint));
  if (window.SAH && window.SAH.ready) window.SAH.ready.then(paint);
  paint();
}

function payFail(msg) {
  const err = document.getElementById('pay-err');
  const btn = document.querySelector('#order-form button[type="submit"]');
  if (err) { err.hidden = false; err.textContent = msg; }
  if (btn) {
    btn.disabled = false;
    btn.innerHTML = '<span class="i18n-ar">ابعت الطلب مع إثبات التحويل</span><span class="i18n-en">Send the order with the transfer proof</span>';
  }
}

async function sendTransfer(data) {
  const err = document.getElementById('pay-err');
  const fileEl = document.getElementById('proof');
  const file = fileEl && fileEl.files ? fileEl.files[0] : null;
  const planEl = document.getElementById('pay-plan');
  const planId = planEl ? planEl.value : '';
  const reference = ((document.getElementById('ref') || {}).value || '').trim();
  const btn = document.querySelector('#order-form button[type="submit"]');

  if (err) err.hidden = true;
  if (!bankDetails()) { payFail('التحويل مش جاهز عندنا لسه — ابعت الطلب على واتساب وهنبعتلك البيانات.'); return; }
  if (!planId) { payFail('اختار الباقة الأول.'); return; }
  if (!file) { payFail('ارفع صورة التحويل الأول.'); return; }
  if (file.size > 8 * 1024 * 1024) { payFail('الصورة كبيرة. خليها أقل من 8 ميجا.'); return; }
  if (['image/png', 'image/jpeg', 'image/webp', 'application/pdf'].indexOf(file.type) === -1) {
    payFail('الصورة لازم تكون PNG أو JPG أو WEBP أو PDF.');
    return;
  }

  if (btn) { btn.disabled = true; btn.textContent = 'بيبعث…'; }

  try {
    const res = await fetch(SB_URL + '/rest/v1/rpc/start_transfer_order', {
      method: 'POST',
      headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        p_plan_id: planId,
        p_name: data.name,
        p_contact: data.phone,
        p_email: data.email || null,
        p_notes: data.notes || null,
        p_reference: reference || null
      })
    });
    if (!res.ok) {
      const text = await res.text();
      if (text.indexOf('too_many_orders') > -1) { payFail('فيه طلبات كتير بنفس الرقم النهاردة. كلّمنا على واتساب.'); return; }
      if (text.indexOf('unknown_plan') > -1) { payFail('الباقة دي مش متاحة دلوقتي. اختار باقة تانية.'); return; }
      throw new Error('order ' + res.status);
    }
    const order = await res.json();

    const up = await fetch(SB_URL + '/storage/v1/object/transfer-proofs/' + order.proof_path, {
      method: 'POST',
      headers: {
        apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY,
        'Content-Type': file.type, 'x-upsert': 'false'
      },
      body: file
    });
    if (!up.ok) throw new Error('upload ' + up.status);

    await fetch(SB_URL + '/rest/v1/rpc/attach_proof', {
      method: 'POST',
      headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_payment_id: order.payment_id })
    }).catch(() => null);

    const id = String(order.payment_id || '').slice(0, 8).toUpperCase();
    const done = document.getElementById('done');
    const head = document.getElementById('done-head');
    const text = done && done.querySelector('p');
    if (head) head.innerHTML = '<span class="i18n-ar">وصلنا طلبك وإثبات التحويل</span><span class="i18n-en">Your order and the transfer proof are in</span>';
    if (text) text.innerHTML = '<span class="i18n-ar">رقم الطلب <b dir="ltr">' + id + '</b> — ' + order.plan_label + ' بمبلغ <b>' + order.amount + ' ج.م</b>. الطلب مستني موافقة المالك على التحويل، وأول ما يتقبل هيوصلك تأكيد على ' +
      String(data.phone || data.email || '') + '.</span><span class="i18n-en">Order <b dir="ltr">' + id + '</b> — ' + order.plan_label + ' for <b>' + order.amount + ' EGP</b>. It is waiting for the owner to approve the transfer, and you get a confirmation on ' +
      String(data.phone || data.email || '') + ' as soon as it is accepted.</span>';
    if (done) { done.classList.add('is-open'); done.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<span class="i18n-ar">ابعت الطلب مع إثبات التحويل</span><span class="i18n-en">Send the order with the transfer proof</span>';
    }
  } catch (e) {
    payFail('مش عارف أبعت الطلب دلوقتي. جرّب تاني، أو ابعت على واتساب وهنعمله بإيدينا.');
  }
}

/* ---------- boot ---------- */

/* the owner sets the invitation prices in the console; they come from the
   plans table, and the numbers in content.js are only the fallback */
async function applyDbPrices() {
  try {
    if (!window.SAH || !window.SAH.ready) return;
    await window.SAH.ready;
    packages.forEach((pack) => {
      const v = window.SAH.price('invite_' + pack.id);
      if (v != null) pack.price = v;
    });
  } catch (e) { /* the page keeps its own numbers */ }
}

function boot() {
  initLang();
  renderPacks();
  renderPick();
  applyQuery();
  initForm();
  applyDbPrices().then(() => { renderPacks(); if (chosenPack) showChip(packById(chosenPack)); });

  const year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();

  const nav = document.getElementById('nav');
  if (nav) {
    const onScroll = () => nav.classList.toggle('is-stuck', window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  if (document.getElementById('gl')) {
    import('./scene.js').then(mod => mod.initScene()).catch(() => root.classList.add('no-gl'));
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
