/* ==========================================================================
   sahlahaly — page behaviour
   - renders the offer list from content.js
   - language switch (Arabic RTL by default, English LTR on demand)
   - the device that morphs phone -> tablet -> laptop every 3 seconds
   - scroll reveals, card tilt, sticky nav
   - boots the WebGL background; the page works fine without it
   ========================================================================== */

import { modules, icons, packages, launchOffer } from './content.js?v=3';
import { initLiquid } from './liquid.js';

const root = document.documentElement;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- render the offer list ---------- */

const VISUALS = {
  book: `<div class="vis vis-book" aria-hidden="true">
      <div class="vb-head"><b><span class="i18n-ar">الحجوزات</span><span class="i18n-en">Bookings</span></b><i></i></div>
      <div class="vb-week"><span>س</span><span>ح</span><span class="on">ن</span><span>ث</span><span>ر</span><span>خ</span><span>ج</span></div>
      <div class="vb-slots"><i class="on">٩</i><i></i><i class="on">١١</i><i class="booked">١٢</i><i></i><i class="on">٣</i></div>
    </div>`,
  menu: `<div class="vis vis-menu" aria-hidden="true">
      <div class="vm-head"><b><span class="i18n-ar">المنيو</span><span class="i18n-en">Menu</span></b><span class="vm-cart"></span></div>
      <div class="vm-row"><span class="vm-thumb"></span><span class="vm-lines"><i></i><i class="short"></i></span><span class="vm-price">٤٥</span></div>
      <div class="vm-row"><span class="vm-thumb alt"></span><span class="vm-lines"><i></i><i class="short"></i></span><span class="vm-price">٧٠</span></div>
      <div class="vm-row"><span class="vm-thumb warm"></span><span class="vm-lines"><i></i><i class="short"></i></span><span class="vm-price">٣٥</span></div>
    </div>`,
  site: `<div class="vis vis-site" aria-hidden="true">
      <div class="vs-bar"><i></i><i></i><i></i><span class="vs-url"></span></div>
      <div class="vs-body"><span class="vs-play"></span><span class="vs-lines"><i></i><i class="short"></i><i class="short"></i></span></div>
      <div class="vs-chips"><i></i><i></i><i></i></div>
    </div>`,
  invite: `<div class="vis vis-invite" aria-hidden="true">
      <div class="vi-card"><span class="vi-bow"></span><i class="vi-kicker"></i><span class="vi-date">١٢ رجب ١٤٤٧</span><span class="vi-date greg">١ يناير ٢٠٢٦</span><i></i><i class="short"></i><span class="vi-seal"></span></div>
      <span class="vi-dot d1"></span><span class="vi-dot d2"></span><span class="vi-dot d3"></span><span class="vi-dot d4"></span><span class="vi-dot d5"></span><span class="vi-dot d6"></span>
    </div>`
};

function renderModules() {
  const grid = document.getElementById('modules-grid');
  if (!grid) return;
  const accents = [
    'rgba(110, 168, 255, 0.55)',
    'rgba(255, 176, 120, 0.45)',
    'rgba(110, 240, 208, 0.42)',
    'rgba(255, 140, 190, 0.44)'
  ];
  grid.innerHTML = modules.map((m, i) => {
    const num = String(i + 1).padStart(2, '0');
    return `
      <article class="card reveal" data-tilt data-system="${m.id}" role="button" tabindex="0"
               data-visual="${m.visual}" data-title-ar="${m.ar.title}" data-title-en="${m.en.title}"
               data-tag-ar="${m.tagline.ar}" data-tag-en="${m.tagline.en}" data-demo="${m.demo || ''}"
               aria-label="${m.en.title}" style="--d:${i}; --a:${accents[i % accents.length]}">
        <div class="card-tile">
          <span class="card-tile-sheen"></span>
          ${VISUALS[m.visual] || ''}
          <span class="card-tile-num">${num}</span>
        </div>
        <div class="card-body">
          <div class="card-top">
            <span class="card-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${icons[m.icon] || ''}</svg>
            </span>
            <span class="card-open" aria-hidden="true">
              <span class="i18n-ar">افتح</span><span class="i18n-en">Open</span>
            </span>
          </div>
          <h3><span class="i18n-ar">${m.ar.title}</span><span class="i18n-en">${m.en.title}</span></h3>
          <p><span class="i18n-ar">${m.ar.desc}</span><span class="i18n-en">${m.en.desc}</span></p>
          ${m.demo ? `<a class="card-demo" href="${m.demo}" target="_blank" rel="noopener"><span class="i18n-ar">شوف دعوة حقيقية</span><span class="i18n-en">See a real invitation</span></a>` : ''}
        </div>
      </article>`;
  }).join('');
}

