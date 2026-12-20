/* Sahlahaly Menu — dashboard views (growth + account) */
import * as L from './lib.js?v=54';

export function moreViews(ctx) {
  const { state, card, kpi, emptyBox, fieldRow, analytics, ordersTable, typeLabel } = ctx;
  const { ic, t, tr, esc, money, num, dt, tm, ago, L: pick } = L;
  const rid = () => state.rid;
  const cur = () => state.cur;

  /* ------------------------------------------------------------- loyalty */
  async function loyalty(host) {
    const pl = await L.api.rpc('plan_of', { p_restaurant: rid() });
    const plan = (pl.ok && pl.body) || {};
    const feats = plan.features || [];
    if (!feats.includes('loyalty_card')) {
      host.innerHTML = card(t('loyalty'), `<div class="card-pad stack" style="gap:14px;align-items:flex-start">
        <span class="badge warn">${esc(String(pick(plan, 'name') || plan.plan || ''))}</span>
        <h3 style="margin:0">${tr('كارت الولاء في باقة برو', 'The loyalty card is on the Pro plan')}</h3>
        <p class="muted small" style="margin:0">${tr('النقاط والأختام والكروت والمكافآت والمسح للكاشير كلها بتفتح مع باقة برو بـ 349 ج.م شهريًا. بياناتك اللي موجودة مش بتتمسح.',
          'Points, stamps, cards, rewards and the staff scanner all come with the Pro plan at 349 EGP a month. Nothing you already have is deleted.')}</p>
        <div class="row" style="gap:8px">
          <a class="btn primary sm" href="#/settings">${ic('cog')} ${tr('الباقة والفواتير', 'Plan and billing')}</a>
          <a class="btn sm" href="#/menu">${ic('book')} ${t('menu')}</a>
        </div>
      </div>`);
      return;
    }
    const [s, camps, rewards, levels, stats] = await Promise.all([
      L.api.one('loyalty_settings', { restaurant_id: `eq.${rid()}`, select: '*' }),
      L.api.sel('stamp_campaigns', { restaurant_id: `eq.${rid()}`, select: '*', order: 'created_at.desc' }),
      L.api.sel('rewards', { restaurant_id: `eq.${rid()}`, select: '*', order: 'points_cost' }),
      L.api.sel('levels', { restaurant_id: `eq.${rid()}`, select: '*', order: 'min_points' }),
      analytics(30)
    ]);
    const needStarter = !rewards.length || !camps.length;
    host.innerHTML = `
      ${needStarter ? `<div class="card card-pad" style="border-color:var(--accent-line);background:linear-gradient(120deg,var(--accent-soft),transparent)">
        <div class="spread wrap" style="gap:14px">
          <div class="grow">
            <b>${tr('كارت عميلك لسه فاضي', 'Your customer card is still empty')}</b>
            <p class="small muted" style="margin:6px 0 0">${tr('مفيش مكافآت ولا كارت أختام، فأول عميل يفتح كارت هيقرا «مفيش مكافآت لسه». ضيف مكافآت البداية وعدّلها بعدين.', 'No rewards and no stamp card yet, so the first customer opens a card that reads "no rewards yet". Add the starter set, then edit it.')}</p>
          </div>
          <button class="btn primary" data-seed>${ic('sparkle')} ${tr('ضيف مكافآت البداية', 'Add starter rewards')}</button>
        </div>
      </div>` : ''}
      <div class="grid g4${needStarter ? ' mt' : ''}">
        ${kpi(t('members'), num(stats.loyalty?.members || 0), 'users')}
        ${kpi(t('points_issued'), num(stats.points_issued || 0), 'sparkle')}
        ${kpi(t('points_redeemed'), num(stats.points_redeemed || 0), 'gift')}
        ${kpi(t('rewards_redeemed'), num(stats.rewards_redeemed || 0), 'star')}
      </div>
      <div class="grid g2 mt">
        ${card(t('loyalty'), `<div class="card-pad stack" style="gap:12px">
          ${fieldRow(t('mode'), `<span class="badge accent">${t('mode_' + (s?.mode || 'both'))}</span>`)}
          ${fieldRow(t('points_per'), `${s?.points_per_currency || 0} × ${cur()}`)}
          ${fieldRow(t('welcome'), num(s?.welcome_points || 0))}
          ${fieldRow(t('birthday'), num(s?.birthday_points || 0))}
          ${fieldRow(t('min_redeem'), num(s?.min_redeem_points || 0))}
          ${fieldRow(t('stamp_goal'), num(s?.stamp_goal || 0))}
          ${fieldRow(t('reward'), esc(s?.stamp_reward_ar || tr('لسه مش محدد', 'Not set yet')))}
          <button class="btn primary sm" data-settings>${ic('edit')} ${t('edit')}</button>
        </div>`)}
        ${card(t('level_dist'), `<div class="card-pad">${L.donutChart((stats.level_distribution || []).map(l => ({ label: l.name, value: l.count })))}</div>`)}
      </div>
      ${card(t('loyalty') + ' · ' + t('stamp_goal'), `<div class="t-wrap">
        <table><thead><tr><th>${t('name_ar')}</th><th>${t('stamp_goal')}</th><th>${t('reward')}</th><th>${t('active')}</th><th></th></tr></thead>
        <tbody>${camps.map(c => `<tr><td class="cell-main">${esc(pick(c, 'name'))}</td><td class="num">${c.stamps_required}</td>
          <td>${esc(pick(c, 'reward'))}</td><td>${c.is_active ? '<span class="badge ok">' + t('active') + '</span>' : '<span class="badge">' + t('inactive') + '</span>'}</td>
          <td><button class="btn sm ghost" data-camp="${c.id}">${ic('edit')}</button></td></tr>`).join('') || `<tr><td colspan="5">${emptyBox()}</td></tr>`}</tbody></table></div>`,
        `<button class="btn sm" data-addcamp>${ic('plus')} ${t('add')}</button>`)}
      ${card(t('reward'), `<div class="t-wrap">
        <table><thead><tr><th>${t('name_ar')}</th><th>${t('type')}</th><th>${t('cost_points')}</th><th>${t('stock')}</th><th>${t('active')}</th><th></th></tr></thead>
        <tbody>${rewards.map(r => `<tr><td class="cell-main">${esc(pick(r, 'name'))}<div class="cell-sub">${esc(pick(r, 'description') || '')}</div></td>
          <td><span class="badge">${esc(t('k_' + r.kind) || r.kind)}</span></td><td class="num">${num(r.points_cost)}</td><td class="num">${r.stock ?? '∞'}</td>
          <td>${r.is_active ? '<span class="badge ok">' + t('active') + '</span>' : '<span class="badge">' + t('inactive') + '</span>'}</td>
          <td><button class="btn sm ghost" data-reward="${r.id}">${ic('edit')}</button>
              <button class="btn sm ghost" data-delreward="${r.id}">${ic('trash')}</button></td></tr>`).join('') || `<tr><td colspan="6">${emptyBox()}</td></tr>`}</tbody></table></div>`,
        `<button class="btn sm" data-addreward>${ic('plus')} ${t('add')}</button>`)}
      ${card(t('level'), `<div class="t-wrap"><table><thead><tr><th>${t('level')}</th><th>${t('points')}</th><th>${t('reward')}</th></tr></thead>
        <tbody>${levels.map(l => `<tr><td class="cell-main"><span class="badge" style="border-color:${esc(l.color)};color:${esc(l.color)}">${esc(pick(l, 'name'))}</span></td>
          <td class="num">${num(l.min_points)}+</td><td class="small">${esc(pick(l, 'benefits') || '')}</td></tr>`).join('')}</tbody></table></div>`)}`;

    host.querySelector('[data-settings]').onclick = () => {
      const fields = [
        { name: 'mode', label: t('mode'), type: 'select', options: [{ value: 'points', label: 'Points' }, { value: 'stamps', label: 'Stamps' }, { value: 'both', label: 'Both' }] },
        { name: 'points_per_currency', label: t('points_per'), type: 'number', step: '0.01' },
        { name: 'welcome_points', label: t('welcome'), type: 'number' },
        { name: 'birthday_points', label: t('birthday'), type: 'number' },
        { name: 'min_redeem_points', label: t('min_redeem'), type: 'number' },
        { name: 'stamp_goal', label: t('stamp_goal'), type: 'number' },
        { name: 'stamp_reward_ar', label: t('reward'), full: true },
        { name: 'is_active', label: t('active'), type: 'switch' }
      ];
      const m = L.modal({ title: t('loyalty'), body: `<div class="f2">${L.buildForm(fields, s || {})}</div>`,
        footer: `<button class="btn" data-x2>${t('cancel')}</button><button class="btn primary" data-save>${t('save')}</button>` });
      m.el.querySelector('[data-x2]').onclick = m.close;
      m.el.querySelector('[data-save]').onclick = async () => {
        const v = L.readForm(m.body, fields);
        for (const k of ['points_per_currency','welcome_points','birthday_points','min_redeem_points','stamp_goal'])
          v[k] = Number(v[k]) || 0;
        v.restaurant_id = rid();
        await L.api.upsert('loyalty_settings', v, 'restaurant_id');
        m.close(); L.toast(t('saved')); window.dispatchEvent(new HashChangeEvent('hashchange'));
      };
    };
    const campForm = row => {
      const fields = [
        { name: 'name_ar', label: t('name_ar') }, { name: 'stamps_required', label: t('stamp_goal'), type: 'number' },
        { name: 'reward_ar', label: t('reward'), full: true }, { name: 'is_active', label: t('active'), type: 'switch' }
      ];
      const m = L.modal({ title: t('add'), body: `<div class="f2">${L.buildForm(fields, row || { is_active: true, stamps_required: 8 })}</div>`,
        footer: `<button class="btn" data-x2>${t('cancel')}</button><button class="btn primary" data-save>${t('save')}</button>` });
      m.el.querySelector('[data-x2]').onclick = m.close;
      m.el.querySelector('[data-save]').onclick = async () => {
        const v = L.readForm(m.body, fields); v.restaurant_id = rid();
        v.stamps_required = Number(v.stamps_required) || 1;
        if (row) await L.api.upd('stamp_campaigns', { id: `eq.${row.id}` }, v); else await L.api.ins('stamp_campaigns', v);
        m.close(); L.toast(t('saved')); window.dispatchEvent(new HashChangeEvent('hashchange'));
      };
    };
    const rewardForm = row => {
      const fields = [
        { name: 'name_ar', label: t('name_ar') }, { name: 'name_en', label: t('name_en') },
        { name: 'kind', label: t('type'), type: 'select', options: [
          { value: 'free_item', label: 'Free item' }, { value: 'percent', label: 'Percent' },
          { value: 'fixed', label: 'Fixed' }, { value: 'free_product', label: 'Free product' }] },
        { name: 'points_cost', label: t('cost_points'), type: 'number' },
        { name: 'value', label: t('discount'), type: 'number', step: '0.01' },
        { name: 'stock', label: t('stock'), type: 'number' },
        { name: 'description_ar', label: t('description'), type: 'textarea', full: true },
        { name: 'is_active', label: t('active'), type: 'switch' }
      ];
      const m = L.modal({ title: t('add'), body: `<div class="f2">${L.buildForm(fields, row || { is_active: true, kind: 'free_item', points_cost: 100 })}</div>`,
        footer: `<button class="btn" data-x2>${t('cancel')}</button><button class="btn primary" data-save>${t('save')}</button>` });
      m.el.querySelector('[data-x2]').onclick = m.close;
      m.el.querySelector('[data-save]').onclick = async () => {
        const v = L.readForm(m.body, fields); v.restaurant_id = rid();
        v.points_cost = Number(v.points_cost) || 0; v.value = Number(v.value) || 0;
        if (v.stock !== null && v.stock !== undefined && v.stock !== '') v.stock = Number(v.stock);
        if (row) await L.api.upd('rewards', { id: `eq.${row.id}` }, v); else await L.api.ins('rewards', v);
        m.close(); L.toast(t('saved')); window.dispatchEvent(new HashChangeEvent('hashchange'));
      };
    };
    const seedBtn = host.querySelector('[data-seed]');
    if (seedBtn) seedBtn.onclick = async () => {
      seedBtn.disabled = true;
      const r = await L.api.rpc('seed_loyalty_starter', { p_restaurant: rid() });
      seedBtn.disabled = false;
      if (!r.ok || r.body?.ok === false) return L.toast(t('error'), 'bad');
      L.toast(tr('المكافآت اتضافت — عدّلها زي ما تحب', 'Starter rewards added — edit them as you like'));
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    };
    host.querySelector('[data-addcamp]').onclick = () => campForm(null);
    host.querySelectorAll('[data-camp]').forEach(b => b.onclick = () => campForm(camps.find(c => c.id === b.dataset.camp)));
    host.querySelector('[data-addreward]').onclick = () => rewardForm(null);
    host.querySelectorAll('[data-reward]').forEach(b => b.onclick = () => rewardForm(rewards.find(r => r.id === b.dataset.reward)));
    host.querySelectorAll('[data-delreward]').forEach(b => b.onclick = async () => {
      if (!await L.confirmDialog()) return;
      await L.api.del('rewards', { id: `eq.${b.dataset.delreward}` });
      L.toast(t('deleted')); window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
  }

  /* ----------------------------------------------------------- customers */
  async function customers(host) {
    const rows = await L.api.sel('customers', { restaurant_id: `eq.${rid()}`, select: '*', order: 'created_at.desc', limit: 1000 });
    const levels = await L.api.sel('levels', { restaurant_id: `eq.${rid()}`, select: '*' });
    const booked = await L.api.sel('dining_tables', { restaurant_id: `eq.${rid()}`, status: 'eq.reserved', select: 'reserved_phone,reserved_name,reserved_at' });
    const lvl = id => levels.find(l => l.id === id);
    const digits = v => String(v || '').replace(/\D/g, '').slice(-9);
    const bookedPhones = new Set((booked || []).map(b => digits(b.reserved_phone)).filter(Boolean));
    let seg = 'all';
    const match = c => seg === 'all' ? true
      : seg === 'ordered' ? (Number(c.visits) > 0 || Number(c.total_spent) > 0)
      : seg === 'never' ? !(Number(c.visits) > 0 || Number(c.total_spent) > 0)
      : bookedPhones.has(digits(c.phone));
    host.innerHTML = `
      <div class="row" style="gap:8px;margin-bottom:12px">
        <div class="search">${ic('search')}<input id="cq" placeholder="${t('search')}…"></div>
        <span class="grow"></span>
        <button class="btn sm" data-export>${t('export_excel')}</button>
        <button class="btn sm" data-sms>${ic('bell')} ${t('send_sms')}</button>
      </div>
      <div class="row" style="gap:8px;margin-bottom:14px">
        ${[['all', t('seg_all')], ['ordered', t('seg_ordered')], ['never', t('seg_never')], ['booked', t('seg_booked')]]
          .map(([k, l]) => `<button class="chip ${k === 'all' ? 'on' : ''}" data-seg="${k}">${l}</button>`).join('')}
        <span class="grow"></span><span class="badge" data-count>${rows.length}</span>
      </div>
      ${card('', `<div class="t-wrap"><table id="ctab"><thead><tr>
        <th>${t('customer')}</th><th>${t('phone')}</th><th>${t('points')}</th><th>${t('stamps')}</th>
        <th>${t('level')}</th><th>${t('visits')}</th><th>${t('spent')}</th><th>${t('last_visit')}</th></tr></thead>
        <tbody>${rows.map(c => `<tr data-c="${c.id}" style="cursor:pointer">
          <td><div class="cell-main">${esc(c.name)}</div><div class="cell-sub mono">${esc(c.membership_no)}</div></td>
          <td class="mono">${esc(c.phone)}</td>
          <td class="num">${num(c.points)}</td><td class="num">${num(c.stamps)}</td>
          <td>${lvl(c.level_id) ? `<span class="badge" style="border-color:${esc(lvl(c.level_id).color)};color:${esc(lvl(c.level_id).color)}">${esc(pick(lvl(c.level_id), 'name'))}</span>` : '—'}</td>
          <td class="num">${c.visits}</td><td class="num">${money(c.total_spent, cur())}</td>
          <td class="cell-sub">${c.last_visit_at ? ago(c.last_visit_at) : '—'}</td></tr>`).join('') || `<tr><td colspan="8">${emptyBox()}</td></tr>`}</tbody></table></div>`)}`;
    const apply = () => {
      const q = (host.querySelector('#cq').value || '').toLowerCase();
      let n = 0;
      host.querySelectorAll('#ctab tbody tr[data-c]').forEach(tr => {
        const c = rows.find(x => x.id === tr.dataset.c);
        const show = match(c) && tr.textContent.toLowerCase().includes(q);
        tr.style.display = show ? '' : 'none';
        if (show) n++;
      });
      host.querySelector('[data-count]').textContent = n;
    };
    host.querySelector('#cq').oninput = apply;
    host.querySelectorAll('[data-seg]').forEach(b => b.onclick = () => {
      seg = b.dataset.seg;
      host.querySelectorAll('[data-seg]').forEach(x => x.classList.toggle('on', x === b));
      apply();
    });
    host.querySelector('[data-export]').onclick = () => {
      const list = rows.filter(match);
      const head = [t('customer'), t('phone'), 'Membership', t('points'), t('stamps'), t('level'), t('visits'), t('spent'), t('last_visit')];
      const body = list.map(c => [c.name, c.phone, c.membership_no, c.points, c.stamps,
        lvl(c.level_id) ? pick(lvl(c.level_id), 'name') : '', c.visits, c.total_spent,
        c.last_visit_at ? dt(c.last_visit_at) + ' ' + tm(c.last_visit_at) : '']);
      L.downloadCSV(`customers-${seg}-${new Date().toISOString().slice(0, 10)}.csv`, [head, ...body]);
    };
    host.querySelector('[data-sms]').onclick = async () => {
      const rest = await L.api.one('restaurants', { id: `eq.${rid()}`, select: 'settings' });
      const cfg = ((rest && rest.settings && rest.settings.sms) || {});
      const gateway = !!(cfg.url && cfg.token);
      const list = rows.filter(match);
      const numbers = [...new Set(list.map(c => String(c.phone || '').replace(/[^\d+]/g, '')).filter(n => n.length >= 8))];
      const segName = { all: t('seg_all'), ordered: t('seg_ordered'), never: t('seg_never'), booked: t('seg_booked') }[seg] || '';
      const m = L.modal({
        title: t('sms_title'), wide: true,
        body: `<div class="stack" style="gap:16px">
          <div class="row" style="gap:12px;flex-wrap:wrap">
            <div class="kpi" style="padding:0;min-width:120px"><b style="font-size:26px">${numbers.length}</b>
              <span class="muted small">${t('customers_in_segment')} · ${esc(segName)}</span></div>
            <div class="grow"></div>
            <span class="badge ${gateway ? 'ok' : 'warn'} dot">${gateway ? tr('بوابة متوصلة', 'Gateway connected') : tr('مفيش بوابة متوصلة', 'No gateway connected')}</span>
          </div>
          <div class="field"><label>${tr('نص الرسالة', 'Message')}</label>
            <textarea id="smsMsg" rows="4" maxlength="480" placeholder="${tr('مثال: خصم ١٥٪ النهاردة على المشويات. كود LUNCH15', 'e.g. 15% off grills today. Code LUNCH15')}"></textarea>
            <span class="hint" id="smsCount">0 / 70 ${tr('حرف (رسالة واحدة)', 'characters (one SMS)')}</span></div>
          <div class="stack" style="gap:6px">
            <span class="hint">${tr('أول أرقام في القائمة:', 'First numbers in the list:')} <span class="mono">${numbers.slice(0, 3).join(' · ') || '—'}</span>${numbers.length > 3 ? ' ' + tr('و ' + (numbers.length - 3) + ' غيرهم', 'and ' + (numbers.length - 3) + ' more') : ''}</span>
            <span class="hint" style="color:var(--warn,#f5a524)">${tr('كل رسالة بتتكلف فلوس على حسابك عند مزود البوابة، ومش مجانية. إحنا مش بناخد منها حاجة، وبنبعت من بوابة بتملكها انت.', 'Every SMS costs money on your gateway account; it is not free. We take nothing from it, and sending goes through a gateway you own.')}</span>
            ${gateway ? '' : `<span class="hint">${tr('عشان الإرسال يشتغل: افتح الإعدادات ← رسائل SMS وحط رابط البوابة والتوكن بتاعك. لحد ما تعمل كده، القائمة بتتنسخ أو بتتنزل Excel وتبعت من أي تطبيق تاني.', 'To turn sending on: Settings → SMS gateway, paste your gateway URL and token. Until then the list can be copied or exported and sent from any other app.')}</span>`}
          </div>
        </div>`,
        footer: `<button class="btn" data-x5>${t('cancel')}</button>
          <button class="btn" data-copy>${ic('copy')} ${tr('انسخ الأرقام', 'Copy numbers')}</button>
          <button class="btn" data-csv>${t('export_excel')}</button>
          <button class="btn primary" data-send ${gateway ? '' : 'disabled title="' + tr('مفيش بوابة متوصلة', 'No gateway connected') + '"'}>${ic('bell')} ${tr('ابعت SMS', 'Send SMS')}</button>`
      });
      const msg = m.body.querySelector('#smsMsg');
      const counter = m.body.querySelector('#smsCount');
      const upd = () => {
        const len = msg.value.length;
        const parts = Math.max(1, Math.ceil(len / 70));
        counter.textContent = `${len} / 70 ${tr('حرف (رسالة واحدة)', 'characters (one SMS)')}` + (parts > 1 ? ` · ${parts} ${tr('رسائل', 'messages')} × ${numbers.length} ${tr('عميل', 'customers')}` : ` · ${numbers.length} ${tr('رسالة', 'messages')}`);
        counter.style.color = parts > 1 ? 'var(--warn,#f5a524)' : '';
      };
      msg.oninput = upd; upd();
      m.body.querySelector('[data-x5]').onclick = m.close;
      m.body.querySelector('[data-csv]').onclick = () => host.querySelector('[data-export]').click();
      m.body.querySelector('[data-copy]').onclick = async () => {
        try { await navigator.clipboard.writeText(numbers.join('\n')); L.toast(tr('اتنسخوا', 'Copied')); }
        catch (e) { L.toast(tr('المتصفح رفض النسخ', 'Browser refused clipboard'), 'bad'); }
      };
      const sendBtn = m.body.querySelector('[data-send]');
      if (!sendBtn.disabled) sendBtn.onclick = async () => {
        const text = msg.value.trim();
        if (!text) { L.toast(tr('اكتب الرسالة الأول', 'Write the message first'), 'bad'); return; }
        if (!confirm(tr('هتبعت ' + numbers.length + ' رسالة من بوابة مطعمك وهتتكلف فلوس. نكمل؟', 'This sends ' + numbers.length + ' messages through your gateway and costs money. Continue?'))) return;
        sendBtn.disabled = true;
        let ok = 0, bad = 0;
        for (const to of numbers) {
          try {
            const r = await fetch(cfg.url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.token },
              body: JSON.stringify({ to, message: text, sender: cfg.sender || '' })
            });
            if (r.ok) ok++; else bad++;
          } catch (e) { bad++; }
          sendBtn.textContent = `${ok + bad} / ${numbers.length}`;
        }
        L.toast(tr(`اتبعت ${ok} وفشلت ${bad}`, `Sent ${ok}, failed ${bad}`), bad ? 'bad' : 'ok');
        sendBtn.disabled = false;
      };
    };
    host.querySelectorAll('[data-c]').forEach(tr => tr.onclick = () => openCustomer(tr.dataset.c));
  }

  async function openCustomer(id) {
    const c = await L.api.one('customers', { id: `eq.${id}`, select: '*' });
    const [hist, orders, cardRow] = await Promise.all([
      L.api.sel('point_transactions', { customer_id: `eq.${id}`, select: '*', order: 'created_at.desc', limit: 15 }),
      L.api.sel('orders', { customer_id: `eq.${id}`, select: 'id,number,total,created_at,status', order: 'created_at.desc', limit: 8 }),
      L.api.one('loyalty_cards', { customer_id: `eq.${id}`, select: '*' })
    ]);
    const m = L.modal({
      title: c.name, wide: true,
      body: `<div class="grid g2" style="gap:16px">
        <div class="stack" style="gap:2px">
          ${fieldRow(t('phone'), esc(c.phone))}
          ${fieldRow(t('points'), num(c.points))}
          ${fieldRow(t('stamps'), num(c.stamps))}
          ${fieldRow(t('visits'), c.visits)}
          ${fieldRow(t('spent'), money(c.total_spent, cur()))}
          ${fieldRow(t('joined'), dt(c.created_at))}
          <div class="row" style="gap:8px;margin-top:12px">
            <button class="btn sm" data-adj>${ic('edit')} ${t('adjust')}</button>
            ${cardRow ? `<button class="btn sm" data-card>${ic('card')} ${t('loyalty')}</button>` : ''}
          </div>
        </div>
        <div>
          <h3 style="font-size:14px;margin-bottom:8px">${t('history')}</h3>
          <div class="t-wrap" style="max-height:260px"><table><tbody>
            ${hist.map(h => `<tr><td class="mono">${h.delta > 0 ? '+' : ''}${h.delta}</td><td class="small">${esc(h.reason || h.kind)}</td><td class="cell-sub">${ago(h.created_at)}</td></tr>`).join('') || `<tr><td>${emptyBox()}</td></tr>`}
          </tbody></table></div>
          <h3 style="font-size:14px;margin:16px 0 8px">${t('orders')}</h3>
          <div class="t-wrap" style="max-height:200px"><table><tbody>
            ${orders.map(o => `<tr><td class="mono">#${o.number}</td><td class="num">${money(o.total, cur())}</td><td class="cell-sub">${ago(o.created_at)}</td></tr>`).join('') || `<tr><td>${emptyBox()}</td></tr>`}
          </tbody></table></div>
        </div></div>`,
      footer: `<button class="btn" data-close>${t('close')}</button>`
    });
    m.el.querySelector('[data-close]').onclick = m.close;
    m.el.querySelector('[data-adj]').onclick = () => {
      const fields = [{ name: 'delta', label: t('points'), type: 'number' }, { name: 'reason', label: t('comment') }];
      const m2 = L.modal({ title: t('adjust'), body: `<div class="f2">${L.buildForm(fields)}</div>`,
        footer: `<button class="btn" data-x3>${t('cancel')}</button><button class="btn primary" data-ok>${t('save')}</button>` });
      m2.el.querySelector('[data-x3]').onclick = m2.close;
      m2.el.querySelector('[data-ok]').onclick = async () => {
        const v = L.readForm(m2.body, fields);
        const r = await L.api.rpc('adjust_points', { p_customer: id, p_delta: Number(v.delta), p_reason: v.reason });
        if (!r.ok || r.body?.ok === false) return L.toast(r.body?.error || t('error'), 'bad');
        m2.close(); m.close(); L.toast(t('saved')); window.dispatchEvent(new HashChangeEvent('hashchange'));
      };
    };
    if (cardRow) m.el.querySelector('[data-card]').onclick = () => window.open(L.cardURL(cardRow.token), '_blank');
  }

  /* ----------------------------------------------------------- analytics */
  async function analyticsView(host) {
    let days = 30;
    const draw = async () => {
      const a = await analytics(days);
      const daily = (a.daily || []).map(d => ({ label: dt(d.day, { month: 'numeric', day: 'numeric' }), value: d.revenue }));
      host.innerHTML = `
        <div class="row" style="gap:8px;margin-bottom:16px">
          ${[7, 30, 90].map(d => `<button class="chip ${days === d ? 'on' : ''}" data-d="${d}">${d} ${t('today')}</button>`).join('')}
        </div>
        <div class="grid g4">
          ${kpi(t('revenue'), money(a.totals?.revenue || 0, cur()), 'trend')}
          ${kpi(t('order_count'), num(a.totals?.orders || 0), 'bag')}
          ${kpi(t('aov'), money(a.totals?.aov || 0, cur()), 'percent')}
          ${kpi(t('customers_total'), num(a.customers?.total || 0), 'users', `${t('active_members')}: ${num(a.customers?.active || 0)}`)}
        </div>
        <div class="mt">${card(t('daily_revenue'), `<div class="card-pad">${L.areaChart(daily, { height: 260 })}</div>`)}</div>
        <div class="grid g2 mt">
          ${card(t('top_products'), `<div class="card-pad">${L.barList((a.top_products || []).map(p => ({ label: p.name, value: p.revenue })), { currency: cur() })}</div>`)}
          ${card(t('top_categories'), `<div class="card-pad">${L.barList((a.top_categories || []).map(p => ({ label: p.name, value: p.revenue })), { currency: cur() })}</div>`)}
        </div>
        <div class="grid g3 mt">
          ${card(t('traffic'), `<div class="card-pad stack" style="gap:6px">
            ${fieldRow(t('menu_views'), num(a.traffic?.menu_views || 0))}
            ${fieldRow(t('qr_scans'), num(a.traffic?.qr_scans || 0))}
            ${fieldRow('Site views', num(a.traffic?.site_views || 0))}
          </div>`)}
          ${card(t('by_type'), `<div class="card-pad">${L.donutChart([
            { label: t('dine_in'), value: a.by_type?.dine_in || 0 },
            { label: t('takeaway'), value: a.by_type?.takeaway || 0 },
            { label: t('delivery'), value: a.by_type?.delivery || 0 }], { size: 150 })}</div>`)}
          ${card(t('loyalty_stats'), `<div class="card-pad stack" style="gap:6px">
            ${fieldRow(t('members'), num(a.loyalty?.members || 0))}
            ${fieldRow(t('points_issued'), num(a.points_issued || 0))}
            ${fieldRow(t('points_redeemed'), num(a.points_redeemed || 0))}
            ${fieldRow(t('stamps'), num(a.stamps_earned || 0))}
          </div>`)}
        </div>`;
      host.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { days = +b.dataset.d; draw(); });
    };
    await draw();
  }

  /* -------------------------------------------------------------- offers */
  async function offers(host) {
    const rows = await L.api.sel('offers', { restaurant_id: `eq.${rid()}`, select: '*', order: 'created_at.desc' });
    host.innerHTML = `<div class="spread" style="margin-bottom:16px"><span class="badge">${rows.length}</span>
      <button class="btn primary sm" data-add>${ic('plus')} ${t('add')}</button></div>
      <div class="grid g3">${rows.map(o => `<div class="card card-pad stack" style="gap:8px">
        <div class="spread"><b>${esc(pick(o, 'title'))}</b>${o.is_active ? '<span class="badge ok">' + t('active') + '</span>' : '<span class="badge">' + t('inactive') + '</span>'}</div>
        <div class="small muted">${esc(pick(o, 'description') || '')}</div>
        <div class="row" style="gap:6px"><span class="badge accent">${o.kind === 'percent' ? o.value + '%' : money(o.value, cur())}</span>
          ${o.code ? `<span class="mono small">${esc(o.code)}</span>` : ''}</div>
        <div class="row" style="gap:6px;margin-top:4px">
          <button class="btn sm" data-e="${o.id}">${ic('edit')}</button>
          <button class="btn sm ghost" data-d="${o.id}">${ic('trash')}</button></div>
      </div>`).join('') || emptyBox()}</div>`;
    const form = row => {
      const fields = [
        { name: 'title_ar', label: t('name_ar') }, { name: 'title_en', label: t('name_en') },
        { name: 'kind', label: t('type'), type: 'select', options: [{ value: 'percent', label: '%' }, { value: 'fixed', label: 'Fixed' }, { value: 'free_item', label: 'Free item' }, { value: 'bogo', label: 'BOGO' }] },
        { name: 'value', label: t('discount'), type: 'number', step: '0.01' },
        { name: 'code', label: t('code') }, { name: 'min_order', label: t('min_order'), type: 'number' },
        { name: 'description_ar', label: t('description'), type: 'textarea', full: true },
        { name: 'is_active', label: t('active'), type: 'switch' }
      ];
      const m = L.modal({ title: row ? t('edit') : t('add'), body: `<div class="f2">${L.buildForm(fields, row || { is_active: true, kind: 'percent' })}</div>`,
        footer: `<button class="btn" data-x2>${t('cancel')}</button><button class="btn primary" data-save>${t('save')}</button>` });
      m.el.querySelector('[data-x2]').onclick = m.close;
      m.el.querySelector('[data-save]').onclick = async () => {
        const v = L.readForm(m.body, fields); v.restaurant_id = rid();
        v.value = Number(v.value) || 0; v.min_order = Number(v.min_order) || 0;
        if (row) await L.api.upd('offers', { id: `eq.${row.id}` }, v); else await L.api.ins('offers', v);
        m.close(); L.toast(t('saved')); window.dispatchEvent(new HashChangeEvent('hashchange'));
      };
    };
    host.querySelector('[data-add]').onclick = () => form(null);
    host.querySelectorAll('[data-e]').forEach(b => b.onclick = () => form(rows.find(r => r.id === b.dataset.e)));
    host.querySelectorAll('[data-d]').forEach(b => b.onclick = async () => {
      if (!await L.confirmDialog()) return;
      await L.api.del('offers', { id: `eq.${b.dataset.d}` }); L.toast(t('deleted')); window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
  }

  /* ------------------------------------------------------------- reviews */
  async function reviews(host) {
    const rows = await L.api.sel('reviews', { restaurant_id: `eq.${rid()}`, select: '*', order: 'created_at.desc' });
    host.innerHTML = `<div class="grid g3">${rows.map(r => `<div class="card card-pad stack" style="gap:8px">
      <div class="spread"><b>${esc(r.customer_name)}</b><span class="badge ${r.status === 'approved' ? 'ok' : r.status === 'pending' ? 'warn' : 'bad'}">${t('st_' + r.status)}</span></div>
      <div class="row" style="gap:2px;color:var(--warn)">${'★'.repeat(r.rating)}<span class="muted">${'★'.repeat(5 - r.rating)}</span></div>
      <div class="small">${esc(r.comment || '')}</div>
      <div class="cell-sub">${ago(r.created_at)}</div>
      <div class="row" style="gap:6px">
        <button class="btn sm" data-a="${r.id}">${ic('check')} ${t('approve')}</button>
        <button class="btn sm ghost" data-r="${r.id}">${ic('x')} ${t('reject')}</button>
        <button class="btn sm ghost" data-dd="${r.id}">${ic('trash')}</button>
      </div></div>`).join('') || emptyBox()}</div>`;
    const set = async (id, status) => { await L.api.upd('reviews', { id: `eq.${id}` }, { status }); L.toast(t('saved')); window.dispatchEvent(new HashChangeEvent('hashchange')); };
    host.querySelectorAll('[data-a]').forEach(b => b.onclick = () => set(b.dataset.a, 'approved'));
    host.querySelectorAll('[data-r]').forEach(b => b.onclick = () => set(b.dataset.r, 'rejected'));
    host.querySelectorAll('[data-dd]').forEach(b => b.onclick = async () => {
      if (!await L.confirmDialog()) return;
      await L.api.del('reviews', { id: `eq.${b.dataset.dd}` }); L.toast(t('deleted')); window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
  }

  /* ------------------------------------------------------------ qr codes */
  async function qrcodes(host) {
    const [tables, rest] = await Promise.all([
      L.api.sel('dining_tables', { restaurant_id: `eq.${rid()}`, select: '*', order: 'label' }),
      L.api.one('restaurants', { id: `eq.${rid()}`, select: 'slug,name_ar' })
    ]);
    const menuURL = L.publicSiteURL(rest.slug);
    host.innerHTML = `
      <div class="grid g2">
        ${card(t('menu') + ' · QR', `<div class="card-pad row" style="gap:20px;align-items:flex-start">
          <div class="qr-box" id="qr-menu"></div>
          <div class="stack" style="gap:10px">
            <b>${t('public_site')}</b>
            <code class="mono small">${esc(menuURL)}</code>
            <div class="row" style="gap:8px">
              <button class="btn sm" data-copy="${esc(menuURL)}">${ic('copy')} ${t('copy_link')}</button>
              <a class="btn sm" href="${esc(menuURL)}" target="_blank">${ic('globe')} ${t('view_site')}</a>
              <button class="btn sm" onclick="window.print()">${ic('download')} PDF</button>
              <a class="btn sm" href="./tap-admin.html">صفحة التاتش</a>
            </div>
          </div></div>`)}
        ${card(t('tables'), `<div class="card-pad grid" style="grid-template-columns:repeat(auto-fill,minmax(140px,1fr))">
          ${tables.map(tb => `<div class="stack" style="gap:6px;align-items:center">
            <div class="qr-box" data-qr="${tb.qr_token}"></div>
            <b class="small">${esc(tb.label)}</b></div>`).join('') || emptyBox()}</div>`)}
      </div>`;
    L.makeQR(host.querySelector('#qr-menu'), menuURL, 200);
    host.querySelectorAll('[data-qr]').forEach(node => {
      const url = `${L.publicSiteURL(rest.slug)}?t=${node.dataset.qr}`;
      L.makeQR(node, url, 140);
    });
    host.querySelectorAll('[data-copy]').forEach(b => b.onclick = () => L.copyText(b.dataset.copy));
  }

  /* -------------------------------------------------------- notifications */
  async function notifications(host) {
    const rows = await L.api.sel('notifications', { restaurant_id: `eq.${rid()}`, select: '*', order: 'created_at.desc', limit: 100 });
    host.innerHTML = `<div class="spread" style="margin-bottom:16px"><span class="badge">${rows.filter(r => !r.is_read).length} ${t('pending')}</span>
      <button class="btn sm" data-read>${ic('check')} ${t('all')}</button></div>
      <div class="stack">${rows.map(n => `<div class="card card-pad row" style="gap:14px;align-items:flex-start">
        <span class="avatar">${ic(n.kind === 'order' ? 'bag' : n.kind === 'review' ? 'star' : n.kind === 'loyalty_join' ? 'users' : 'bell')}</span>
        <div class="grow"><div class="spread"><b>${esc(n.title)}</b><span class="cell-sub">${ago(n.created_at)}</span></div>
          <div class="small muted">${esc(n.body || '')}</div></div>
        ${n.is_read ? '' : '<span class="badge accent dot">new</span>'}</div>`).join('') || emptyBox()}</div>`;
    host.querySelector('[data-read]').onclick = async () => {
      await L.api.upd('notifications', { restaurant_id: `eq.${rid()}`, is_read: 'eq.false' }, { is_read: true });
      L.toast(t('saved')); window.dispatchEvent(new HashChangeEvent('hashchange'));
    };
  }

  /* ----------------------------------------------------------------- team */
  async function team(host) {
    const rows = await L.api.sel('members', { restaurant_id: `eq.${rid()}`, select: '*', order: 'created_at' });
    host.innerHTML = `<div class="spread" style="margin-bottom:16px"><span class="badge">${rows.length}</span>
      <button class="btn primary sm" data-add>${ic('plus')} ${t('add_staff')}</button></div>
      ${card('', `<div class="t-wrap"><table><thead><tr><th>${t('full_name')}</th><th>${t('email')}</th><th>${t('role')}</th><th>${t('status')}</th><th></th></tr></thead>
        <tbody>${rows.map(m => `<tr><td class="cell-main">${esc(m.display_name || '—')}</td><td class="mono small">${esc(m.email || '')}</td>
          <td><span class="badge ${m.role === 'owner' ? 'accent' : ''}">${t(m.role)}</span></td>
          <td>${m.status === 'active' ? '<span class="badge ok">' + t('active') + '</span>' : '<span class="badge">' + t('inactive') + '</span>'}</td>
          <td>${m.role === 'owner' ? '' : `<button class="btn sm ghost" data-del="${m.id}">${ic('trash')}</button>`}</td></tr>`).join('')}</tbody></table></div>`)}`;
    host.querySelector('[data-add]').onclick = () => {
      const fields = [
        { name: 'email', label: t('email'), type: 'email' },
        { name: 'name', label: t('full_name') },
        { name: 'password', label: t('password'), hint: '6+ characters' },
        { name: 'role', label: t('role'), type: 'select', options: [
          { value: 'manager', label: t('manager') }, { value: 'cashier', label: t('cashier') },
          { value: 'staff', label: t('staff') }, { value: 'viewer', label: t('viewer') }] }
      ];
      const m = L.modal({ title: t('add_staff'), body: `<div class="f2">${L.buildForm(fields, { role: 'staff' })}</div>`,
        footer: `<button class="btn" data-x2>${t('cancel')}</button><button class="btn primary" data-save>${t('save')}</button>` });
      m.el.querySelector('[data-x2]').onclick = m.close;
      m.el.querySelector('[data-save]').onclick = async () => {
        const v = L.readForm(m.body, fields);
        const r = await L.api.rpc('add_staff', { p_restaurant: rid(), p_email: v.email, p_password: v.password, p_role: v.role, p_name: v.name });
        if (!r.ok || r.body?.ok === false) return L.toast(r.body?.error || t('error'), 'bad');
        m.close(); L.toast(t('saved')); window.dispatchEvent(new HashChangeEvent('hashchange'));
      };
    };
    host.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      if (!await L.confirmDialog()) return;
      await L.api.del('members', { id: `eq.${b.dataset.del}` }); L.toast(t('deleted')); window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
  }

  /* ------------------------------------------------------------- settings */
  async function settings(host) {
    const r = await L.api.one('restaurants', { id: `eq.${rid()}`, select: '*' });
    const s = r.settings || {};
    const gwTok = (L.getSession() || {}).access_token || '';
    const gw = (window.SZPay && gwTok) ? (await window.SZPay.account('restaurant', rid(), gwTok)) || {} : {};
    const tr = (ar, en) => (L.getLang() === 'en' ? en : ar);
    const DAYS = [['sat', tr('السبت', 'Sat')], ['sun', tr('الأحد', 'Sun')], ['mon', tr('الإثنين', 'Mon')], ['tue', tr('الثلاثاء', 'Tue')], ['wed', tr('الأربعاء', 'Wed')], ['thu', tr('الخميس', 'Thu')], ['fri', tr('الجمعة', 'Fri')]];
    const dropZone = (id, label, val, wide) => `<div class="field">
        <label>${label}</label>
        <label class="drop" for="${id}_f">
          <span class="drop-prev ${wide ? 'wide' : ''}">${val ? `<img src="${esc(val)}" alt="">` : ic('upload')}</span>
          <span class="drop-body">
            <span class="drop-t">${tr('اسحب صورة هنا أو اضغط للاختيار', 'Drag an image here or click to choose')}</span>
            <span class="hint">PNG / JPG / SVG · ${wide ? '1600×600' : '512×512'}</span>
          </span>
          <input type="file" id="${id}_f" hidden accept="image/*">
        </label>
        <input id="${id}" value="${esc(val || '')}" placeholder="${tr('أو الصق رابط الصورة', 'Or paste an image URL')}">
      </div>`;
    const swatch = (id, label, val) => `<div class="field"><label>${label}</label>
        <div class="swatch">
          <input type="color" id="${id}" value="${esc(val)}">
          <input class="hex" id="${id}_hex" value="${esc(val)}" spellcheck="false" maxlength="7" dir="ltr">
        </div></div>`;
    const TPLS = [
      { id: 'modern', ar: 'عصري', en: 'Modern', note_ar: 'داكن فخم', note_en: 'Dark, premium' },
      { id: 'cartoon', ar: 'كرتون', en: 'Cartoon', note_ar: 'حلويات وكشري', note_en: 'Sweets, koshary' },
      { id: 'trattoria', ar: 'إيطالي', en: 'Trattoria', note_ar: 'مطاعم وكافيهات', note_en: 'Italian, cafes' },
      { id: 'grill', ar: 'مشويات', en: 'Grill', note_ar: 'فحم وستيك', note_en: 'Charcoal grill' },
      { id: 'chinese', ar: 'صيني', en: 'Chinese', note_ar: 'أحمر وذهبي', note_en: 'Red and gold' }
    ];
    const tplPreview = id => ({
      cartoon: `<span class="tp tp-cartoon"><i></i><b></b><b></b></span>`,
      trattoria: `<span class="tp tp-trattoria"><em>Aa</em><i></i><b></b></span>`,
      grill: `<span class="tp tp-grill"><i></i><b></b><b></b></span>`,
      chinese: `<span class="tp tp-chinese"><i></i><b></b><b></b></span>`
    }[id] || `<span class="tp tp-modern"><i></i><b></b><b></b></span>`);
    host.innerHTML = `<div class="form-page">
      <section class="card">
        <div class="card-head"><h3>${t('settings')}</h3></div>
        <div class="card-pad stack" style="gap:16px">
          <div class="frow">
            <div class="field"><label>${t('restaurant_name')}</label><input id="s_name" value="${esc(r.name_ar || '')}"></div>
            <div class="field"><label>${t('name_en')}</label><input id="s_name_en" value="${esc(r.name_en || '')}"></div>
          </div>
          <div class="frow">
            <div class="field"><label>${t('tagline')}</label><input id="s_tag" value="${esc(r.tagline_ar || '')}"></div>
            <div class="field"><label>${t('phone2')}</label><input id="s_phone" value="${esc(r.phone || '')}" inputmode="tel"></div>
          </div>
          <div class="frow">
            <div class="field"><label>${t('address')}</label><input id="s_addr" value="${esc(r.address_ar || '')}"></div>
            <div class="field"><label>${t('maps')}</label><input id="s_maps" value="${esc(r.maps_url || '')}" placeholder="https://maps.google.com/..."></div>
          </div>
          <div class="frow">
            <div class="field"><label>Instagram</label><input id="s_ig" value="${esc(r.instagram || '')}" placeholder="elnakhla"></div>
            <div class="field"><label>${t('tax')}</label><input id="s_tax" type="number" min="0" max="100" value="${esc(s.tax_rate || 0)}"></div>
          </div>
          <div class="frow">
            <div class="field"><label>${t('delivery_fee')}</label><input id="s_fee" type="number" min="0" value="${esc(s.delivery?.fee || 0)}"></div>
            <div class="field"><label>${t('min_order')}</label><input id="s_min" type="number" min="0" value="${esc(s.delivery?.min_order || 0)}"></div>
          </div>
          <div class="field"><label>${t('about')}</label><textarea id="s_about" rows="3">${esc(r.about_ar || '')}</textarea></div>
        </div>
      </section>

      <section class="card">
        <div class="card-head"><h3>${tr('قالب الموقع', 'Site template')}</h3>
          <span class="cell-sub">${tr('شكل منيو العملاء', 'How the customer menu looks')}</span></div>
        <div class="card-pad">
          <div class="tpl-grid">
            ${TPLS.map(tp => `<label class="tpl-opt">
              <input type="radio" name="tpl" value="${tp.id}" ${(r.menu_theme || 'modern') === tp.id ? 'checked' : ''}>
              ${tplPreview(tp.id)}
              <span class="tpl-name">${tr(tp.ar, tp.en)}</span>
              <span class="tpl-note">${tr(tp.note_ar, tp.note_en)}</span>
            </label>`).join('')}
          </div>
          <p class="hint" style="margin:10px 0 0">${tr('الشعار والألوان وصورة الغلاف بتتطبق على أي قالب.', 'Your logo, colours and cover photo apply to every template.')}</p>
        </div>
      </section>

      <section class="card">
        <div class="card-head"><h3>${tr('الطلب بالشات والكلام', 'Chat and voice ordering')}</h3>
          <span class="badge ok">${tr('شغال', 'Live')}</span></div>
        <div class="card-pad stack" style="gap:10px">
          <p class="hint" style="margin:0">${tr('العملاء يقدروا يطلبوا من المنيو بالكلام أو بالشات. النظام بيفهم أسماء الأصناف والكميات من غير أي مفتاح مدفوع.', 'Customers can order from the menu by voice or chat. It understands dish names and quantities with no paid key.')}</p>
          <p class="hint" style="margin:0">${tr('ملاحظة للمطعم فقط: مفيش مفتاح ذكاء اصطناعي متوصل، فالطلب بيتفهم بمطابقة أسماء الأصناف. أي صنف مش موجود بيقول للعميل إنه مش لاقيه بدل ما يسكته.', 'Owner note: no AI key is connected, so orders are matched against dish names. Anything not on the menu is named back to the customer rather than silently dropped.')}</p>
        </div>
      </section>

      <section class="card">
        <div class="card-head"><h3>${tr('بوابة رسائل SMS', 'SMS gateway')}</h3>
          <span class="badge ${(s.sms && s.sms.url && s.sms.token) ? 'ok' : 'warn'} dot">${(s.sms && s.sms.url && s.sms.token) ? tr('متوصلة', 'Connected') : tr('مش متوصلة', 'Not connected')}</span></div>
        <div class="card-pad stack" style="gap:12px">
          <p class="hint" style="margin:0">${tr('الرسائل بتتبعت من بوابة بتملكها انت، وبتتحاسب عليها من عندها. سيبها فاضية لو مش عايز تبعت من هنا.', 'Messages go through a gateway you own and you pay that provider. Leave it empty to keep sending elsewhere.')}</p>
          <div class="frow">
            <div class="field"><label>${tr('رابط البوابة', 'Gateway URL')}</label><input id="s_sms_url" dir="ltr" value="${esc((s.sms && s.sms.url) || '')}" placeholder="https://gateway.example.com/send"></div>
            <div class="field"><label>${tr('التوكن', 'Token')}</label><input id="s_sms_token" dir="ltr" type="password" value="${esc((s.sms && s.sms.token) || '')}" placeholder="••••••"></div>
          </div>
          <div class="frow">
            <div class="field"><label>${tr('اسم المرسل', 'Sender ID')}</label><input id="s_sms_sender" dir="ltr" value="${esc((s.sms && s.sms.sender) || '')}" placeholder="ELNAKHLA"></div>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="card-head"><h3>${tr('الهوية', 'Identity')}</h3></div>
        <div class="card-pad stack" style="gap:16px">
          <div class="frow">
            ${dropZone('s_logo', t('logo'), r.logo_url, false)}
            ${dropZone('s_cover', t('cover'), r.cover_url, true)}
          </div>
          <div class="frow">
            ${swatch('s_c1', tr('الألوان', 'Primary colour'), r.primary_color || '#8b5cf6')}
            ${swatch('s_c2', tr('اللون الثاني', 'Secondary colour'), r.accent_color || '#22d3ee')}
          </div>
          <div class="frow">
            <div class="field"><label>${tr('المظهر', 'Appearance')}</label><select id="s_theme">
              <option value="dark" ${r.theme === 'dark' ? 'selected' : ''}>${tr('داكن', 'Dark')}</option>
              <option value="light" ${r.theme === 'light' ? 'selected' : ''}>${tr('فاتح', 'Light')}</option></select></div>
            <div class="field"><label>${t('language')}</label><select id="s_loc">
              <option value="ar" ${r.default_locale === 'ar' ? 'selected' : ''}>العربية</option>
              <option value="en" ${r.default_locale === 'en' ? 'selected' : ''}>English</option></select></div>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="card-head"><h3>${t('public_site')}</h3></div>
        <div class="card-pad stack" style="gap:16px">
          <div class="field"><label>${tr('رابط المنيو', 'Menu link')}</label>
            <div class="link-row">
              <code class="mono small">${esc(L.publicSiteURL(r.slug))}</code>
              <a class="btn sm" href="${esc(L.publicSiteURL(r.slug))}" target="_blank">${ic('globe')} ${t('view_site')}</a>
              <button class="btn sm" data-copy>${ic('copy')} ${t('copy_link')}</button>
            </div>
          </div>
          <div class="field"><label>${t('hours')}</label>
            <div class="hours">
              ${DAYS.map(([d, lbl]) => {
                const h = (s.hours || {})[d] || { open: '12:00', close: '23:59' };
                return `<div class="hour-row"><span class="hour-day">${lbl}</span>
                  <input type="time" data-h="${d}" data-k="open" value="${esc(h.open)}">
                  <span class="hour-sep">—</span>
                  <input type="time" data-h="${d}" data-k="close" value="${esc(h.close)}">
                  <label class="switch" title="${tr('مغلق', 'Closed')}"><input type="checkbox" data-h="${d}" data-k="closed" ${h.closed ? 'checked' : ''}><i></i></label></div>`;
              }).join('')}
            </div>
          </div>
        </div>
      </section>

      <section class="card" id="gw_card">
        <div class="card-head"><h3>${tr('بوابة الدفع', 'Payment gateway')}</h3>
          <span class="badge ${gw.enabled ? 'ok' : 'warn'} dot">${gw.enabled
            ? tr('مفعّلة', 'On') : tr('مقفولة', 'Off')}</span></div>
        <div class="card-pad stack" style="gap:12px">
          <p class="hint" style="margin:0">${tr('اربط حسابك إنت عند البوابة، والعميل يدفع بالكارت على صفحتهم. الفلوس بتوصل لحسابك إنت، وبيانات الكارت مش بتوصل لسهلهالي.', 'Connect your own gateway account. The customer pays on their hosted page, the money lands in your account, and card data never reaches Sahlahaly.')}</p>
          <div class="gw-list">
            ${(window.SZPay ? SZPay.PROVIDERS : []).map(p => {
              const isOn = gw.enabled && gw.provider === p.id;
              const picked = isOn;
              return `<button type="button" class="gw-row${picked ? ' on' : ''}" data-gwpick="${p.id}">
                ${p.logo ? `<img class="gw-logo" src="${esc(p.logo)}" alt="" loading="lazy">` : `<span class="gw-logo gw-logo-txt">${tr('تجربة', 'Test')}</span>`}
                <span class="gw-txt"><b>${esc(p.ar || p.name)}</b><i>${esc(p.where || '')}</i></span>
                <span class="badge ${isOn ? 'ok' : (p.ready ? 'warn' : '')} dot">${isOn ? tr('متصل', 'Connected') : (p.ready ? tr('مش متصل', 'Not connected') : tr('قريباً', 'Soon'))}</span>
                <span class="gw-go">${isOn ? tr('إدارة', 'Manage') : (p.ready ? tr('اربط', 'Connect') : tr('مش متاح', 'Unavailable'))}</span>
              </button>`;
            }).join('')}
          </div>
          <div id="gw_form"></div>
          <p class="hint" style="margin:0" id="gw_msg">${tr('لو البوابة مقفولة، الطلب بيمشي زي دلوقتي من غير دفع أونلاين.', 'With the gateway off, orders keep working exactly as they do now.')}</p>
        </div>
      </section>

      <div class="save-bar">
        <span class="hint" id="s_dirty"></span>
        <button class="btn primary" id="s_save">${ic('check')} ${t('save')}</button>
      </div>
    </div>`;

    const up = async (f, field) => {
      const url = await L.api.upload(f, 'brand');
      await L.api.upd('restaurants', { id: `eq.${rid()}` }, { [field]: url });
      L.toast(t('saved'));
    };
    host.querySelector('#s_logo_f').onchange = e => e.target.files[0] && up(e.target.files[0], 'logo_url').then(() => location.reload());
    host.querySelector('#s_cover_f').onchange = e => e.target.files[0] && up(e.target.files[0], 'cover_url').then(() => location.reload());
    host.querySelector('[data-copy]').onclick = () => L.copyText(L.publicSiteURL(r.slug));

    ['s_c1', 's_c2'].forEach(id => {
      const pick = host.querySelector('#' + id), hex = host.querySelector('#' + id + '_hex');
      pick.oninput = () => { hex.value = pick.value; };
      hex.onchange = () => { if (/^#[0-9a-f]{6}$/i.test(hex.value)) pick.value = hex.value; else hex.value = pick.value; };
    });
    const dirty = host.querySelector('#s_dirty');
    host.querySelectorAll('input,select,textarea').forEach(el => el.addEventListener('input', () => { dirty.textContent = tr('تغييرات غير محفوظة', 'Unsaved changes'); }));

    host.querySelector('#s_save').onclick = async () => {
      const hours = { ...(s.hours || {}) };
      host.querySelectorAll('[data-h]').forEach(el => {
        const d = el.dataset.h, k = el.dataset.k;
        hours[d] = hours[d] || {};
        hours[d][k] = k === 'closed' ? el.checked : el.value;
      });
      const patch = {
        name_ar: host.querySelector('#s_name').value, name_en: host.querySelector('#s_name_en').value,
        tagline_ar: host.querySelector('#s_tag').value, phone: host.querySelector('#s_phone').value,
        address_ar: host.querySelector('#s_addr').value, maps_url: host.querySelector('#s_maps').value,
        instagram: host.querySelector('#s_ig').value, about_ar: host.querySelector('#s_about').value,
        logo_url: host.querySelector('#s_logo').value || null, cover_url: host.querySelector('#s_cover').value || null,
        primary_color: host.querySelector('#s_c1').value, accent_color: host.querySelector('#s_c2').value,
        theme: host.querySelector('#s_theme').value, default_locale: host.querySelector('#s_loc').value,
        menu_theme: (host.querySelector('input[name=tpl]:checked') || {}).value || 'modern',
        settings: { ...s, hours, tax_rate: Number(host.querySelector('#s_tax').value) || 0,
          sms: { url: (host.querySelector('#s_sms_url').value || '').trim(), token: (host.querySelector('#s_sms_token').value || '').trim(), sender: (host.querySelector('#s_sms_sender').value || '').trim() },
          delivery: { ...(s.delivery || {}), fee: Number(host.querySelector('#s_fee').value) || 0, min_order: Number(host.querySelector('#s_min').value) || 0 } }
      };
      await L.api.upd('restaurants', { id: `eq.${rid()}` }, patch);
      L.toast(t('saved')); dirty.textContent = ''; setTimeout(() => location.reload(), 600);
    };

    /* ------------------------------------------------ payment gateway */
    const gwMsg = host.querySelector('#gw_msg');
    const gwForm = host.querySelector('#gw_form');
    const gwBox = host.querySelector('#gw_card');
    let gwPicked = (gw && gw.enabled) ? gw.provider : '';
    const renderGwForm = () => {
      if (!gwPicked || !window.SZPay) { gwForm.innerHTML = ''; return; }
      const p = SZPay.provider(gwPicked);
      const val = f => f.k === 'merchant_id' ? (gw.merchant_id || '')
        : f.k === 'integration_id' ? (gw.integration_id || '')
        : f.k === 'iframe_id' ? (gw.iframe_id || '')
        : ((gw.config || {})[f.k] || '');
      const saved = f => f.k === 'api_key' ? !!gw.has_api_key
        : f.k === 'hmac_secret' ? !!gw.has_hmac_secret
        : !!gw.has_secret_key;
      const fields = (p.fields || []).map(f => `<div class="field"><label>${esc(f.label)}</label>
        <input id="gw_${f.k}" ${f.secret ? 'type="password"' : `value="${esc(val(f))}"`} dir="${f.dir || 'ltr'}"
          placeholder="${f.secret ? (saved(f) ? tr('محفوظ ✓ — سيبه فاضي', 'saved ✓') : '••••••') : esc(f.ph || '')}"></div>`).join('');
      gwForm.innerHTML = `<div class="gw-form">
        <div class="spread"><b>${esc(p.ar || p.name)}</b>${p.ready ? '' : `<span class="badge warn">${tr('محتاجة حساب ومراجعة KYC', 'Needs an account and KYC')}</span>`}</div>
        ${fields ? `<div class="frow" style="margin-top:10px">${fields}</div>` : ''}
        ${p.id === 'sandbox' ? `<p class="hint">${tr('وضع التجربة بيمشي على نفس المسار الحقيقي من غير أي حساب.', 'Sandbox runs the real path with no account.')}</p>` : `
        <div class="frow" style="margin-top:10px">
          <div class="field"><label>${tr('الوضع', 'Mode')}</label><select id="gw_mode">
            <option value="test" ${gw.mode !== 'live' ? 'selected' : ''}>${tr('تجربة', 'Test')}</option>
            <option value="live" ${gw.mode === 'live' ? 'selected' : ''}>${tr('حقيقي', 'Live')}</option></select></div>
        </div>`}
        <label class="switch" style="margin-top:12px"><input type="checkbox" id="gw_on" ${gw.enabled && gw.provider === p.id ? 'checked' : ''}><i></i>
          <span class="hint" style="margin-inline-start:8px">${tr('فعّل الدفع بالكارت للعملاء', 'Take card payments')}</span></label>
        <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">
          <button class="btn primary sm" id="gw_save" ${p.ready ? '' : 'disabled'}>${ic('check')} ${tr('احفظ', 'Save')}</button>
          ${p.ready ? `<button class="btn sm" id="gw_test">${tr('اختبر الاتصال', 'Test')}</button>` : ''}
        </div>
      </div>`;
      const saveBtn = gwForm.querySelector('#gw_save');
      if (saveBtn) saveBtn.onclick = async () => {
        const vals = {};
        (p.fields || []).forEach(f => { const el = gwForm.querySelector('#gw_' + f.k); if (el) vals[f.k] = el.value; });
        const modeEl = gwForm.querySelector('#gw_mode');
        const onEl = gwForm.querySelector('#gw_on');
        const cfg = SZPay.toPayload(p.id, vals, !!(onEl && onEl.checked), modeEl ? modeEl.value : 'test');
        if (p.id === 'kashier' && !cfg.merchantId) return L.toast(tr('حط الـ Merchant ID', 'Add the merchant id'), 'bad');
        if (p.id === 'paymob' && (!cfg.integrationId || !cfg.iframeId)) return L.toast(tr('ناقص Integration ID أو iFrame ID', 'Integration or iframe id is missing'), 'bad');
        const res = await SZPay.save('restaurant', rid(), cfg, gwTok);
        if (res.ok) { L.toast(tr('البوابة اتحفظت', 'Gateway saved')); setTimeout(() => location.reload(), 700); }
        else L.toast(tr('ماحصلش حفظ', 'Could not save'), 'bad');
      };
      const testBtn = gwForm.querySelector('#gw_test');
      if (testBtn) testBtn.onclick = async () => {
        gwMsg.textContent = tr('بنجرب المفاتيح…', 'Testing…');
        const res = await SZPay.verify('restaurant', rid(), gwTok);
        gwMsg.textContent = res.ok ? (res.note || tr('المفاتيح شغالة.', 'Keys work.'))
          : (SZPay.say(res.error) || tr('المفاتيح مش شغالة.', 'Keys did not work.'));
        if (res.checkout_url) window.open(res.checkout_url, '_blank', 'noopener');
      };
    };
    gwBox.querySelectorAll('[data-gwpick]').forEach(b => b.onclick = () => {
      gwPicked = b.getAttribute('data-gwpick');
      gwBox.querySelectorAll('.gw-row').forEach(r => r.classList.toggle('on', r === b));
      renderGwForm();
    });
    renderGwForm();
  }


  /* ------------------------------------------------------------- kitchen */
  async function kitchen(host) {
    let ringTimer = null, ctxAudio = null, ringing = false;
    const beep = () => {
      try {
        if (!ctxAudio) ctxAudio = new (window.AudioContext || window.webkitAudioContext)();
        if (ctxAudio.state === 'suspended') return;
        const t0 = ctxAudio.currentTime;
        [880, 1320].forEach((f, i) => {
          const o = ctxAudio.createOscillator(), g = ctxAudio.createGain();
          o.type = 'sine'; o.frequency.value = f;
          g.gain.setValueAtTime(0.0001, t0 + i * 0.18);
          g.gain.exponentialRampToValueAtTime(0.35, t0 + i * 0.18 + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.18 + 0.16);
          o.connect(g); g.connect(ctxAudio.destination);
          o.start(t0 + i * 0.18); o.stop(t0 + i * 0.18 + 0.18);
        });
      } catch (e) { /* audio unavailable */ }
    };
    const startRing = () => { if (ringing) return; ringing = true; beep(); ringTimer = setInterval(beep, 3200); };
    const stopRing = () => { ringing = false; if (ringTimer) clearInterval(ringTimer); ringTimer = null; };

    /* ------------------------------------------------ phone / tablet push */
    const VAPID = 'BFDloMXDTYgyCwbGKynsD5QCuKbLqpEReFPQkn5XB-EtGEKv_e5Gz9jxhkXfAhuDd0rAOKSP5Xq6AkJ9jlxNePk';
    const b64u = s => {
      const pad = '='.repeat((4 - s.length % 4) % 4);
      const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
      return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
    };
    let pushState = 'off';
    const pushInfo = async () => {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) return 'unsupported';
      if (window.Notification && Notification.permission === 'denied') return 'denied';
      try {
        const reg = await navigator.serviceWorker.getRegistration('./');
        const sub = reg && await reg.pushManager.getSubscription();
        if (sub) return 'on';
      } catch (e) { /* not registered yet */ }
      return window.Notification && Notification.permission === 'granted' ? 'ready' : 'off';
    };
    const enablePush = async () => {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        return L.toast(tr('المتصفح ده مش بيدعم الإشعارات', 'This browser has no push support'));
      }
      if (window.Notification && Notification.permission === 'denied') {
        return L.toast(tr('الإشعارات مقفولة من إعدادات المتصفح', 'Notifications are blocked in the browser settings'));
      }
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') return L.toast(tr('من غير موافقة على الإشعارات مفيش رنة', 'Without permission there is no ring'));
      try {
        const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
        await navigator.serviceWorker.ready;
        let sub = await reg.pushManager.getSubscription();
        if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(VAPID) });
        const j = sub.toJSON();
        await L.api.upsert('push_subs', [{
          restaurant_id: rid(), endpoint: sub.endpoint,
          p256dh: j.keys.p256dh, auth: j.keys.auth,
          ua: String(navigator.userAgent).slice(0, 140)
        }], 'endpoint');
        L.toast(tr('الإشعارات اتوصلت، اقفل التاب وهيرن برضه', 'Notifications connected, close the tab and it still rings'));
      } catch (e) {
        L.toast(tr('مقدرتش أوصّل الإشعارات', 'Could not connect notifications'));
      }
      pushState = await pushInfo();
      draw();
    };
    pushState = await pushInfo();
    const pushLabel = () => pushState === 'on' ? tr('الإشعارات شغالة', 'Notifications on')
      : pushState === 'unsupported' ? tr('المتصفح مش بيدعم الإشعارات', 'No push support')
      : pushState === 'denied' ? tr('الإشعارات مقفولة من المتصفح', 'Blocked in browser')
      : tr('شغّل الإشعارات على الموبايل', 'Enable phone notifications');

    const draw = async () => {
      const orders = await L.api.sel('orders', { restaurant_id: `eq.${rid()}`, status: 'in.(new,preparing)', select: '*', order: 'created_at.asc' });
      const ids = orders.map(o => o.id);
      const items = ids.length ? await L.api.sel('order_items', { order_id: `in.(${ids.join(',')})`, select: '*' }) : [];
      const fresh = orders.filter(o => o.status === 'new');
      const audioLocked = !ctxAudio || ctxAudio.state === 'suspended';
      host.innerHTML = `
        <div class="spread" style="margin-bottom:14px;flex-wrap:wrap;gap:10px">
          <div class="row" style="gap:8px">
            <span class="badge ${fresh.length ? 'bad' : 'ok'} dot">${fresh.length ? tr('في ' + fresh.length + ' أوردر مستني', fresh.length + ' waiting') : tr('كله متستلم', 'All accepted')}</span>
            <span class="badge">${orders.length} ${tr('شغال', 'active')}</span>
          </div>
          <div class="row" style="gap:8px">
            <button class="btn sm ${audioLocked ? 'primary' : ''}" data-sound>${ic('bell')} ${audioLocked ? tr('شغّل صوت التنبيه', 'Enable alert sound') : tr('الصوت شغال', 'Sound on')}</button>
            <button class="btn sm ${pushState === 'on' ? 'ghost' : 'primary'}" data-push>${ic('bell')} ${pushLabel()}</button>
            <button class="btn sm" data-again>${ic('refresh')} ${tr('تحديث', 'Refresh')}</button>
          </div>
        </div>
        ${orders.length ? `<div class="kds">${orders.map(o => {
          const its = items.filter(i => i.order_id === o.id);
          const isNew = o.status === 'new';
          return `<article class="kds-card ${isNew ? 'is-new' : ''}">
            <header>
              <b>#${esc(o.number || o.id.slice(0, 4))}</b>
              <span class="badge ${isNew ? 'bad' : 'info'} dot">${isNew ? tr('جديد', 'New') : tr('بيتحضر', 'Preparing')}</span>
              <span class="kds-time">${ago(o.created_at)}</span>
            </header>
            <div class="kds-meta">${esc(typeLabel(o.type))}${o.table_label ? ' · ' + esc(o.table_label) : ''}${o.customer_name ? ' · ' + esc(o.customer_name) : ''}</div>
            <ul class="kds-items">${its.map(i => `<li><span>${esc(i.qty)} × ${esc(pick(i, 'name') || i.name || '')}</span>${(i.options || []).length ? `<em>${esc((i.options || []).join('، '))}</em>` : ''}</li>`).join('') || `<li class="muted">${tr('مفيش أصناف', 'No items')}</li>`}</ul>
            ${o.notes ? `<p class="kds-note">${esc(o.notes)}</p>` : ''}
            <footer>
              <b>${money(o.total, state.cur)}</b>
              ${isNew ? `<button class="btn primary" data-accept="${o.id}">${ic('check')} ${tr('استلمت الطلب', 'Accept order')}</button>`
                      : `<button class="btn" data-done="${o.id}">${ic('check')} ${tr('خلص', 'Done')}</button>`}
            </footer>
          </article>`;
        }).join('')}</div>` : emptyBox(tr('مفيش أوردرات', 'No orders'), tr('أول ما ييجي أوردر هيظهر هنا وهيرن.', 'A new order shows up here and rings.'))}`;

      host.querySelectorAll('[data-accept]').forEach(b => b.onclick = async () => {
        await L.api.upd('orders', { id: `eq.${b.dataset.accept}` }, { status: 'preparing' });
        L.toast(tr('تم استلام الطلب', 'Order accepted'));
        draw();
      });
      host.querySelectorAll('[data-done]').forEach(b => b.onclick = async () => {
        await L.api.upd('orders', { id: `eq.${b.dataset.done}` }, { status: 'completed' });
        draw();
      });
      host.querySelector('[data-again]').onclick = draw;
      host.querySelector('[data-push]').onclick = enablePush;
      host.querySelector('[data-sound]').onclick = async () => {
        try {
          if (!ctxAudio) ctxAudio = new (window.AudioContext || window.webkitAudioContext)();
          await ctxAudio.resume();
          beep();
        } catch (e) { L.toast(tr('المتصفح مش سامح بالصوت', 'Browser blocked audio'), 'bad'); }
        draw();
      };
      if (fresh.length) startRing(); else stopRing();
    };

    await draw();
    const poll = setInterval(() => { if (document.body.contains(host)) draw(); else cleanup(); }, 12000);
    const cleanup = () => { stopRing(); clearInterval(poll); window.removeEventListener('hashchange', cleanup); };
    window.addEventListener('hashchange', cleanup);
  }

  /* ---------------------------------------------------------------- audit */
  async function audit(host) {
    const rows = await L.api.sel('audit_logs', { restaurant_id: `eq.${rid()}`, select: '*', order: 'created_at.desc', limit: 200 });
    host.innerHTML = card(t('audit'), `<div class="t-wrap"><table><thead><tr>
      <th>${t('time')}</th><th>${t('staff')}</th><th>${t('actions')}</th><th></th></tr></thead>
      <tbody>${rows.map(r => `<tr><td class="cell-sub">${dt(r.created_at)} ${tm(r.created_at)}</td>
        <td class="cell-main">${esc(r.actor_name || '—')}</td><td><span class="badge">${esc(r.action)}</span></td>
        <td class="mono tiny truncate" style="max-width:280px">${esc(JSON.stringify(r.details || {}))}</td></tr>`).join('') || `<tr><td colspan="4">${emptyBox()}</td></tr>`}</tbody></table></div>`);
  }

  /* ---------------------------------------------------------- publishing */
  async function publishing(host) {
    const [rest, tables, sres] = await Promise.all([
      L.api.one('restaurants', { id: `eq.${rid()}`, select: '*' }),
      L.api.sel('dining_tables', { restaurant_id: `eq.${rid()}`, select: '*', order: 'label' }),
      L.api.rpc('publish_stats', { p_restaurant: rid(), p_days: 30 })
    ]);
    const st = (sres.ok && sres.body) || {};
    const url = L.publicSiteURL(rest.slug);
    const [cats, prods] = await Promise.all([
      L.api.sel('categories', { restaurant_id: `eq.${rid()}`, select: 'id', limit: 1 }),
      L.api.sel('products', { restaurant_id: `eq.${rid()}`, select: 'id', limit: 1 })
    ]);
    const s = rest.settings || {};
    const checks = [
      { ok: !!rest.logo_url, label: tr('لوجو المطعم', 'Restaurant logo') },
      { ok: !!rest.cover_url, label: tr('صورة الغلاف', 'Cover photo') },
      { ok: !!rest.phone, label: tr('رقم التليفون', 'Phone number') },
      { ok: !!(s.hours && Object.keys(s.hours).length), label: tr('مواعيد العمل', 'Opening hours') },
      { ok: cats.length > 0, label: tr('أقسام المنيو', 'Menu categories') },
      { ok: prods.length > 0, label: tr('أصناف في المنيو', 'Dishes in the menu') }
    ];
    const readyCount = checks.filter(c => c.ok).length;

    const firstRun = /(^|&)first=1(&|$)/.test((location.hash.split('?')[1] || ''));
    host.innerHTML = `
      ${firstRun ? `<div class="card card-pad" style="border-color:var(--accent-line);background:linear-gradient(120deg,var(--accent-soft),transparent)">
        <b>${tr('خطوة أخيرة: اختار رابط مطعمك', 'One last step: pick your menu link')}</b>
        <p class="small muted" style="margin:6px 0 0">${tr('ده اللينك اللي هتبعته للعملاء وتحطه في كود الـQR. غيّره من «تخصيص الرابط» تحت لو مش عاجبك، وبعدها اطبع الأكواد.', 'This is the link you send customers and print in the QR code. Change it under "Customise link" below if you like, then print the codes.')}</p>
      </div>` : ''}
      <div class="grid g4${firstRun ? ' mt' : ''}">
        ${kpi(t('visits'), num(st.visits || 0), 'eye', tr('آخر ٣٠ يوم', 'Last 30 days'))}
        ${kpi(t('scans'), num(st.scans || 0), 'qr', tr('مسح من الترابيزات', 'From table QR codes'))}
        ${kpi(t('product_views'), num(st.product_views || 0), 'book', tr('فتح تفاصيل صنف', 'Dish details opened'))}
        ${kpi(t('visitors'), num(st.visitors || 0), 'users', tr('زائر مختلف', 'Unique visitors'))}
      </div>

      <div class="grid g2 mt">
        ${card(t('public_url'), `<div class="card-pad stack" style="gap:14px">
          <div class="spread">
            <span class="badge ${rest.is_active ? 'ok' : 'warn'} dot">${rest.is_active ? t('live_now') : t('paused')}</span>
            <span class="cell-sub">${t('publish_status')}</span>
          </div>
          <div class="pub-url" id="pubUrl">${esc(url)}</div>
          <div class="row wrap" style="gap:8px">
            <button class="btn sm" data-copy>${ic('copy')} ${t('copy_link')}</button>
            <button class="btn sm" data-share>${ic('share')} ${t('share_link')}</button>
            <a class="btn sm" href="${esc(url)}" target="_blank" rel="noopener">${ic('globe')} ${t('open_live')}</a>
            <button class="btn sm" data-preview>${ic('eye')} ${t('preview_menu')}</button>
          </div>
          <p class="cell-sub" style="margin:0">${t('permanent_note')}</p>
          <div class="spread" style="border-top:1px solid var(--line);padding-top:12px">
            <button class="btn sm ${rest.is_active ? '' : 'primary'}" data-toggle-status>${ic(rest.is_active ? 'pause' : 'check')} ${rest.is_active ? t('pause_publish') : t('resume_publish')}</button>
            <span class="cell-sub">${tr('آخر تحديث', 'Updated')} ${dt(rest.updated_at)} · ${tm(rest.updated_at)}</span>
          </div>
        </div>`)}

        ${card(t('qr_preview'), `<div class="card-pad row" style="gap:20px;align-items:flex-start;flex-wrap:wrap">
          <div class="qr-box" id="pubQr"></div>
          <div class="stack" style="gap:10px;flex:1;min-width:180px">
            <b class="small">${esc(pick(rest, 'name'))}</b>
            <span class="cell-sub">${tr('الكود بيفتح المنيو على الموبايل مباشرة، من غير تسجيل.', 'The code opens the menu on any phone, no signup.')}</span>
            <div class="row" style="gap:8px">
              <button class="btn sm" data-dl="png">${ic('download')} PNG</button>
              <button class="btn sm" data-dl="svg">${ic('download')} SVG</button>
            </div>
          </div>
        </div>`) }
      </div>

      <div class="grid g2 mt">
        ${card(t('customize_url'), `<div class="card-pad stack" style="gap:12px">
          <label class="cell-sub">${t('url_rules')}</label>
          <div class="row" style="gap:8px">
            <span class="badge mono tiny">${esc(L.publicSitePrefix())}</span>
            <input class="input grow" id="slugInput" value="${esc(rest.slug)}" maxlength="42" spellcheck="false" dir="ltr">
          </div>
          <div class="row" style="gap:8px">
            <button class="btn primary sm" data-save-slug>${ic('save')} ${t('save')}</button>
            <span class="cell-sub" id="slugMsg"></span>
          </div>
          <p class="cell-sub" style="margin:0">${t('slug_note')}</p>
        </div>`)}

        ${card(t('readiness'), `<div class="card-pad stack" style="gap:10px">
          <div class="spread"><span class="badge ${readyCount === checks.length ? 'ok' : 'warn'}">${readyCount}/${checks.length}</span>
            <span class="cell-sub">${t('readiness')}</span></div>
          ${checks.map(c => `<div class="spread small">
            <span class="badge ${c.ok ? 'ok' : ''} dot">${c.ok ? t('done') : t('missing')}</span>
            <span>${esc(c.label)}</span></div>`).join('')}
        </div>`)}
      </div>

      <div class="grid g2 mt">
        ${card(t('popular'), `<div class="t-wrap"><table><thead><tr><th>${t('dish')}</th><th>${t('product_views')}</th><th></th></tr></thead>
          <tbody>${(st.top_products || []).map(p => `<tr><td class="cell-main">${esc(pick(p, 'name'))}</td>
            <td class="num">${num(p.views)}</td><td class="cell-sub">${money(p.price, rest.currency)}</td></tr>`).join('')
            || `<tr><td colspan="3">${emptyBox(tr('لسه مفيش مشاهدات', 'No views yet'))}</td></tr>`}</tbody></table></div>`)}
        ${card(t('table_scans'), `<div class="t-wrap"><table><thead><tr><th>${t('table')}</th><th>${t('scans')}</th></tr></thead>
          <tbody>${(st.top_tables || []).map(x => `<tr><td class="cell-main">${esc(x.label || '—')}</td><td class="num">${num(x.scans)}</td></tr>`).join('')
            || `<tr><td colspan="2">${emptyBox(tr('لسه مفيش مسح', 'No scans yet'))}</td></tr>`}</tbody></table></div>`)}
      </div>

      ${card(t('table_qr'), `<div class="card-pad grid" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:18px">
        ${tables.map(tb => `<div class="stack" style="gap:8px;align-items:center" data-tb="${esc(tb.qr_token)}">
          <div class="qr-box" data-tq="${esc(tb.qr_token)}"></div>
          <b class="small">${esc(tb.label)}</b>
          <div class="row" style="gap:6px">
            <button class="btn sm tiny" data-tdl="png" data-token="${esc(tb.qr_token)}">PNG</button>
            <button class="btn sm tiny" data-tdl="svg" data-token="${esc(tb.qr_token)}">SVG</button>
          </div></div>`).join('') || emptyBox(t('table_qr'), tr('ضيف ترابيزات الأول', 'Add tables first'))}</div>`)}

      ${card(t('menu_preview'), `<div class="preview-shell">
        <div class="preview-bar"><span class="dotrow"><i></i><i></i><i></i></span>
          <code class="mono tiny grow truncate">${esc(url)}</code>
          <a class="btn sm tiny" href="${esc(url)}" target="_blank" rel="noopener">${ic('globe')} ${t('open_live')}</a></div>
        <iframe id="pubFrame" src="${esc(url)}" title="menu preview" loading="lazy"></iframe>
      </div>`) }
    `;

    L.makeQR(host.querySelector('#pubQr'), url, 190);
    if (firstRun) {
      const si = host.querySelector('#slugInput');
      if (si) setTimeout(() => { si.scrollIntoView({ block: 'center', behavior: 'smooth' }); si.focus(); si.select(); }, 400);
    }
    host.querySelectorAll('[data-tq]').forEach(node => L.makeQR(node, `${url}?t=${node.dataset.tq}`, 120));

    const dl = (name, href) => { const a = document.createElement('a'); a.href = href; a.download = name; document.body.appendChild(a); a.click(); a.remove(); };
    const qrCanvas = () => host.querySelector('#pubQr canvas');
    host.querySelectorAll('[data-dl]').forEach(b => b.onclick = () => {
      const kind = b.dataset.dl;
      if (kind === 'png') {
        const cv = qrCanvas();
        if (cv) dl(`${rest.slug}-menu-qr.png`, cv.toDataURL('image/png'));
      } else dl(`${rest.slug}-menu-qr.svg`, 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(L.qrSVG(url, 512)));
    });
    host.querySelectorAll('[data-tdl]').forEach(b => b.onclick = () => {
      const tk = b.dataset.token, turl = `${url}?t=${tk}`;
      const label = (tables.find(x => x.qr_token === tk) || {}).label || 'table';
      if (b.dataset.tdl === 'png') {
        const cv = host.querySelector(`[data-tb="${tk}"] canvas`);
        if (cv) dl(`${rest.slug}-${label}-qr.png`, cv.toDataURL('image/png'));
      } else dl(`${rest.slug}-${label}-qr.svg`, 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(L.qrSVG(turl, 512)));
    });

    host.querySelector('[data-copy]').onclick = async () => {
      const ok = await L.copyText(url);
      if (!ok) L.selectText(host.querySelector('#pubUrl'));
    };
    host.querySelector('[data-share]').onclick = async () => {
      const data = { title: pick(rest, 'name') || 'Menu', text: tr('منيو ', 'Menu: ') + (pick(rest, 'name') || ''), url };
      if (navigator.share) { try { await navigator.share(data); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
      const ok = await L.copyText(url);
      if (!ok) L.selectText(host.querySelector('#pubUrl'));
    };
    host.querySelector('[data-preview]').onclick = () => host.querySelector('#pubFrame').scrollIntoView({ behavior: 'smooth', block: 'center' });
    host.querySelector('[data-toggle-status]').onclick = async () => {
      const r = await L.api.rpc('set_publish_status', { p_restaurant: rid(), p_active: !rest.is_active });
      if (r.ok && r.body && r.body.ok) { L.toast(t('saved')); window.dispatchEvent(new HashChangeEvent('hashchange')); }
      else L.toast(t('error'));
    };
    host.querySelector('[data-save-slug]').onclick = async () => {
      const val = host.querySelector('#slugInput').value.trim().toLowerCase();
      const msg = host.querySelector('#slugMsg');
      const r = await L.api.rpc('set_slug', { p_restaurant: rid(), p_slug: val });
      const b = (r.ok && r.body) || {};
      if (b.ok) {
        L.toast(t('url_saved'));
        setTimeout(() => window.dispatchEvent(new HashChangeEvent('hashchange')), 500);
      } else {
        const map = { taken: 'url_taken', bad_format: 'url_bad', reserved: 'url_reserved', forbidden: 'error' };
        msg.innerHTML = `<span class="badge bad">${t(map[b.error] || 'error')}</span>`;
      }
    };
  }

  return {
    loyalty: { group: 'grow', render: loyalty },
    customers: { group: 'grow', render: customers },
    analytics: { group: 'grow', render: analyticsView },
    offers: { group: 'manage', render: offers },
    reviews: { group: 'grow', render: reviews },
    qrcodes: { group: 'manage', render: qrcodes },
    publishing: { group: 'manage', render: publishing },
    notifications: { group: 'account', render: notifications },
    team: { group: 'account', render: team },
    settings: { group: 'account', render: settings },
    kitchen: { group: 'manage', render: kitchen },
    audit: { group: 'account', render: audit }
  };
}
