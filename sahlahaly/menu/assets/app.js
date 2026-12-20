/* Sahlahaly Menu — dashboard shell + router */
import * as L from './lib.js?v=54';
import { state, VIEWS } from './views.js?v=54';

const $ = s => document.querySelector(s);
const nav = $('#nav');

const NAV = [
  { group: 'manage', items: [
    { id: 'overview', icon: 'grid' }, { id: 'orders', icon: 'bag', badge: true }, { id: 'kitchen', icon: 'flame', badge: true },
    { id: 'tables', icon: 'table' },
    { id: 'menu', icon: 'book' }, { id: 'offers', icon: 'tag' }, { id: 'publishing', icon: 'globe' } ] },
  { group: 'grow', items: [
    { id: 'loyalty', icon: 'card' }, { id: 'customers', icon: 'users' }, { id: 'analytics', icon: 'chart' },
    { id: 'reviews', icon: 'star' } ] },
  { group: 'account', items: [
    { id: 'notifications', icon: 'bell', badge: true }, { id: 'team', icon: 'team' },
    { id: 'settings', icon: 'cog' }, { id: 'audit', icon: 'history' } ] }
];

function renderNav() {
  nav.innerHTML = NAV.map(g => `
    <div class="nav-label">${L.t(g.group)}</div>
    ${g.items.map(i => `<a href="#/${i.id}" data-nav="${i.id}">${L.ic(i.icon)}<span>${L.t(i.id)}</span>
      ${i.badge ? `<span class="pill hide" data-badge="${i.id}">0</span>` : ''}</a>`).join('')}`).join('');
}

function currentRoute() {
  const h = (location.hash || '#/overview').replace(/^#\//, '').split('?')[0];
  return VIEWS[h] ? h : 'overview';
}

export function setBadge(id, n) {
  const b = document.querySelector(`[data-badge="${id}"]`);
  if (!b) return;
  b.textContent = n > 99 ? '99+' : n;
  b.classList.toggle('hide', !n);
}

async function route() {
  const id = currentRoute();
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === id));
  const v = VIEWS[id];
  $('#pageTitle').textContent = L.t(id);
  $('#pageCrumb').textContent = L.t(v.group || 'manage');
  $('#side').classList.remove('open');
  document.querySelector('.side-scrim')?.remove();
  const host = $('#view');
  host.innerHTML = `<div class="grid g4">${'<div class="skel" style="height:96px"></div>'.repeat(4)}</div>`;
  try {
    await v.render(host);
  } catch (e) {
    host.innerHTML = `<div class="card card-pad"><div class="empty">${L.ic('alert')}
      <b>${L.t('error')}</b><p>${L.esc(e.message || '')}</p>
      <button class="btn" onclick="location.reload()">${L.t('retry')}</button></div></div>`;
  }
}

async function boot() {
  L.initChrome();
  if (!L.getSession()) { location.href = './index.html'; return; }
  renderNav();
  $('#btnTheme').innerHTML = L.getTheme() === 'dark' ? L.ic('sun') : L.ic('moon');
  $('#btnLang').innerHTML = `<span class="tiny" style="font-weight:800">${L.getLang() === 'ar' ? 'EN' : 'ع'}</span>`;
  $('#btnLogout').innerHTML = L.ic('logout');
  $('#btnScan').innerHTML = L.ic('scan');
  $('#menuBtn').innerHTML = L.ic('menu');
  $('#btnNewOrder').innerHTML = L.ic('plus') + `<span>${L.t('new_order')}</span>`;

  const r = await L.api.rpc('my_restaurants');
  if (!r.ok || !r.body?.length) {
    $('#view').innerHTML = `<div class="card card-pad"><div class="empty">${L.ic('alert')}
      <b>${L.t('error')}</b><p>No restaurant on this account.</p>
      <a class="btn primary" href="./index.html">${L.t('signup')}</a></div></div>`;
    return;
  }
  const first = r.body[0];
  state.rid = L.store.get('rid', first.restaurant_id);
  if (!r.body.some(x => x.restaurant_id === state.rid)) state.rid = first.restaurant_id;
  L.store.set('rid', state.rid);
  state.role = (r.body.find(x => x.restaurant_id === state.rid) || first).role;
  state.restaurants = r.body;
  const rest = await L.api.one('restaurants', { id: `eq.${state.rid}`, select: '*' });
  state.rest = rest;
  state.cur = rest.currency || 'EGP';
  document.documentElement.style.setProperty('--accent', rest.primary_color || '#8b5cf6');
  document.documentElement.style.setProperty('--accent-2', rest.accent_color || '#22d3ee');
  if (rest.logo_url) $('#brandLogo').src = rest.logo_url;
  $('#brandName').textContent = rest.name_ar || 'Sahlahaly';
  $('#brandSub').textContent = L.t('menu_saas');
  $('#viewSite').innerHTML = L.ic('globe') + `<span>${L.t('view_site')}</span>`;
  $('#viewSite').onclick = () => window.open(L.publicSiteURL(rest.slug), '_blank');
  if (rest.is_demo) { const d = $('#demoBadge'); d.textContent = L.t('demo_tenant'); d.classList.remove('hide'); }
  document.title = `${rest.name_ar} — ${L.t('menu_saas')}`;

  await refreshCounts();
  route();
  window.addEventListener('hashchange', route);
  setInterval(refreshCounts, 60000);
}

export async function refreshCounts() {
  try {
    const [o, n] = await Promise.all([
      L.api.sel('orders', { restaurant_id: `eq.${state.rid}`, status: 'in.(new,preparing)', select: 'id' }),
      L.api.sel('notifications', { restaurant_id: `eq.${state.rid}`, is_read: 'eq.false', select: 'id' })
    ]);
    setBadge('orders', (o || []).length);
    setBadge('notifications', (n || []).length);
  } catch {}
}

$('#btnTheme').onclick = () => {
  const next = L.getTheme() === 'dark' ? 'light' : 'dark';
  L.setTheme(next);
  $('#btnTheme').innerHTML = next === 'dark' ? L.ic('sun') : L.ic('moon');
};
$('#btnLang').onclick = () => { L.setLang(L.getLang() === 'ar' ? 'en' : 'ar'); location.reload(); };
$('#btnLogout').onclick = () => L.signOut();
$('#menuBtn').onclick = () => {
  const s = $('#side');
  s.classList.add('open');
  const scrim = document.createElement('div');
  scrim.className = 'side-scrim';
  scrim.onclick = () => { s.classList.remove('open'); scrim.remove(); };
  document.body.appendChild(scrim);
};
$('#btnScan').onclick = () => window.open(`./scan.html#/s/${state.rest.slug}`, '_blank');
$('#btnNewOrder').onclick = () => window.open(`./site.html#/r/${state.rest.slug}`, '_blank');

boot();

/* register the kitchen push worker early so the kitchen can ring with no tab open */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
  });
}
