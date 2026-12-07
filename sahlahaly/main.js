/* ==========================================================================
   sahlahaly — page behaviour
   - renders the offer list from content.js
   - language switch (Arabic RTL by default, English LTR on demand)
   - the device that morphs phone -> tablet -> laptop every 3 seconds
   - scroll reveals, card tilt, sticky nav
   - boots the WebGL background; the page works fine without it
   ========================================================================== */

import { modules, trades, icons } from './content.js';

const root = document.documentElement;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- render the offer list ---------- */

function renderModules() {
  const grid = document.getElementById('modules-grid');
  if (!grid) return;
  grid.innerHTML = modules.map((m, i) => {
    const num = String(i + 1).padStart(2, '0');
    const statusAr = m.status === 'live' ? 'متاح الآن' : 'قريباً';
    const statusEn = m.status === 'live' ? 'Live now' : 'Coming soon';
    return `
      <article class="card reveal" data-tilt>
        <div class="card-top">
          <span class="card-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${icons[m.icon] || ''}</svg>
          </span>
          <span class="card-num">${num}</span>
        </div>
        <h3><span class="i18n-ar">${m.ar.title}</span><span class="i18n-en">${m.en.title}</span></h3>
        <p><span class="i18n-ar">${m.ar.desc}</span><span class="i18n-en">${m.en.desc}</span></p>
        <span class="tag ${m.status === 'live' ? 'live' : ''}">
          <span class="dot" aria-hidden="true"></span>
          <span class="i18n-ar">${statusAr}</span><span class="i18n-en">${statusEn}</span>
        </span>
      </article>`;
  }).join('');
}

function renderTrades() {
  const grid = document.getElementById('trades-grid');
  if (!grid) return;
  grid.innerHTML = trades.map((t, i) => `
    <article class="trade reveal">
      <span class="trade-num">${String(i + 1).padStart(2, '0')}</span>
      <span class="trade-name"><span class="i18n-ar">${t.ar}</span><span class="i18n-en">${t.en}</span></span>
    </article>`).join('');
}

function renderTicker() {
  const track = document.getElementById('ticker-track');
  if (!track) return;
  const words = modules.map(m => `<span><span class="i18n-ar">${m.ar.title}</span><span class="i18n-en">${m.en.title}</span><i></i></span>`)
    .concat(trades.map(t => `<span><span class="i18n-ar">${t.ar}</span><span class="i18n-en">${t.en}</span><i></i></span>`));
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
    el.style.transitionDelay = `${Math.min(i % 6, 5) * 70}ms`;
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

/* ---------- nav ---------- */

function initNav() {
  const nav = document.getElementById('nav');
  if (!nav) return;
  const onScroll = () => nav.classList.toggle('is-stuck', window.scrollY > 24);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
}

/* ---------- boot ---------- */

function boot() {
  renderModules();
  renderTrades();
  renderTicker();
  initLang();
  initNav();
  initDevice();
  watchReveals();
  initTilt();

  const year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();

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
