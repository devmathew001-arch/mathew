/* ==========================================================================
   sahlahaly — buy page
   The order is assembled in the browser and handed to WhatsApp as a ready
   message to the support number, with the same text offered as an email link
   underneath. Nothing is charged here, no licence key is issued, and no
   backend is invented: the page prepares the message and shows the order
   reference the customer quotes back to us.
   ========================================================================== */

import { modules, packages, launchOffer, bulk } from './content.js?v=2';

const root = document.documentElement;
const MAIL_TO = 'sahlahaly@zohomail.com';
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

  box.addEventListener('change', syncMode);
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

  grid.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-pack]');
    if (!btn) return;
    pickPack(btn.dataset.pack);
  });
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

    /* one readable line per fact, so the message reads like an order and not a wall */
    const lines = isBulk
      ? [
          'طلب عرض سعر — دعوات بالجملة — سهلهالي',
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
          'الطلب جاي من صفحة الشراء على موقع سهلهالي.'
        ].filter(line => line !== null)
      : [
          'طلب شراء نظام — سهلهالي',
          '',
          `النظام: ${systemLabel(data.system)}`,
          pack ? `الباقة: ${pack.ar} — ${onOffer ? pack.launch : pack.price} ج.م${onOffer ? ` (عرض الافتتاح، بدل ${pack.price})` : ''}` : null,
          `الاسم: ${data.name}`,
          data.business ? `النشاط: ${data.business}` : null,
          `الموبايل: ${data.phone}`,
          data.email ? `الإيميل: ${data.email}` : null,
          data.notes ? `ملاحظات: ${data.notes}` : null,
          '',
          'الطلب جاي من صفحة الشراء على موقع سهلهالي.'
        ].filter(line => line !== null);

    const text = lines.join('\n');
    const subject = `${isBulk ? 'طلب عرض سعر' : 'طلب شراء نظام'} — سهلهالي`;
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

/* ---------- boot ---------- */

function boot() {
  initLang();
  renderPacks();
  renderPick();
  applyQuery();
  initForm();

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
