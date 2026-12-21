/* Powered by Sahlahaly — one quiet line at the bottom of every published page.
   This is also the one place the support phone number and email are written
   down: anything marked data-sz-contact="phone|email|whatsapp" gets its text
   and its link from here, so the number changes once and nowhere else.
   A page that knows its account is on the top package sets window.SZ_HIDE_POWERED
   before this runs (or calls window.szHidePowered()) and the line stays away. */
(function () {
  var BASE = '/sahlahaly/';
  var i = location.pathname.indexOf(BASE);
  var home = i > -1 ? location.pathname.slice(0, i + BASE.length) + '/' : '/';

  /* the single source of truth for how a customer reaches us */
  var CONTACT = {
    phone: '01289301046',
    tel: '+201289301046',
    whatsapp: '201289301046',
    email: 'support@sahlahaly.com',
    support: '/support'
  };
  window.SZ_CONTACT = CONTACT;

  var CSS = '.sz-powered{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:5px 12px;' +
    'text-align:center;padding:16px 12px calc(14px + env(safe-area-inset-bottom));' +
    'font-size:11.5px;letter-spacing:.02em;color:currentColor;opacity:.55;line-height:1.8;' +
    'font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;' +
    /* the home page footer is a stacking context at z-index 2 and its box reaches
       the end of the page; the bar has to paint over it, not under it */
    'position:relative;z-index:5}' +
    '.sz-powered a{color:inherit;text-decoration:none;transition:opacity .2s;white-space:nowrap}' +
    '.sz-powered a:hover,.sz-powered a:focus-visible{opacity:.85;text-decoration:underline}' +
    '.sz-powered .sz-sep{opacity:.45;user-select:none}' +
    '.sz-powered.sz-clear{margin-bottom:70px}' +
    /* on a phone the line wraps; drop the dots so a line never starts with one */
    '@media (max-width:480px){.sz-powered{gap:6px 14px}.sz-powered .sz-sep{display:none}}';

  var bar = null;

  /* fill anything the page marked as a contact link */
  function fillContact() {
    var map = {
      phone: { text: CONTACT.phone, href: 'tel:' + CONTACT.tel, ltr: true },
      tel: { text: CONTACT.tel, href: 'tel:' + CONTACT.tel, ltr: true },
      email: { text: CONTACT.email, href: 'mailto:' + CONTACT.email, ltr: false },
      whatsapp: { text: CONTACT.phone, href: 'https://wa.me/' + CONTACT.whatsapp, ltr: false }
    };
    var nodes = document.querySelectorAll('[data-sz-contact]');
    for (var k = 0; k < nodes.length; k++) {
      var v = map[nodes[k].getAttribute('data-sz-contact')];
      if (!v) continue;
      /* keep any words the page already put inside the link, replace only the bare value */
      if (!nodes[k].textContent.replace(/\s+/g, '')) nodes[k].textContent = v.text;
      nodes[k].setAttribute('href', v.href);
      if (v.ltr) nodes[k].setAttribute('dir', 'ltr');
    }
  }

  function link(href, text, ltr) {
    var a = document.createElement('a');
    a.href = href;
    a.textContent = text;
    if (ltr) a.setAttribute('dir', 'ltr');
    return a;
  }

  function sep() {
    var s = document.createElement('span');
    s.className = 'sz-sep';
    s.setAttribute('aria-hidden', 'true');
    s.textContent = '·';
    return s;
  }

  function mount() {
    fillContact();
    if (window.SZ_HIDE_POWERED) return;
    if (document.querySelector('.sz-powered')) return;
    var st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);

    bar = document.createElement('div');
    bar.className = 'sz-powered';

    /* how to reach us, first, because that is what a stuck customer looks for */
    var phone = link('tel:' + CONTACT.tel, CONTACT.phone, true);
    phone.className = 'sz-phone';
    var mail = link('mailto:' + CONTACT.email, CONTACT.email);
    mail.className = 'sz-mail';
    var prices = link('/prices', 'الأسعار');
    var terms = link('/terms', 'الشروط');
    var contact = link('/contact', 'تواصل');
    var refund = link('/refund', 'الاسترجاع');
    var support = link(CONTACT.support, 'الدعم الفني');
    var homeLink = link(home, 'Powered by Sahlahaly');
    homeLink.setAttribute('aria-label', 'Powered by Sahlahaly');

    bar.appendChild(phone);
    bar.appendChild(sep());
    bar.appendChild(mail);
    bar.appendChild(sep());
    bar.appendChild(prices);
    bar.appendChild(sep());
    bar.appendChild(terms);
    bar.appendChild(sep());
    bar.appendChild(contact);
    bar.appendChild(sep());
    bar.appendChild(refund);
    bar.appendChild(sep());
    bar.appendChild(support);
    bar.appendChild(sep());
    bar.appendChild(homeLink);
    document.body.appendChild(bar);

    /* a fixed bar at the bottom of the screen would sit on top of the line */
    var bottomBar = Array.prototype.some.call(document.body.children, function (c) {
      if (c === bar) return false;
      var cs = getComputedStyle(c);
      if (cs.position !== 'fixed' && cs.position !== 'sticky') return false;
      var r = c.getBoundingClientRect();
      return r.height > 0 && r.bottom >= window.innerHeight - 4 && r.top > window.innerHeight / 2;
    });
    if (bottomBar) bar.classList.add('sz-clear');
  }

  window.szHidePowered = function () {
    window.SZ_HIDE_POWERED = true;
    if (bar && bar.parentNode) bar.parentNode.removeChild(bar);
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();

/* --- Invitation fixes, 2026-12-21 -------------------------------------------
   1) Hijri date line on the invitation designs: it was rendering in the theme's
      calligraphic face (Amiri / Lateef) and sitting hard against the line under
      it. Use the design's modern Arabic face and give it room below.
   2) The same line was invisible on the dark-band designs (rakkas-bands,
      burgundy, olive): a generic `.date.v-stack .hijri` colour rule overrode
      the theme's own colour.
   3) The Google map used the legacy maps.google.com/maps?...&output=embed URL.
      That URL 301s to /maps/embed and the 301 itself carries
      X-Frame-Options: SAMEORIGIN, which Safari (iOS) refuses to frame, so the
      map never loads and the "map is loading" line stays. Load the
      redirect-free embed URL instead, only once the box is on screen.
   Scoped to the invitation pages; nothing here touches other pages.          */
(function () {
  var base = '[data-theme] .date .hijri,[data-theme] .date.v-stack .hijri,[data-theme] .date.v-numeral .hijri';
  var css = base + '{font-family:"Noto Kufi Arabic","Noto Sans Arabic",sans-serif!important;font-style:normal!important;font-weight:500!important;letter-spacing:0!important;line-height:1.55!important;margin:0 0 6px!important;padding:0!important}'
    + '[data-theme="cairo-grid"] .date .hijri,[data-theme="cairo-grid"] .date.v-stack .hijri,[data-theme="cairo-grid"] .date.v-numeral .hijri{font-family:"Cairo",sans-serif!important}'
    + '[data-theme="messiri-split"] .date .hijri,[data-theme="messiri-split"] .date.v-stack .hijri,[data-theme="messiri-split"] .date.v-numeral .hijri{font-family:"El Messiri",sans-serif!important}'
    + '[data-theme="lalezar-poster"] .date .hijri,[data-theme="lalezar-poster"] .date.v-stack .hijri,[data-theme="lalezar-poster"] .date.v-numeral .hijri{font-family:"Lalezar",sans-serif!important}'
    + '[data-theme="rakkas-bands"] .date .hijri,[data-theme="rakkas-bands"] .date.v-stack .hijri{color:inherit!important}'
    + '[data-theme="burgundy"] .date .hijri,[data-theme="burgundy"] .date.v-stack .hijri{color:#8a5d66!important}'
    + '[data-theme="olive"] .date .hijri,[data-theme="olive"] .date.v-stack .hijri{color:#7d7857!important}';
  var st = document.createElement('style');
  st.id = 'sz-inv-fix';
  st.appendChild(document.createTextNode(css));
  (document.head || document.documentElement).appendChild(st);

  function embedUrl(src) {
    var m = /[?&]q=([^&]+)/.exec(src || '');
    if (!m) return null;
    var q = decodeURIComponent(m[1].replace(/\+/g, ' '));
    return 'https://www.google.com/maps/embed?pb=!1m3!2m1!1s' + q + '!6i15';
  }

  function boot(f) {
    if (f.getAttribute('data-sz-map') === '1') return;
    f.setAttribute('data-sz-map', '1');
    var box = f.parentNode;
    var url = embedUrl(f.getAttribute('src')) || f.getAttribute('data-sz-src');
    if (!url) return;
    f.removeAttribute('src');
    f.addEventListener('load', function () { box.classList.add('loaded'); });
    f.src = url;
    setTimeout(function () {
      if (box.classList.contains('loaded')) return;
      var span = box.querySelector('.mapload');
      if (!span) return;
      span.textContent = 'الخريطة مش بتحمّل — افتحها على الخريطة';
      span.style.cursor = 'pointer';
      span.onclick = function () {
        var a = document.querySelector('.maplink a');
        if (a) window.open(a.href, '_blank', 'noopener');
      };
    }, 9000);
  }

  function start() {
    var frames = document.querySelectorAll('.mapbox iframe');
    if (!frames.length) return;
    if (!('IntersectionObserver' in window)) { [].forEach.call(frames, boot); return; }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); boot(e.target); } });
    }, { rootMargin: '300px' });
    [].forEach.call(frames, function (f) { io.observe(f); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
