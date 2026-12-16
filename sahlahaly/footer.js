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