function renderTicker() {
  const track = document.getElementById('ticker-track');
  if (!track) return;
  const words = modules.map(m => `<span><span class="i18n-ar">${m.ar.title}</span><span class="i18n-en">${m.en.title}</span><i></i></span>`);
  const row = words.join('');
  track.innerHTML = row + row; /* duplicated so the loop is seamless */
}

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

/* ---------- the morphing device ---------- */

function initDevice() {
  const device = document.getElementById('device-frame');
  const stage = document.getElementById('device-stage');
  const dots = document.getElementById('device-dots');
  if (!device) return;

  const states = ['state-phone', 'state-tablet', 'state-laptop'];
  let index = 0;
  let timer = null;

  function paint(next) {
    index = next;
    device.className = `device ${states[index]}`;
    if (dots) {
      Array.from(dots.children).forEach((dot, i) => dot.classList.toggle('on', i === index));
    }
  }

  if (reduceMotion) {
    paint(2);
    return;
  }

  function tick() {
    paint((index + 1) % states.length);
  }
  function start() {
    if (timer) return;
    timer = setInterval(tick, 3000);
  }
  function stop() {
    clearInterval(timer);
    timer = null;
  }

  paint(0);
  if ('IntersectionObserver' in window && stage) {
    new IntersectionObserver((entries) => {
      entries.forEach(entry => (entry.isIntersecting ? start() : stop()));
    }, { threshold: 0.25 }).observe(stage);
  } else {
    start();
  }
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
}

/* ---------- reveals ---------- */

let observer = null;
function watchReveals() {
  const items = document.querySelectorAll('.reveal:not(.in)');
  if (reduceMotion || !('IntersectionObserver' in window)) {
    items.forEach(el => el.classList.add('in'));
    return;
  }
  if (!observer) {
    observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          observer.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.08 });
  }
  items.forEach((el, i) => {
    /* the hero sets its own --d so the entrance runs in sequence */
    if (!el.style.getPropertyValue('--d')) {
      el.style.transitionDelay = `${Math.min(i % 6, 5) * 70}ms`;
    }
    observer.observe(el);
  });
}

/* ---------- card tilt ---------- */

function initTilt() {
  if (reduceMotion || window.matchMedia('(hover: none)').matches) return;
  document.querySelectorAll('[data-tilt]').forEach(card => {
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      card.style.setProperty('--rx', `${(0.5 - py) * 7}deg`);
      card.style.setProperty('--ry', `${(px - 0.5) * 9}deg`);
      card.style.setProperty('--ty', '-6px');
      card.style.setProperty('--mx', `${px * 100}%`);
      card.style.setProperty('--my', `${py * 100}%`);
    });
    card.addEventListener('pointerleave', () => {
      card.style.setProperty('--rx', '0deg');
      card.style.setProperty('--ry', '0deg');
      card.style.setProperty('--ty', '0px');
    });
  });
}


/* ---------- the card opens into the system view ---------- */

