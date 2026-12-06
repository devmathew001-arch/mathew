/* Project ring: a 3D carousel that spins, sinks into depth, and lifts one project out. */
(function () {
  var stage = document.getElementById('ringStage');
  if (!stage) return;
  var rotEl = document.getElementById('ringRot');
  var cards = [].slice.call(stage.querySelectorAll('.ring-card'));
  var dataEl = document.getElementById('ringData');
  var items = [];
  try { items = dataEl ? JSON.parse(dataEl.textContent) : []; } catch (err) { items = []; }
  var dlg = document.getElementById('ringDetail');
  var panel = dlg.querySelector('.rd-panel');
  var scrim = dlg.querySelector('.rd-scrim');
  var band = document.getElementById('rdBand');
  var closeBtn = dlg.querySelector('.rd-close');
  var spinBtn = document.getElementById('ringSpin');
  var linkEl = document.getElementById('rdLink');

  var N = cards.length || 1;
  var STEP = 360 / N;
  var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  function reduced() { return mq.matches; }

  var rot = 0, vel = 0, target = null, dragging = false, openIdx = -1;
  var mx = 0, my = 0, lastX = 0, lastY = 0, downT = 0, pid = null;
  var visible = true, autoResume = 0, spinPhase = null, lastActive = -1, dipTimer = null;

  function activeIndex() { var i = Math.round(-rot / STEP) % N; if (i < 0) i += N; return i; }

  function apply() {
    rotEl.style.setProperty('--rot', rot.toFixed(2) + 'deg');
    var a = activeIndex();
    if (a !== lastActive) {
      lastActive = a;
      for (var i = 0; i < cards.length; i++) cards[i].classList.toggle('is-active', i === a);
    }
    for (var j = 0; j < cards.length; j++) {
      var ang = ((rot + j * STEP) % 360 + 360) % 360;
      var dist = Math.min(ang, 360 - ang);
      var op = dist <= 62 ? 1 : Math.max(0, 1 - (dist - 62) / 46);
      cards[j].style.opacity = op.toFixed(2);
      cards[j].style.pointerEvents = op < 0.35 ? 'none' : '';
    }
  }

  function snapTo() {
    target = Math.round(rot / STEP) * STEP;
    if (reduced()) { rot = target; target = null; apply(); }
  }

  function loop(now) {
    requestAnimationFrame(loop);
    if (openIdx >= 0) return;
    if (dragging) { apply(); return; }
    if (spinPhase) {
      var p = Math.min(1, (now - spinPhase.start) / spinPhase.dur);
      var e = 1 - Math.pow(1 - p, 3);
      rot = spinPhase.from + spinPhase.delta * e;
      if (p >= 1) { spinPhase = null; snapTo(); }
      apply();
      return;
    }
    if (Math.abs(vel) > 0.04) {
      rot += vel;
      vel *= 0.945;
      if (Math.abs(vel) <= 0.04) { vel = 0; snapTo(); }
      apply();
      return;
    }
    if (target !== null) {
      var d = target - rot;
      if (Math.abs(d) < 0.03) { rot = target; target = null; }
      else rot += d * 0.15;
      apply();
      return;
    }
    if (visible && !document.hidden && !reduced() && now > autoResume) { rot -= 0.035; apply(); }
  }
  requestAnimationFrame(loop);

  function spin() {
    if (openIdx >= 0) return;
    if (reduced()) { target = (Math.round(rot / STEP) - 1) * STEP; rot = target; target = null; apply(); return; }
    target = null; vel = 0;
    spinPhase = { start: performance.now(), from: rot, delta: -720, dur: 1500 };
    autoResume = performance.now() + 5200;
  }

  stage.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (openIdx >= 0) return;
    dragging = true; pid = e.pointerId;
    mx = 0; my = 0; lastX = e.clientX; lastY = e.clientY; downT = Date.now();
    vel = 0; target = null; spinPhase = null;
    try { stage.setPointerCapture(pid); } catch (err) {}
  });

  stage.addEventListener('pointermove', function (e) {
    if (!dragging || e.pointerId !== pid) return;
    var dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    mx += Math.abs(dx); my += Math.abs(dy);
    if (mx > 6 && mx > my) {
      var d = dx * 0.22;
      rot += d; vel = d;
      autoResume = performance.now() + 2600;
      apply();
    }
  });

  function endDrag(e) {
    if (!dragging || (e && e.pointerId !== pid)) return;
    dragging = false;
    var tap = mx < 8 && my < 8 && (Date.now() - downT) < 520;
    autoResume = performance.now() + 3000;
    if (tap && e) {
      var el = document.elementFromPoint(e.clientX, e.clientY);
      var card = el && el.closest ? el.closest('.ring-card') : null;
      if (card) openCard(card); else spin();
    } else if (Math.abs(vel) < 0.06) {
      snapTo();
    }
    pid = null;
  }
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', function () { if (dragging) { dragging = false; pid = null; snapTo(); } });

  stage.addEventListener('keydown', function (e) {
    if (openIdx >= 0) return;
    var k = e.key;
    if (k === 'ArrowRight' || k === 'ArrowLeft') {
      e.preventDefault();
      spinPhase = null; vel = 0;
      var dir = k === 'ArrowRight' ? -1 : 1;
      target = (Math.round(rot / STEP) + dir) * STEP;
      if (reduced()) { rot = target; target = null; apply(); }
      autoResume = performance.now() + 4200;
    } else if (k === 'Enter' || k === ' ' || k === 'Spacebar') {
      e.preventDefault();
      openCard(cards[activeIndex()]);
    }
  });
  if (spinBtn) spinBtn.addEventListener('click', function (e) { e.preventDefault(); spin(); });

  function pushVal() {
    var v = parseFloat(getComputedStyle(stage).getPropertyValue('--push'));
    return isNaN(v) ? -215 : v;
  }

  function dip(on) {
    if (reduced()) return;
    var t = on
      ? 'translateZ(' + (pushVal() - 545) + 'px) rotateX(26deg) rotateY(' + rot.toFixed(2) + 'deg) scale(0.84)'
      : 'translateZ(' + pushVal() + 'px) rotateX(-7deg) rotateY(' + rot.toFixed(2) + 'deg) scale(1)';
    rotEl.style.transition = 'transform .62s cubic-bezier(.22,.75,.18,1), opacity .5s ease';
    rotEl.style.transform = t;
    rotEl.style.opacity = on ? '0.28' : '1';
  }

  function undip() {
    if (reduced()) { rotEl.style.transform = ''; rotEl.style.transition = ''; rotEl.style.opacity = ''; return; }
    dip(false);
    setTimeout(function () {
      rotEl.style.transition = '';
      rotEl.style.transform = '';
      rotEl.style.opacity = '';
      apply();
    }, 640);
  }

  function fill(it) {
    document.getElementById('rdKicker').textContent = it.cat || 'Project';
    document.getElementById('rdTitle').textContent = it.title || '';
    document.getElementById('rdWhat').textContent = it.what || '';
    document.getElementById('rdBandName').textContent = it.title || '';
    band.style.setProperty('--a', it.accent || '#4f8ef7');
    var built = document.getElementById('rdBuilt');
    if (it.built) { built.hidden = false; document.getElementById('rdBuiltText').textContent = it.built; }
    else { built.hidden = true; }
    var why = document.getElementById('rdWhy');
    if (it.why) { why.hidden = false; why.textContent = it.why; } else { why.hidden = true; }
    var tags = document.getElementById('rdTags');
    tags.textContent = '';
    (it.tags || []).forEach(function (t) {
      var li = document.createElement('li');
      li.textContent = t;
      tags.appendChild(li);
    });
    linkEl.href = it.link || '#';
    linkEl.textContent = it.linkLabel || 'Open project';
  }

  function openCard(card) {
    if (!card || openIdx >= 0) return;
    var i = parseInt(card.getAttribute('data-i'), 10) || 0;
    var it = items[i] || {};
    var cr = card.getBoundingClientRect();
    openIdx = i;
    fill(it);
    dlg.hidden = false;
    document.body.classList.add('ring-locked');
    dip(true);

    var grow = function () {
      if (reduced()) { panel.style.transform = ''; panel.style.opacity = ''; scrim.style.opacity = '1'; return; }
      var pr = panel.getBoundingClientRect();
      if (!pr.width || !pr.height) { scrim.style.opacity = '1'; return; }
      var sx = cr.width / pr.width, sy = cr.height / pr.height;
      var tx = (cr.left + cr.width / 2) - (pr.left + pr.width / 2);
      var ty = (cr.top + cr.height / 2) - (pr.top + pr.height / 2);
      panel.style.transition = 'none';
      panel.style.transform = 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px) scale(' + sx.toFixed(3) + ',' + sy.toFixed(3) + ')';
      panel.style.opacity = '0';
      scrim.style.transition = 'none';
      scrim.style.opacity = '0';
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          panel.style.transition = '';
          panel.style.transform = '';
          panel.style.opacity = '';
          scrim.style.transition = '';
          scrim.style.opacity = '1';
        });
      });
    };

    if (reduced()) grow();
    else dipTimer = setTimeout(grow, 160);
    try { closeBtn.focus({ preventScroll: true }); } catch (err) { closeBtn.focus(); }
  }

  function close() {
    if (openIdx < 0) return;
    var card = cards[openIdx];
    var cr = card.getBoundingClientRect();
    if (dipTimer) { clearTimeout(dipTimer); dipTimer = null; }
    var finish = function () {
      dlg.hidden = true;
      document.body.classList.remove('ring-locked');
      panel.style.transition = ''; panel.style.transform = ''; panel.style.opacity = '';
      scrim.style.transition = ''; scrim.style.opacity = '';
      openIdx = -1;
      undip();
      try { stage.focus({ preventScroll: true }); } catch (err) { stage.focus(); }
    };
    if (reduced()) { finish(); return; }
    undip();
    var pr = panel.getBoundingClientRect();
    var sx = cr.width / pr.width, sy = cr.height / pr.height;
    var tx = (cr.left + cr.width / 2) - (pr.left + pr.width / 2);
    var ty = (cr.top + cr.height / 2) - (pr.top + pr.height / 2);
    panel.style.transition = 'transform .46s cubic-bezier(.4,.1,.5,1), opacity .38s ease';
    panel.style.transform = 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px) scale(' + sx.toFixed(3) + ',' + sy.toFixed(3) + ')';
    panel.style.opacity = '0';
    scrim.style.opacity = '0';
    var done = false;
    var fin = function () { if (done) return; done = true; finish(); };
    panel.addEventListener('transitionend', fin, { once: true });
    setTimeout(fin, 640);
  }

  dlg.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key === 'Tab') {
      var f = [closeBtn, linkEl];
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  dlg.addEventListener('click', function (e) {
    if (e.target && e.target.hasAttribute && e.target.hasAttribute('data-ring-close')) close();
  });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting; }, { threshold: 0.04 }).observe(stage);
  }
  if (mq.addEventListener) mq.addEventListener('change', function () { apply(); });
  apply();
})();
