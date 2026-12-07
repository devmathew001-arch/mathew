/* ==========================================================================
   sahlahaly — buy page
   The order is assembled in the browser and handed to WhatsApp as a ready
   message to the support number, with the same text offered as an email link
   underneath. Nothing is charged here, no licence key is issued, and no
   backend is invented: the page prepares the message and shows the order
   reference the customer quotes back to us.
   ========================================================================== */

import { modules } from './content.js';

const root = document.documentElement;
const MAIL_TO = 'sahlahaly@zohomail.com';
const WA_NUMBER = '201017799018';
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

  box.innerHTML = rows.map((row, i) => `
    <label class="pick-item">
      <input type="radio" name="system" value="${row.id}" ${i === 0 ? 'checked' : ''} />
      <span class="pick-text">
        <span class="pick-name"><span class="i18n-ar">${row.ar}</span><span class="i18n-en">${row.en}</span></span>
        <span class="pick-sub"><span class="i18n-ar">${row.subAr}</span><span class="i18n-en">${row.subEn}</span></span>
      </span>
    </label>`).join('');
}

/* ---------- order ---------- */

function orderRef() {
  const stamp = Date.now().toString(36).toUpperCase().slice(-5);
  const salt = Math.random().toString(36).toUpperCase().slice(2, 5);
  return `SHL-${stamp}${salt}`;
}

function systemLabel(id) {
  const m = modules.find(x => x.id === id);
  return m ? `${m.ar.title} / ${m.en.title}` : id;
}

function initForm() {
  const form = document.getElementById('order-form');
  const done = document.getElementById('done');
  const refEl = document.getElementById('order-ref');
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
    if (draft.system) {
      const radio = document.querySelector(`input[name="system"][value="${draft.system}"]`);
      if (radio) radio.checked = true;
    }
  }

  loadDraft();
  form.addEventListener('input', saveDraft);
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

    const missing = ['name', 'business', 'phone', 'email', 'system'].filter((k) => !data[k]);
    if (missing.length) {
      const first = document.getElementById(missing[0] === 'system' ? 'name' : missing[0]);
      if (first) first.focus();
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email)) {
      document.getElementById('email').focus();
      return;
    }

    const ref = orderRef();
    /* one readable line per fact, so the message reads like an order and not a wall */
    const lines = [
      'طلب شراء نظام — سهلهالي',
      `مرجع الطلب: ${ref}`,
      '',
      `النظام: ${systemLabel(data.system)}`,
      `الاسم: ${data.name}`,
      `النشاط: ${data.business}`,
      `الموبايل: ${data.phone}`,
      `الإيميل: ${data.email}`
    ];
    if (data.notes) lines.push(`ملاحظات: ${data.notes}`);
    lines.push('', 'الطلب جاي من صفحة الشراء على موقع سهلهالي.');

    const text = lines.join('\n');
    const subject = `طلب شراء نظام — سهلهالي — ${ref}`;
    const waUrl = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(text)}`;
    const mailUrl = `mailto:${MAIL_TO}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;

    if (refEl) refEl.textContent = ref;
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
  renderPick();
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
