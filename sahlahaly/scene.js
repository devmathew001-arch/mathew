/* ==========================================================================
   sahlahaly — 3D background
   A real WebGL scene: a chrome knot lit by a studio environment generated at
   runtime, a drifting particle field and two thin orbit rings. The knot is
   placed on the logo itself and follows it as the page scrolls, so the mark
   sits inside a moving chrome halo instead of a flat image.
   If WebGL is unavailable the page keeps its gradient background.
   ========================================================================== */

import * as THREE from 'three';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const KNOT_WIDTH = 6.3; /* measured world width of the knot once its curve and tube are included */

/* a studio gradient painted into a canvas, then baked into a reflection map:
   bright white above, brand blue and violet around the middle, dark below.
   Chrome needs something to reflect, and this keeps the site file-only. */
function makeStudioTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d');

  const sky = g.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, '#ffffff');
  sky.addColorStop(0.26, '#eef4ff');
  sky.addColorStop(0.46, '#9dc0ff');
  sky.addColorStop(0.62, '#6a4bd0');
  sky.addColorStop(0.8, '#1a1440');
  sky.addColorStop(1, '#06070d');
  g.fillStyle = sky;
  g.fillRect(0, 0, 1024, 512);

  const spot = g.createRadialGradient(300, 120, 8, 300, 120, 300);
  spot.addColorStop(0, 'rgba(255, 255, 255, 1)');
  spot.addColorStop(1, 'rgba(255, 255, 255, 0)');
  g.fillStyle = spot;
  g.fillRect(0, 0, 1024, 512);

  const warm = g.createRadialGradient(820, 210, 10, 820, 210, 260);
  warm.addColorStop(0, 'rgba(190, 205, 255, 0.85)');
  warm.addColorStop(1, 'rgba(190, 205, 255, 0)');
  g.fillStyle = warm;
  g.fillRect(0, 0, 1024, 512);

  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function initScene() {
  const canvas = document.getElementById('gl');
  if (!canvas) return;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance'
  });

  const small = window.innerWidth < 760;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.6 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.22;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 120);
  camera.position.set(0, 0, 5.6);

  /* studio reflections, generated at runtime: no image files, no network */
  const pmrem = new THREE.PMREMGenerator(renderer);
  const studioTex = makeStudioTexture();
  const envTexture = pmrem.fromEquirectangular(studioTex).texture;
  studioTex.dispose();
  scene.environment = envTexture;
  if ('environmentIntensity' in scene) scene.environmentIntensity = 1.6;

  /* lights: white key, violet fill, blue rim */
  scene.add(new THREE.AmbientLight(0x9db4ff, 0.45));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(4, 6, 5);
  scene.add(key);
  const fill = new THREE.PointLight(0xa78bfa, 36, 26, 2);
  fill.position.set(-4.2, -2.4, 3.4);
  scene.add(fill);
  const rim = new THREE.PointLight(0x6ea8ff, 28, 26, 2);
  rim.position.set(3.6, -3, -2.4);
  scene.add(rim);

  /* the chrome knot */
  const knotGroup = new THREE.Group();
  const knotGeo = new THREE.TorusKnotGeometry(1.28, 0.17, small ? 300 : 440, small ? 20 : 30, 2, 3);
  const knotMat = new THREE.MeshPhysicalMaterial({
    color: 0xf6f9ff,
    metalness: 1,
    roughness: 0.085,
    envMapIntensity: 2.4,
    clearcoat: 1,
    clearcoatRoughness: 0.1
  });
  const knot = new THREE.Mesh(knotGeo, knotMat);
  knotGroup.add(knot);

  /* a thinner inner knot turning the other way reads as depth */
  const innerGeo = new THREE.TorusKnotGeometry(0.55, 0.028, 200, 12, 3, 4);
  const innerMat = new THREE.MeshPhysicalMaterial({
    color: 0xd6e2ff,
    metalness: 1,
    roughness: 0.14,
    envMapIntensity: 2
  });
  const inner = new THREE.Mesh(innerGeo, innerMat);
  knotGroup.add(inner);
  scene.add(knotGroup);

  /* particle field */
  const count = small ? 700 : 1500;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const cBlue = new THREE.Color(0x6ea8ff);
  const cViolet = new THREE.Color(0xa78bfa);
  const cMint = new THREE.Color(0x6ef0d0);
  for (let i = 0; i < count; i++) {
    const r = 3.6 + Math.random() * 9;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi) * 0.72;
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    const t = Math.random();
    const c = t < 0.62 ? cBlue : (t < 0.92 ? cViolet : cMint);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const points = new THREE.Points(pGeo, new THREE.PointsMaterial({
    size: 0.035,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  }));
  scene.add(points);
  points.visible = false; /* the liquid canvas is the background now */

  /* two thin orbit rings around the mark */
  const rings = [];
  [[1.85, 0x6ea8ff, 0.20], [2.35, 0xa78bfa, 0.13]].forEach(([radius, color, opacity], i) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.0045, 6, 220),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity })
    );
    ring.rotation.x = Math.PI / 2.4 + i * 0.26;
    ring.rotation.y = i * 0.5;
    scene.add(ring);
    rings.push(ring);
  });

  /* ---------- place the knot on the logo mark ---------- */

  const anchor = { x: 0, y: 0.9, scale: 1, unitsPerPx: 0.005 };

  function layout() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 760 ? 1.6 : 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();

    const visibleH = 2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
    const visibleW = visibleH * camera.aspect;
    anchor.unitsPerPx = visibleH / h;

    const mark = document.querySelector('.logo-stage');
    if (!mark) {
      /* pages without the hero mark (the buy page): keep the knot high and small */
      /* no hero mark on this page: the sculpture would land on the copy, so it
         stays out and only the particle field shows through */
      anchor.x = 0;
      anchor.y = visibleH * 0.5;
      anchor.scale = (250 * anchor.unitsPerPx) / KNOT_WIDTH;
      knotGroup.visible = false;
      rings.forEach(ring => { ring.visible = false; });
      return;
    }
    const r = mark.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    anchor.x = (cx / w - 0.5) * visibleW;
    const narrow = w < 760;
    const targetPx = narrow ? Math.max(r.width * 1.05, 140) : Math.max(r.width * 1.25, 150);
    /* the sculpture sits on the mark and rises above it, so it never reaches
       the copy underneath: its centre is lifted clear of the mark's bottom */
    const liftPx = targetPx * (narrow ? 1.6 : 1.0);
    anchor.y = (0.5 - cy / h) * visibleH + liftPx * anchor.unitsPerPx;
    anchor.scale = (targetPx * anchor.unitsPerPx) / KNOT_WIDTH;
  }

  layout();
  window.addEventListener('resize', layout, { passive: true });
  /* the mark moves with fonts and the language switch, so re-measure once after load */
  window.addEventListener('load', () => setTimeout(layout, 60), { once: true });
  setTimeout(layout, 400);

  /* ---------- pointer + scroll ---------- */

  const pointer = { x: 0, y: 0 };
  const smooth = { x: 0, y: 0 };
  let scrollY = window.scrollY;

  window.addEventListener('pointermove', (e) => {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

  window.addEventListener('scroll', () => { scrollY = window.scrollY; }, { passive: true });

  /* ---------- loop ---------- */

  const clock = new THREE.Clock();
  let frame = 0;

  function draw() {
    const t = clock.getElapsedTime();

    smooth.x += (pointer.x - smooth.x) * 0.05;
    smooth.y += (pointer.y - smooth.y) * 0.05;

    const spin = reduceMotion ? 0 : t;
    const bob = Math.sin(spin * 0.7) * 0.03;
    const lift = scrollY * anchor.unitsPerPx;

    knotGroup.position.set(
      anchor.x + smooth.x * 0.10,
      anchor.y + bob - lift,
      0
    );
    knotGroup.scale.setScalar(anchor.scale * (1 - Math.min(lift * 0.12, 0.18)));

    knotGroup.rotation.y = spin * 0.17 + smooth.x * 0.45;
    knotGroup.rotation.x = Math.sin(spin * 0.23) * 0.18 + smooth.y * 0.26;
    knotGroup.rotation.z = Math.sin(spin * 0.12) * 0.09;

    inner.rotation.y = -spin * 0.45;
    inner.rotation.z = spin * 0.32;

    points.rotation.y = spin * 0.024 + smooth.x * 0.05;
    points.rotation.x = smooth.y * 0.04;

    rings.forEach((ring, i) => {
      ring.rotation.z = spin * (0.07 + i * 0.05);
      ring.position.copy(knotGroup.position);
      ring.scale.setScalar(anchor.scale * 1.02);
    });

    camera.position.x = smooth.x * 0.22;
    camera.position.y = -smooth.y * 0.16;
    camera.lookAt(anchor.x * 0.4, anchor.y * 0.6 - lift * 0.5, 0);

    renderer.render(scene, camera);
    frame = requestAnimationFrame(draw);
  }

  function start() { if (!frame) draw(); }
  function stop() { if (frame) cancelAnimationFrame(frame); frame = 0; }

  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));

  if (reduceMotion) {
    layout();
    renderer.render(scene, camera);
    window.addEventListener('resize', () => { layout(); renderer.render(scene, camera); }, { passive: true });
  } else {
    start();
  }

  window.addEventListener('pagehide', () => {
    stop();
    knotGeo.dispose();
    innerGeo.dispose();
    pGeo.dispose();
    envTexture.dispose();
    pmrem.dispose();
    renderer.dispose();
  });
}
