/* ==========================================================================
   sahlahaly — buy page
   The order is assembled in the browser and sent from the customer's own mail
   app to the company inbox. Nothing is charged here, no licence key is
   issued, and no backend is invented: the page only prepares the message and
   shows the order reference the customer quotes back to us.
   ========================================================================== */

import { modules, live } from './content.js';

const root = document.documentElement;
const MAIL_TO = 'sahlahaly@zohomail.com';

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

  const rows = [{
    id: live.id,
    ar: live.ar.name,
    en: live.en.name,
    soon: false,
    subAr: 'متاح الآن',
    subEn: 'Available now'
  }].concat(modules.map(m => ({
    id: m.id,
    ar: m.ar.title,
    en: m.en.title,
    soon: true,
    subAr: 'قريباً',
    subEn: 'Coming soon'
  })));

  box.innerHTML = rows.map((row, i) => `
    <label class="pick-item ${row.soon ? 'is-soon' : ''}">
      <input type="radio" name="system" value="${row.id}" ${row.soon ? 'disabled' : (i === 0 ? 'checked' : '')} />
      <span class="pick-text">
        <span class="pick-name"><span class="i18n-ar">${row.ar}</span><span class="i18n-en">${row.en}</span></span>
        <span class="pick-sub"><span class="i18n-ar">${row.subAr}</span><span class="i18n-en">${row.subEn}</span></span>
      </span>
      ${row.soon ? '<span class="pick-state tag"><span class="dot"></span><span class="i18n-ar">قريباً</span><span class="i18n-en">Soon</span></span>' : '<span class="pick-state tag live"><span class="dot"></span><span class="i18n-ar">متاح</span><span class="i18n-en">Live</span></span>'}
    </label>`).join('');
}

/* ---------- order ---------- */

function orderRef() {
  const stamp = Date.now().toString(36).toUpperCase().slice(-5);
  const salt = Math.random().toString(36).toUpperCase().slice(2, 5);
  return `SHL-${stamp}${salt}`;
}

function systemLabel(id) {
  if (id === live.id) return `${live.ar.name} / ${live.en.name}`;
  const m = modules.find(x => x.id === id);
  return m ? `${m.ar.title} / ${m.en.title}` : id;
}

function initForm() {
  const form = document.getElementById('order-form');
  const done = document.getElementById('done');
  const refEl = document.getElementById('order-ref');
  if (!form) return;

  form.addEventListener('submit', (event) => {
    event.preventDefault();

    const get = (id) => (document.getElementById(id)?.value || '').trim();
    const picked = form.querySelector('input[name="system"]:checked');
    const data = {
      name: get('name'),
      business: get('business'),
      phone: get('phone'),
      email: get('email'),
      notes: get('notes'),
      system: picked ? picked.value : ''
    };

    const missing = ['name', 'business', 'phone', 'email', 'system'].filter(k => !data[k]);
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
    const subject = `طلب شراء نظام — سهلهالي — ${ref}`;
    const body = [
      `مرجع الطلب: ${ref}`,
      `النظام: ${systemLabel(data.system)}`,
      '',
      `الاسم: ${data.name}`,
      `النشاط: ${data.business}`,
      `الموبايل: ${data.phone}`,
      `الإيميل: ${data.email}`,
      data.notes ? `ملاحظات: ${data.notes}` : '',
      '',
      'الطلب جاي من صفحة الشراء على موقع سهلهالي.'
    ].filter(Boolean).join('\n');

    if (refEl) refEl.textContent = ref;
    if (done) done.classList.add('is-open');

    window.location.href = `mailto:${MAIL_TO}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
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
