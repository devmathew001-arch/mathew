/* sahlahaly — the Telegram link box
   Shows once, to a signed-in owner who has not linked the bot yet.
   Dismissal is stored per account on the server, so it follows them across devices.
   Preview it on any dashboard with ?botbox=1
*/
(function () {
  var U = 'https://dgtqkiqvhqjxdbqrgjvp.supabase.co';
  var K = 'sb_publishable_soqqTER_J7m1LYxsc6o1xw_WjPbCJyB';
  var BOT = 'https://t.me/SahlahalyManagerBot';
  var preview = /[?&]botbox=1/.test(location.search);
  var TG = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9.04 15.47 8.9 19.4c.53 0 .76-.23 1.04-.5l2.5-2.4 5.18 3.8c.95.53 1.63.25 1.87-.87l3.4-15.9.01-.01c.28-1.4-.5-1.94-1.42-1.6L1.7 9.9c-1.37.53-1.35 1.29-.23 1.63l5.24 1.64L18.9 6.3c.57-.38 1.1-.17.67.21z"/></svg>';

  function token() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!k || k.indexOf('-auth-token') < 0) continue;
        var v = JSON.parse(localStorage.getItem(k) || 'null');
        if (!v) continue;
        if (v.access_token) return v.access_token;
        if (v.currentSession && v.currentSession.access_token) return v.currentSession.access_token;
      }
    } catch (e) {}
    return null;
  }

  function rpc(fn, t, body) {
    return fetch(U + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: { apikey: K, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    }).then(function (r) { return r.json(); }).catch(function () { return null; });
  }

  var CSS =
    '#sl-botbox{position:fixed;inset-inline:0;bottom:0;z-index:9998;' +
      'background:linear-gradient(180deg,rgba(4,5,10,.96),#04050a 38%);' +
      'border-top:1px solid rgba(255,255,255,.14);' +
      'box-shadow:0 -30px 70px -30px rgba(0,0,0,.9);' +
      'font-family:"Noto Sans Arabic",ui-sans-serif,system-ui,sans-serif;color:#eef1f8;' +
      'padding:14px clamp(14px,4vw,40px);animation:sl-rise .5s cubic-bezier(.16,1,.3,1)}' +
    '@keyframes sl-rise{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}' +
    '#sl-botbox .sl-inner{display:flex;align-items:center;gap:16px;flex-wrap:wrap;max-width:1180px;margin:0 auto}' +
    '#sl-botbox .sl-logo{width:46px;height:46px;flex:0 0 46px;border-radius:14px;display:grid;place-items:center;' +
      'background:linear-gradient(150deg,#2AABEE,#229ED9);color:#04050a;box-shadow:0 12px 30px -14px rgba(42,171,238,.9)}' +
    '#sl-botbox .sl-logo svg{width:26px;height:26px;margin-inline-start:-2px}' +
    '#sl-botbox .sl-copy{flex:1 1 320px;min-width:220px;line-height:1.7}' +
    '#sl-botbox .sl-copy b{display:block;font-size:15.5px;font-weight:700}' +
    '#sl-botbox .sl-copy .sl-ar{display:block;color:#b9c1d1;font-size:12.8px}' +
    '#sl-botbox .sl-copy .sl-en{display:block;color:#6f788c;font-size:11.8px;letter-spacing:.1px}' +
    '#sl-botbox .sl-go{display:inline-flex;align-items:center;gap:8px;border-radius:999px;padding:11px 20px;' +
      'background:#fff;color:#04050a;font-weight:700;font-size:13.5px;text-decoration:none;white-space:nowrap}' +
    '#sl-botbox .sl-go span{color:#4a5265;font-weight:600;font-size:12px}' +
    '#sl-botbox .sl-no{background:none;border:0;color:#6f788c;font-size:12px;cursor:pointer;padding:8px 4px;' +
      'text-decoration:underline;font-family:inherit;white-space:normal;line-height:1.5}' +
    '#sl-botbox .sl-no:hover{color:#9aa4b9}' +
    '@media(max-width:560px){#sl-botbox .sl-inner{gap:10px}#sl-botbox .sl-copy .sl-en{display:none}#sl-botbox .sl-logo{order:1}#sl-botbox .sl-copy{order:2;flex:1 1 auto}#sl-botbox .sl-go{order:3;padding:10px 16px;flex:1 1 auto;justify-content:center}#sl-botbox .sl-no{order:4;flex:1 1 100%;text-align:center}#sl-botbox .sl-no-en{display:none}}';

  function style() {
    if (document.getElementById('sl-bot-css')) return;
    var s = document.createElement('style');
    s.id = 'sl-bot-css'; s.textContent = CSS;
    document.head.appendChild(s);
  }

  function box() {
    if (document.getElementById('sl-botbox')) return;
    style();
    var d = document.createElement('div');
    d.id = 'sl-botbox';
    d.setAttribute('role', 'complementary');
    d.innerHTML =
      '<div class="sl-inner">' +
        '<span class="sl-logo">' + TG + '</span>' +
        '<div class="sl-copy">' +
          '<b>اربط حسابك بالبوت على تلجرام</b>' +
          '<span class="sl-ar">تنبيه أول ما ييجي طلب أو حجز، وتقرير آخر اليوم، وتقدر تعمل دعوة أو حجز من الشات.</span>' +
          '<span class="sl-en">Instant alerts, a daily report, and creating an invitation or a booking from the chat.</span>' +
        '</div>' +
        '<a class="sl-go" href="' + BOT + '" target="_blank" rel="noopener">افتح تلجرام <span>Open Telegram</span></a>' +
        '<button class="sl-no" type="button">متظهرش تاني<span class="sl-no-en"> / Don\'t show again</span></button>' +
      '</div>';
    document.body.appendChild(d);
    document.body.style.paddingBottom = (d.offsetHeight + 18) + 'px';
    d.querySelector('.sl-no').onclick = function () {
      d.remove();
      document.body.style.paddingBottom = '';
      var t = token();
      if (t) rpc('bot_link_hide', t);
    };
  }

  function run() {
    if (preview) { box(); return; }
    var t = token();
    if (!t) return;
    rpc('bot_link_status', t).then(function (s) {
      if (!s || !s.signed_in || s.linked || s.dismissed) return;
      box();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();
