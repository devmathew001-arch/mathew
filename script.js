/* Mathew Maged — site script
   - liquid background (hand-written WebGL, no libraries)
   - scroll reveals, pointer tilt, certificate lightbox
   Everything degrades to a static gradient if WebGL is unavailable. */

(function () {
  "use strict";

  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  /* ---------------- copy email ---------------- */
  var copyBtn = document.getElementById("copy-mail");
  if (copyBtn) {
    var copyLabel = copyBtn.querySelector(".copy-mail-label");
    var copyStatus = document.getElementById("copy-status");
    var copyTimer = 0;
    var copyDone = function (ok) {
      if (copyLabel) copyLabel.textContent = ok ? "Copied" : "Press to retry";
      copyBtn.classList.toggle("is-done", ok);
      if (copyStatus) copyStatus.textContent = ok ? "Email address copied" : "Could not copy the email address";
      clearTimeout(copyTimer);
      copyTimer = setTimeout(function () {
        if (copyLabel) copyLabel.textContent = "Copy";
        copyBtn.classList.remove("is-done");
        if (copyStatus) copyStatus.textContent = "";
      }, 2000);
    };
    var copyLegacy = function (value) {
      var ta = document.createElement("textarea");
      ta.value = value;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      ta.style.left = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      copyDone(ok);
    };
    copyBtn.addEventListener("click", function () {
      var value = copyBtn.getAttribute("data-copy") || "";
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(value).then(function () { copyDone(true); }, function () { copyLegacy(value); });
      } else {
        copyLegacy(value);
      }
    });
  }

  /* ---------------- nav state ---------------- */
  var nav = document.getElementById("nav");
  var lastStuck = false;
  function onScrollNav() {
    var stuck = window.scrollY > 24;
    if (stuck !== lastStuck && nav) {
      nav.classList.toggle("is-stuck", stuck);
      lastStuck = stuck;
    }
  }
  window.addEventListener("scroll", onScrollNav, { passive: true });
  onScrollNav();

  /* ---------------- reveals ---------------- */
  var revealEls = [].slice.call(document.querySelectorAll(".reveal"));
  if (!("IntersectionObserver" in window) || reduceMotion) {
    revealEls.forEach(function (el) { el.classList.add("in"); });
  } else {
    var revealIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          var el = entry.target;
          var siblings = [].slice.call(el.parentNode.children).indexOf(el);
          el.style.transitionDelay = Math.min(siblings, 6) * 70 + "ms";
          el.classList.add("in");
          revealIO.unobserve(el);
        }
      });
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0 });
    revealEls.forEach(function (el) { revealIO.observe(el); });

    /* safety net: anything already on screen at load shows even if the
       observer never fires for it (some mobile browsers mis-report tall items) */
    function sweep() {
      revealEls.forEach(function (el) {
        if (el.classList.contains("in")) return;
        var r = el.getBoundingClientRect();
        if (r.top < window.innerHeight * 0.98 && r.bottom > 0) el.classList.add("in");
      });
    }
    window.addEventListener("load", function () { requestAnimationFrame(sweep); });
    setTimeout(sweep, 900);
  }

  /* ---------------- pointer tilt ---------------- */
  var canHover = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (canHover && !reduceMotion) {
    [].slice.call(document.querySelectorAll(".tilt")).forEach(function (card) {
      var raf = 0;
      function move(e) {
        if (raf) return;
        raf = requestAnimationFrame(function () {
          raf = 0;
          var r = card.getBoundingClientRect();
          var px = (e.clientX - r.left) / r.width - 0.5;
          var py = (e.clientY - r.top) / r.height - 0.5;
          card.style.setProperty("--ry", (px * 9).toFixed(2) + "deg");
          card.style.setProperty("--rx", (-py * 9).toFixed(2) + "deg");
        });
      }
      card.addEventListener("pointermove", move);
      card.addEventListener("pointerleave", function () {
        card.style.setProperty("--rx", "0deg");
        card.style.setProperty("--ry", "0deg");
      });
    });
  }

  /* ---------------- certificate lightbox ---------------- */
  var lb = document.getElementById("lightbox");
  var lbImg = document.getElementById("lightbox-img");
  var lbTitle = document.getElementById("lightbox-title");
  var lbClose = document.getElementById("lightbox-close");
  var lastFocus = null;

  function openLightbox(src, title) {
    if (!lb || !lbImg) return;
    lastFocus = document.activeElement;
    lbImg.src = src;
    lbImg.alt = title || "";
    if (lbTitle) lbTitle.textContent = title || "";
    lb.hidden = false;
    document.body.style.overflow = "hidden";
    if (lbClose) lbClose.focus();
  }
  function closeLightbox() {
    if (!lb) return;
    lb.hidden = true;
    document.body.style.overflow = "";
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  [].slice.call(document.querySelectorAll(".cert[data-img]")).forEach(function (btn) {
    btn.addEventListener("click", function () {
      openLightbox(btn.getAttribute("data-img"), btn.getAttribute("data-title"));
    });
  });
  if (lbClose) lbClose.addEventListener("click", closeLightbox);
  if (lb) {
    lb.addEventListener("click", function (e) {
      if (e.target === lb) closeLightbox();
    });
  }
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && lb && !lb.hidden) closeLightbox();
  });

  /* ---------------- liquid background ---------------- */
  var canvas = document.getElementById("liquid");
  if (!canvas) return;

  var VERT = "attribute vec2 aPos;void main(){gl_Position=vec4(aPos,0.0,1.0);}";
  var FRAG = [
    "precision highp float;",
    "uniform vec2 uRes;",
    "uniform float uTime;",
    "uniform vec2 uPtr;",
    "float smin(float a,float b,float k){",
    "  float h=clamp(0.5+0.5*(b-a)/k,0.0,1.0);",
    "  return mix(b,a,h)-k*h*(1.0-h);",
    "}",
    "float field(vec2 p,float t){",
    "  float d=1e5;",
    "  for(int i=0;i<5;i++){",
    "    float fi=float(i);",
    "    vec2 c=vec2(sin(t*(0.29+fi*0.06)+fi*1.7)*0.62,cos(t*(0.24+fi*0.05)+fi*2.3)*0.36);",
    "    float r=0.245+0.075*sin(t*0.45+fi*1.1);",
    "    d=smin(d,length(p-c)-r,0.30);",
    "  }",
    "  return d;",
    "}",
    "void main(){",
    "  float mn=min(uRes.x,uRes.y);",
    "  vec2 uv=(gl_FragCoord.xy-0.5*uRes)/mn;",
    "  vec2 ptr=(uPtr-0.5*uRes)/mn;",
    "  float t=uTime*0.32;",
    "  float land=step(1.0,uRes.x/uRes.y);",
    "  float sc=mix(1.52,1.08,land);",
    "  vec2 p=uv*sc-ptr*0.09;",
    "  p.x-=0.26*land;",
    "  float w=field(p,t);",
    "  vec2 q=p+vec2(sin(w*2.4+t),cos(w*2.1-t))*0.10;",
    "  float d=field(q,t);",
    "  float inside=smoothstep(0.012,-0.012,d);",
    "  float depth=clamp(-d*1.7,0.0,1.0);",
    "  vec3 col=vec3(0.0);",
    "  vec3 core=mix(vec3(0.11,0.20,0.46),vec3(0.02,0.03,0.09),depth);",
    "  float sheen=pow(clamp(0.5+0.5*sin((q.x*1.6-q.y)*3.1+depth*7.0-t*0.7),0.0,1.0),3.0);",
    "  core+=vec3(0.52,0.66,1.0)*sheen*0.55;",
    "  float rim=smoothstep(0.052,0.0,abs(d));",
    "  core+=vec3(0.86,0.93,1.0)*rim*0.95;",
    "  col+=core*inside;",
    "  float glow=exp(-max(d,0.0)*8.0);",
    "  col+=vec3(0.24,0.40,0.95)*glow*0.34;",
    "  col+=vec3(0.30,0.34,0.70)*pow(glow,2.5)*0.22;",
    "  col*=smoothstep(2.0,0.15,length(uv));",
    "  col*=0.78;",
    "  gl_FragColor=vec4(clamp(col,0.0,1.0),1.0);",
    "}"
  ].join("\n");

  var gl = null;
  try {
    gl = canvas.getContext("webgl", { antialias: false, alpha: false, depth: false, powerPreference: "low-power" })
      || canvas.getContext("experimental-webgl", { antialias: false, alpha: false });
  } catch (err) {
    gl = null;
  }

  function fallback() {
    canvas.style.display = "none";
    document.body.classList.add("no-webgl");
  }

  if (!gl) { fallback(); return; }

  function compile(type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  var vs = compile(gl.VERTEX_SHADER, VERT);
  var fs = compile(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) { fallback(); return; }

  var prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { fallback(); return; }
  gl.useProgram(prog);

  var buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  var aPos = gl.getAttribLocation(prog, "aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  var uRes = gl.getUniformLocation(prog, "uRes");
  var uTime = gl.getUniformLocation(prog, "uTime");
  var uPtr = gl.getUniformLocation(prog, "uPtr");

  var dpr = 1, w = 0, h = 0;
  function resize() {
    var rect = canvas.getBoundingClientRect();
    var cssW = Math.max(1, Math.round(rect.width));
    var cssH = Math.max(1, Math.round(rect.height));
    var scale = Math.min(window.devicePixelRatio || 1, 1.75);
    var budget = 2200000; /* keep the fragment count sane on mid-range phones */
    if (cssW * cssH * scale * scale > budget) {
      scale = Math.max(0.75, Math.sqrt(budget / (cssW * cssH)));
    }
    dpr = scale;
    w = Math.max(1, Math.round(cssW * scale));
    h = Math.max(1, Math.round(cssH * scale));
    canvas.width = w;
    canvas.height = h;
    gl.viewport(0, 0, w, h);
  }
  resize();

  var ptrX = w * 0.5, ptrY = h * 0.55;
  var targetX = ptrX, targetY = ptrY;
  var pointerBound = false;

  function bindPointer() {
    if (pointerBound) return;
    pointerBound = true;
    window.addEventListener("pointermove", function (e) {
      var rect = canvas.getBoundingClientRect();
      if (rect.height <= 0) return;
      var nx = (e.clientX - rect.left) / rect.width;
      var ny = 1.0 - (e.clientY - rect.top) / rect.height;
      if (nx < -0.2 || nx > 1.2 || ny < -0.2 || ny > 1.2) return;
      targetX = nx * w;
      targetY = ny * h;
    }, { passive: true });
  }
  if (!reduceMotion) bindPointer();

  var start = 0, raf = 0, visible = true, running = false;
  var scrollPhase = 0;

  function draw(time) {
    gl.uniform2f(uRes, w, h);
    gl.uniform1f(uTime, time);
    gl.uniform2f(uPtr, ptrX, ptrY);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function frame(now) {
    raf = 0;
    if (!running) return;
    var t = (now - start) / 1000 + scrollPhase;
    ptrX += (targetX - ptrX) * 0.05;
    ptrY += (targetY - ptrY) * 0.05;
    draw(t);
    raf = requestAnimationFrame(frame);
  }

  function play() {
    if (running || reduceMotion) return;
    running = true;
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function pause() {
    running = false;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  start = performance.now();
  draw(reduceMotion ? 12.0 : 0.0);
  if (!reduceMotion) play();

  /* pause when the hero is off screen or the tab is hidden */
  var heroEl = document.querySelector(".hero");
  if ("IntersectionObserver" in window && heroEl) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible && !document.hidden) play(); else pause();
    }, { threshold: 0.02 }).observe(heroEl);
  }
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) pause();
    else if (visible) play();
  });

  /* slow the shader with scroll so it feels tied to the page */
  var scrollRaf = 0;
  window.addEventListener("scroll", function () {
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(function () {
      scrollRaf = 0;
      scrollPhase = window.scrollY / Math.max(1, window.innerHeight) * 0.35;
      var heroH = heroEl ? heroEl.offsetHeight : window.innerHeight;
      var op = Math.max(0, 1 - window.scrollY / Math.max(1, heroH * 0.8));
      canvas.style.opacity = op.toFixed(3);
      if (op <= 0.02) pause();
      else if (visible && !document.hidden) play();
    });
  }, { passive: true });

  var resizeRaf = 0;
  window.addEventListener("resize", function () {
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(function () {
      resizeRaf = 0;
      var rect = canvas.getBoundingClientRect();
      if (rect.height <= 0) return;
      var scale = Math.min(window.devicePixelRatio || 1, 1.75);
      if (Math.round(rect.width) * Math.round(rect.height) * scale * scale > 2200000) {
        scale = Math.max(0.75, Math.sqrt(2200000 / (Math.round(rect.width) * Math.round(rect.height))));
      }
      w = Math.max(1, Math.round(rect.width * scale));
      h = Math.max(1, Math.round(rect.height * scale));
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
      targetX = Math.min(targetX, w); targetY = Math.min(targetY, h);
      ptrX = w * 0.5; ptrY = h * 0.55;
      draw(reduceMotion ? 12.0 : (performance.now() - start) / 1000 + scrollPhase);
    });
  }, { passive: true });

  canvas.addEventListener("webglcontextlost", function (e) {
    e.preventDefault();
    pause();
    fallback();
  }, false);
})();