function initSystems() {
  const view = document.getElementById('system-view');
  if (!view) return;
  const panel = view.querySelector('.system-panel');
  const mount = document.getElementById('system-mount');
  const title = document.getElementById('sv-title');
  const closeBtn = document.getElementById('system-close');
  let opener = null;
  let closing = false;

  /* the prices live in here, inside the offer the visitor opened, not on the
     section itself: pick a system, see what it costs, start buying */
  /* one price source: the plans table the console writes to. Falls back to
     the number this page shipped with when the table has not answered yet. */
  function planPrice(id, fallback) {
    const v = window.SAH && window.SAH.price ? window.SAH.price(id) : null;
    return v == null ? fallback : v;
  }

  function priceBlock(system) {
    /* teacher sites are the one system with a published price list: it is the
       subscription the teachers app already charges, so it is read from there
       and not invented here */
    if (system === 'teachers') {
      /* the price list comes from the plans table when the console has one,
         so the owner changes a number there and this list follows */
      const live = (window.SAH && window.SAH.byProduct('teachers')) || [];
      const rows = (live.length
        ? live.map(p => ({ ar: p.name_ar, en: p.name_en || '', price: Number(p.price_egp) }))
        : [
            { ar: '٣٠ طالب', en: '30 students', price: 149 },
            { ar: '١٠٠ طالب', en: '100 students', price: 249 },
            { ar: '٣٠٠ طالب', en: '300 students', price: 449 },
            { ar: '١٠٠٠ طالب', en: '1000 students', price: 699 }
          ]).map(p => `
          <div class="sp-row sp-row-static">
            <span class="sp-name"><span class="i18n-ar">${p.ar}</span><span class="i18n-en">${p.en}</span></span>
            <span class="sp-live"><span class="i18n-ar">اشتراك شهري</span><span class="i18n-en">monthly</span></span>
            <span class="sp-price">${p.price}<em>ج.م</em></span>
          </div>`).join('');
      return `<div class="system-price">
        <span class="sp-kicker"><span class="i18n-ar">الأسعار</span><span class="i18n-en">Prices</span></span>
        ${rows}
        <p class="sp-launch"><span class="i18n-ar">كل المميزات مفتوحة في كل الباقات، والفرق بس عدد الطلاب. التفعيل بعد ما التحويل يتشاف.</span><span class="i18n-en">Every feature is open on every plan, and only the number of students changes. Activation follows the transfer.</span></p>
        <a class="btn btn-solid sp-buy" href="teachers/app.html#/teacher/signup"><span class="i18n-ar">افتح نظام المدرسين</span><span class="i18n-en">Open the teachers system</span></a>
      </div>`;
    }
    /* only features that are already built are listed here: anything still in
       the queue stays off the card until it exists */
    if (system === 'menu') {
      const tiers = [
        { id: 'menu_basic', ar: 'أساسي', en: 'Basic', price: 299, items: ['منيو بالصور والأسعار', 'طلبات من الصفحة', 'شاشة مطبخ للطلبات'] },
        { id: 'menu_pro', ar: 'برو', en: 'Pro', price: 499, items: ['كل حاجة في أساسي', 'إثبات التحويل (صورة مع الطلب)', 'تقرير آخر اليوم', 'نسخة إنجليزي من المنيو'] }
      ].map(t => Object.assign({}, t, { price: planPrice(t.id, t.price) })).map(t => `
          <div class="sp-tier">
            <div class="sp-row sp-row-static">
              <span class="sp-name"><span class="i18n-ar">${t.ar}</span><span class="i18n-en">${t.en}</span></span>
              <span class="sp-live"><span class="i18n-ar">اشتراك شهري</span><span class="i18n-en">monthly</span></span>
              <span class="sp-price">${t.price}<em>ج.م</em></span>
            </div>
            <ul class="sp-feats">${t.items.map(x => `<li>${x}</li>`).join('')}</ul>
          </div>`).join('');
      return `<div class="system-price">
        <span class="sp-kicker"><span class="i18n-ar">الأسعار</span><span class="i18n-en">Prices</span></span>
        ${tiers}
      </div>`;
    }
    if (system === 'bookings') {
      return `<div class="system-price">
        <span class="sp-kicker"><span class="i18n-ar">السعر</span><span class="i18n-en">Price</span></span>
        <div class="sp-row sp-row-static">
          <span class="sp-name"><span class="i18n-ar">نظام الحجوزات</span><span class="i18n-en">Bookings</span></span>
          <span class="sp-live"><span class="i18n-ar">اشتراك شهري</span><span class="i18n-en">monthly</span></span>
          <span class="sp-price">${planPrice('bookings_monthly', 249)}<em>ج.م</em></span>
        </div>
        <p class="sp-launch"><span class="i18n-ar">سعر واحد شهري، من غير عقود.</span><span class="i18n-en">One monthly price, no contracts.</span></p>
      </div>`;
    }
    const rows = packages.map(p => `
          <a class="sp-row" href="buy.html?system=invites&pack=${p.id}">
            <span class="sp-name">${p.ar}</span>
            <span class="sp-live"><span class="i18n-ar">دفعة واحدة · ${p.live.ar}</span><span class="i18n-en">One-time · ${p.live.en}</span></span>
            <span class="sp-price">${planPrice('invite_' + p.id, p.price)}<em>ج.م</em></span>
          </a>`).join('');
    return `<div class="system-price">
        <span class="sp-kicker"><span class="i18n-ar">الأسعار</span><span class="i18n-en">Prices</span></span>
        ${rows}
        <p class="sp-launch"><span class="i18n-ar">أول ${launchOffer.spots} دعوات بنص السعر: ${packages.map(p => p.launch).join(' / ')} ج.م</span><span class="i18n-en">The first ${launchOffer.spots} invitations are half price: ${packages.map(p => p.launch).join(' / ')} EGP</span></p>
        <a class="btn btn-solid sp-buy" href="buy.html?system=invites"><span class="i18n-ar">اختار وابدأ الشراء</span><span class="i18n-en">Pick one and start</span></a>
      </div>`;
  }

  /* the invitation, as the guest receives it: shown in the panel so the thing
     being priced is the thing on screen */
  const INVITE_CARD = `<div class="of-invite">
      <div class="of-invite-card">
        <span class="of-invite-kicker">دعوة زفاف</span>
        <span class="of-invite-names">طارق <i>✦</i> ياسمين</span>
        <span class="of-invite-date">٧ محرم ١٤٤٩</span>
        <span class="of-invite-greg">١٢ يونيو ٢٠٢٧</span>
        <span class="of-invite-venue">قاعة اللؤلؤة الكبرى · الإسكندرية</span>
        <span class="of-invite-rsvp">افتح الدعوة</span>
        <span class="of-invite-seal"></span>
      </div>
    </div>`;

  function fill(card) {
    const d = card.dataset;
    const visual = d.visual || 'book';
    const demo = d.demo || '';
    const heroHtml = d.system === 'invites' ? INVITE_CARD : (VISUALS[visual] || '');
    title.innerHTML = `<span class="i18n-ar">${d.titleAr}</span><span class="i18n-en">${d.titleEn}</span>`;
    mount.dataset.system = d.system || '';
    mount.innerHTML = `
      <div class="system-hero">${heroHtml}</div>
      <div class="system-info">
        <span class="system-state ${demo ? 'is-live' : ''}">${demo
          ? '<span class="i18n-ar">نموذج شغال</span><span class="i18n-en">A working sample</span>'
          : '<span class="i18n-ar">نسخة تجريبية قيد التجهيز</span><span class="i18n-en">Trial version in preparation</span>'}</span>
        <h3 class="system-line"><span class="i18n-ar">${d.titleAr}</span><span class="i18n-en">${d.titleEn}</span></h3>
        <p class="system-sub"><span class="i18n-ar">${d.tagAr}</span><span class="i18n-en">${d.tagEn}</span></p>
        ${priceBlock(d.system || '')}
        <p class="system-note">${demo
          ? '<span class="i18n-ar">دي دعوة حقيقية شغالة. افتحها من موبايلك وجرب التأكيد والعدّاد بنفسك.</span><span class="i18n-en">A real working invitation. Open it on your phone and try the RSVP and the countdown yourself.</span>'
          : '<span class="i18n-ar">دي معاينة لشكل النظام. النسخة التجريبية الشغالة قيد التجهيز، وبنبعتلك العرض الكامل على واتساب.</span><span class="i18n-en">This is a preview of how the system looks. The working trial is in preparation, and we send you the full offer on WhatsApp.</span>'}</p>
        <div class="system-actions">
          ${demo ? `<a class="btn btn-solid" href="${demo}"><span class="i18n-ar">شوف دعوة حقيقية</span><span class="i18n-en">See a real invitation</span></a>` : ''}
          <a class="btn ${demo ? 'btn-glass' : 'btn-solid'}" href="https://wa.me/201289301046" target="_blank" rel="noopener noreferrer">
            <span class="i18n-ar">اطلبه على واتساب</span><span class="i18n-en">Order it on WhatsApp</span>
          </a>
          <button class="btn btn-glass" type="button" id="system-back">
            <span class="i18n-ar">رجوع</span><span class="i18n-en">Back</span>
          </button>
        </div>
      </div>`;
  }

  function open(card) {
    if (!card.dataset.system) return;
    opener = card;
    fill(card);
    view.hidden = false;
    document.body.style.overflow = 'hidden';
    const r = card.getBoundingClientRect();
    const pr = panel.getBoundingClientRect();
    const dx = (r.left + r.width / 2) - (pr.left + pr.width / 2);
    const dy = (r.top + r.height / 2) - (pr.top + pr.height / 2);
    const sx = Math.max(r.width / pr.width, 0.16);
    const sy = Math.max(r.height / pr.height, 0.16);
    panel.style.transition = 'none';
    panel.style.transform = `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`;
    panel.style.opacity = '0.25';
    requestAnimationFrame(() => {
      panel.style.transition = '';
      panel.style.transform = 'none';
      panel.style.opacity = '1';
      closeBtn.focus({ preventScroll: true });
    });
  }

  function close() {
    if (view.hidden || closing) return;
    closing = true;
    const card = opener;
    if (card) {
      const r = card.getBoundingClientRect();
      const pr = panel.getBoundingClientRect();
      const dx = (r.left + r.width / 2) - (pr.left + pr.width / 2);
      const dy = (r.top + r.height / 2) - (pr.top + pr.height / 2);
      panel.style.transform = `translate(${dx}px, ${dy}px) scale(${Math.max(r.width / pr.width, 0.16)}, ${Math.max(r.height / pr.height, 0.16)})`;
      panel.style.opacity = '0.2';
    }
    setTimeout(() => {
      view.hidden = true;
      document.body.style.overflow = '';
      panel.style.transition = 'none';
      panel.style.transform = 'none';
      panel.style.opacity = '';
      closing = false;
      if (card) card.focus({ preventScroll: true });
    }, 420);
  }

  document.querySelectorAll('[data-system]').forEach(card => {
    if (card.closest('.system-view')) return;
    card.addEventListener('click', (e) => {
      if (e.target.closest('a')) return; /* the demo link inside the card goes to the demo */
      open(card);
    });
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(card); }
    });
  });

  view.addEventListener('click', (e) => {
    if (e.target.dataset.close || e.target.closest('#system-back')) close();
  });
  closeBtn.addEventListener('click', close);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
}

/* ---------- nav ---------- */

function initNav() {
  const nav = document.getElementById('nav');
  if (!nav) return;
  const onScroll = () => nav.classList.toggle('is-stuck', window.scrollY > 24);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
}

/* ---------- the entrance sound ----------
   Browsers keep audio silent until the visitor touches the page, so the sound
   waits for the first tap, key or scroll instead of trying to autoplay. It plays
   once, quietly, and never holds the page up. */

function initEntranceSound() {
  if (reduceMotion) return;
  const audio = new Audio('assets/enter.wav');
  audio.preload = 'auto';
  audio.volume = 0.18;
  let played = false;
  const events = ['pointerdown', 'keydown', 'touchstart', 'scroll'];
  function fire() {
    if (played) return;
    played = true;
    events.forEach(name => window.removeEventListener(name, fire));
    const attempt = audio.play();
    if (attempt && typeof attempt.catch === 'function') attempt.catch(() => {});
  }
  events.forEach(name => window.addEventListener(name, fire, { passive: true }));
}

/* ---------- boot ---------- */

function initProgress() {
  const bar = document.getElementById('progress');
  if (!bar) return;
  const onScroll = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    bar.style.setProperty('--p', max > 0 ? Math.min(window.scrollY / max, 1) : 0);
  };
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
}

function boot() {
  renderModules();
  renderTicker();
  initLang();
  initNav();
  initDevice();
  watchReveals();
  initTilt();
  initProgress();
  initSystems();
  initEntranceSound();

  const year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();

  if (document.getElementById('liquid')) {
    try { initLiquid(); } catch (e) { /* the CSS gradient stays as the background */ }
  }

  if (document.getElementById('gl')) {
    import('./scene.js')
      .then(mod => mod.initScene())
      .catch(() => root.classList.add('no-gl'));
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
