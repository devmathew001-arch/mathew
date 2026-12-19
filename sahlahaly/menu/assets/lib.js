/* =========================================================================
   Sahlahaly Menu — shared runtime
   Auth + PostgREST client (schema: menu), i18n, UI kit, charts, QR
   ========================================================================= */

export const CFG = {
  url: 'https://jnyyjbezwmmliosktxsa.supabase.co',
  key: 'sb_publishable_CmWy0qDoU250H_OjFwJJjw_uMQDqF6J',
  schema: 'menu',
  storage: 'menu-media'
};

/* ------------------------------------------------------------------ store */
const LS = {
  get(k, d) { try { const v = localStorage.getItem('shm:' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('shm:' + k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem('shm:' + k); } catch {} }
};
export const store = LS;

/* ------------------------------------------------------------------- auth */
let session = LS.get('session', null);
let refreshTimer = null;

export function getSession() { return session; }
export function getUser() { return session?.user || null; }

function persist(s) {
  session = s;
  if (s) LS.set('session', s); else LS.del('session');
  scheduleRefresh();
}
function scheduleRefresh() {
  clearTimeout(refreshTimer);
  if (!session?.expires_at) return;
  const ms = session.expires_at * 1000 - Date.now() - 60000;
  if (ms > 0) refreshTimer = setTimeout(() => refresh().catch(() => {}), Math.min(ms, 3600000));
}

async function raw(path, opts = {}) {
  const headers = { apikey: CFG.key, 'Content-Type': 'application/json', ...(opts.headers || {}) };
  const res = await fetch(CFG.url + path, { ...opts, headers });
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  return { ok: res.ok, status: res.status, body };
}

export async function signIn(email, password) {
  const r = await raw('/auth/v1/token?grant_type=password', {
    method: 'POST', body: JSON.stringify({ email: email.trim(), password })
  });
  if (!r.ok) throw new Error(authError(r));
  persist(normalize(r.body));
  return session;
}

export async function signUp(payload) {
  const r = await api.rpc('signup', {
    p_email: payload.email.trim(), p_password: payload.password,
    p_name: payload.name, p_restaurant_name: payload.restaurant, p_slug: payload.slug || null
  });
  if (!r.ok) throw new Error(r.body?.error || 'signup_failed');
  await signIn(payload.email, payload.password);
  return r.body;
}

export async function refresh() {
  if (!session?.refresh_token) return null;
  const r = await raw('/auth/v1/token?grant_type=refresh_token', {
    method: 'POST', body: JSON.stringify({ refresh_token: session.refresh_token })
  });
  if (!r.ok) { persist(null); return null; }
  persist(normalize(r.body));
  return session;
}

function normalize(b) {
  return {
    access_token: b.access_token, refresh_token: b.refresh_token,
    expires_at: b.expires_in ? Math.floor(Date.now() / 1000) + b.expires_in : b.expires_at,
    user: b.user
  };
}

function authError(r) {
  const m = (r.body?.error_description || r.body?.msg || r.body?.message || '').toLowerCase();
  if (m.includes('invalid login') || m.includes('invalid_grant')) return 'wrong_credentials';
  if (m.includes('email not confirmed')) return 'email_unconfirmed';
  return r.body?.error_description || r.body?.msg || 'auth_failed';
}

export function signOut() {
  const t = session?.access_token;
  if (t) raw('/auth/v1/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + t } }).catch(() => {});
  persist(null);
  location.href = './index.html';
}

/* ---------------------------------------------------------------- rest api */
function qs(params) {
  if (!params) return '';
  const parts = [];
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(v));
  }
  return parts.length ? '?' + parts.join('&') : '';
}

async function call(path, { method = 'GET', body, prefer, retry = true, auth = true } = {}) {
  const headers = {
    apikey: CFG.key,
    'Accept-Profile': CFG.schema,
    'Content-Profile': CFG.schema
  };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (prefer) headers.Prefer = prefer;
  if (auth && session?.access_token) headers.Authorization = 'Bearer ' + session.access_token;
  let res = await fetch(CFG.url + path, {
    method, headers, body: body !== undefined ? JSON.stringify(body) : undefined
  });
  if (res.status === 401 && retry && session?.refresh_token) {
    const s = await refresh();
    if (s) return call(path, { method, body, prefer, retry: false, auth });
  }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const err = new Error((data && (data.message || data.error_description || data.error)) || 'request_failed');
    err.status = res.status; err.body = data;
    throw err;
  }
  return data;
}

/* phone photos arrive at 3-5 MB; shrink before upload so the menu stays fast */
async function shrinkImage(file, maxSide = 1400, quality = 0.82) {
  if (!file || !file.type || !file.type.startsWith('image/') || file.type === 'image/gif') return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 250 * 1024) return file;
    const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    cv.getContext('2d').drawImage(bmp, 0, 0, w, h);
    const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', quality));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch { return file; }
}

export const api = {
  sel(table, params) { return call(`/rest/v1/${table}${qs(params)}`); },
  one(table, params) { return call(`/rest/v1/${table}${qs({ ...params, limit: 1 })}`).then(r => (r && r[0]) || null); },
  ins(table, rows) { return call(`/rest/v1/${table}`, { method: 'POST', body: rows, prefer: 'return=representation' }); },
  upd(table, params, patch) { return call(`/rest/v1/${table}${qs(params)}`, { method: 'PATCH', body: patch, prefer: 'return=representation' }); },
  del(table, params) { return call(`/rest/v1/${table}${qs(params)}`, { method: 'DELETE', prefer: 'return=representation' }); },
  upsert(table, rows, onConflict) {
    return call(`/rest/v1/${table}${qs(onConflict ? { on_conflict: onConflict } : null)}`,
      { method: 'POST', body: rows, prefer: 'resolution=merge-duplicates,return=representation' });
  },
  async rpc(fn, args = {}) {
    try { return { ok: true, body: await call(`/rest/v1/rpc/${fn}`, { method: 'POST', body: args }) }; }
    catch (e) { return { ok: false, body: e.body || { error: e.message }, status: e.status }; }
  },
  async upload(file, folder = 'menu') {
    file = await shrinkImage(file);
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace('jpeg', 'jpg');
    /* first path segment is the venue id: the storage policy counts photos per venue */
    const venue = store.get('rid', null);
    const path = `${venue || 'menu'}/${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const res = await fetch(`${CFG.url}/storage/v1/object/${CFG.storage}/${path}`, {
      method: 'POST',
      headers: { apikey: CFG.key, Authorization: 'Bearer ' + session.access_token, 'Content-Type': file.type || 'image/jpeg' },
      body: file
    });
    if (!res.ok) throw new Error('upload_failed');
    return `${CFG.url}/storage/v1/object/public/${CFG.storage}/${path}`;
  }
};

/* ------------------------------------------------------------------- files */
export function downloadCSV(filename, rows) {
  const cell = v => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  /* BOM so Excel opens Arabic in the right encoding */
  const csv = '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ------------------------------------------------------------------- i18n */
const DICT = {
  ar: {
    app: 'سهلهالي', menu_saas: 'منيو المطاعم',
    overview: 'نظرة عامة', orders: 'الأوردرات', kitchen: 'المطبخ', tables: 'الترابيزات', menu: 'المنيو',
    loyalty: 'الكروت والولاء', customers: 'العملاء', analytics: 'التحليلات', offers: 'العروض',
    reviews: 'التقييمات', qrcodes: 'أكواد QR', notifications: 'الإشعارات', team: 'الفريق',
    settings: 'الإعدادات', audit: 'سجل النشاط', super: 'لوحة المنصة',
    manage: 'إدارة', grow: 'نمو', account: 'الحساب',
    save: 'حفظ', upload: 'رفع صورة', image: 'الصورة', download: 'تحميل', cancel: 'إلغاء', delete: 'حذف', edit: 'تعديل', add: 'إضافة', close: 'إغلاق',
    search: 'بحث', filter: 'فلتر', all: 'الكل', none: 'لا شيء', loading: 'جاري التحميل…',
    saved: 'تم الحفظ', deleted: 'تم الحذف', error: 'حصل خطأ', retry: 'حاول تاني',
    empty_title: 'مفيش حاجة هنا لسه', empty_body: 'ابدأ بإضافة أول عنصر.',
    today: 'النهاردة', week: 'الأسبوع', month: 'الشهر', revenue: 'الإيراد', order_count: 'عدد الأوردرات',
    aov: 'متوسط الطلب', customers_total: 'العملاء', menu_views: 'مشاهدات المنيو', qr_scans: 'مسح QR',
    top_products: 'الأكثر مبيعاً', top_categories: 'أفضل الأقسام', recent_orders: 'أحدث الأوردرات',
    daily_revenue: 'الإيراد اليومي', by_type: 'توزيع أنواع الأوردرات', loyalty_stats: 'إحصائيات الولاء',
    points_issued: 'نقاط ممنوحة', points_redeemed: 'نقاط مستخدمة', rewards_redeemed: 'مكافآت مستخدمة',
    members: 'أعضاء', active_members: 'أعضاء نشطين', level_dist: 'توزيع المستويات',
    name_ar: 'الاسم بالعربي', name_en: 'الاسم بالإنجليزي', description: 'الوصف', price: 'السعر',
    category: 'القسم', image: 'الصورة', available: 'متاح', reserved: 'محجوز', reserve: 'احجز', clear_reservation: 'إلغاء الحجز', reserved_for: 'باسم', party: 'عدد الأفراد', when: 'الوقت', export_excel: 'تصدير Excel', segment: 'الشريحة', seg_all: 'الكل', seg_ordered: 'طلبوا قبل كده', seg_never: 'مجابوش أوردر', seg_booked: 'حجزوا ترابيزة', send_sms: 'ابعت رسالة', sms_title: 'رسالة SMS للعملاء', sms_no_gateway: 'مفيش بوابة SMS متوصلة. الأرقام جاهزة للتصدير، وأول ما توصّل بوابة تتبعت الرسائل من هنا.', customers_in_segment: 'عميل في الشريحة دي', fill_all: 'اكمل البيانات المطلوبة', featured: 'مميز', labels: 'التاجات',
    calories: 'سعرات', prep: 'وقت التحضير', allergens: 'مسببات الحساسية', sort: 'الترتيب',
    new_order: 'أوردر جديد', status: 'الحالة', total: 'الإجمالي', type: 'النوع', table: 'الترابيزة',
    customer: 'العميل', phone: 'الموبايل', time: 'الوقت', actions: 'إجراءات',
    dine_in: 'صالة', takeaway: 'تيك أواي', delivery: 'دليفري',
    st_new: 'جديد', st_preparing: 'بيتحضر', st_ready: 'جاهز', st_completed: 'مكتمل', st_cancelled: 'ملغي',
    seats: 'كرسي', points: 'نقاط', stamps: 'أختام', level: 'المستوى', visits: 'زيارات', spent: 'إجمالي الشراء',
    last_visit: 'آخر زيارة', joined: 'تاريخ الانضمام', adjust: 'تعديل النقاط', history: 'السجل',
    logout: 'تسجيل خروج', theme: 'الوضع', language: 'اللغة', public_site: 'الموقع العام',
    view_site: 'شوف الموقع', copy_link: 'نسخ الرابط', copied: 'تم النسخ',
    dish: 'الصنف', table: 'ترابيزة', error: 'حصل خطأ',
    publishing: 'نشر المنيو', public_url: 'رابط المنيو العام', qr_preview: 'كود المنيو', share_link: 'مشاركة',
    customize_url: 'تخصيص الرابط', publish_status: 'حالة النشر', live_now: 'منشور', paused: 'موقوف',
    pause_publish: 'إيقاف النشر', resume_publish: 'تشغيل النشر', visits: 'زيارات', scans: 'مسحات QR',
    product_views: 'مشاهدات الأصناف', visitors: 'زوار', popular: 'الأصناف الأكثر مشاهدة', table_scans: 'أكثر ترابيزات بتتمسح',
    table_qr: 'أكواد الترابيزات', menu_preview: 'معاينة حية للمنيو', preview_menu: 'معاينة المنيو',
    open_live: 'افتح المنيو', url_rules: 'الرابط: حروف إنجليزي صغيرة وأرقام وشُرَط، من ٣ لـ ٤٢ حرف.',
    url_taken: 'الرابط ده محجوز لمطعم تاني', url_bad: 'صيغة الرابط غير مسموحة', url_reserved: 'الرابط ده محجوز للنظام',
    url_saved: 'تم تحديث الرابط', copy_failed: 'مقدرتش أنسخ تلقائيًا، حدد الرابط وانسخه بإيدك', readiness: 'جاهزية المنيو', done: 'تم', missing: 'ناقص',
    permanent_note: 'الرابط ثابت. تغيير الأسعار أو الصور أو الأصناف مابيغيّرش الرابط ولا الكود.',
    slug_note: 'لو غيّرت الرابط، الكود القديم المطبوع بيوقف. اطبع الأكواد الجديدة بعد التغيير.',
    share_failed: 'المشاركة مش متاحة هنا',

    publish: 'نشر', active: 'مفعّل', inactive: 'موقوف', pending: 'بانتظار المراجعة',
    approve: 'قبول', reject: 'رفض', rating: 'التقييم', comment: 'التعليق',
    st_approved: 'معتمد', st_rejected: 'مرفوض',
    k_free_item: 'صنف مجاني', k_percent: 'نسبة خصم', k_fixed: 'خصم ثابت', k_free_product: 'منتج مجاني', k_bogo: 'اشترِ وخذ',
    mode_points: 'نقاط', mode_stamps: 'أختام', mode_both: 'نقاط وأختام',
    all_rights: 'كل الحقوق محفوظة',
    staff: 'موظف', owner: 'مالك', manager: 'مدير', cashier: 'كاشير', viewer: 'مشاهدة',
    role: 'الدور', email: 'الإيميل', password: 'الباسورد', add_staff: 'إضافة موظف',
    restaurant_name: 'اسم المطعم', tagline: 'الجملة التعريفية', about: 'نبذة', logo: 'اللوجو',
    cover: 'صورة الغلاف', phone2: 'التليفون', address: 'العنوان', maps: 'لينك الخريطة',
    socials: 'السوشيال', colors: 'الألوان', hours: 'مواعيد العمل', tax: 'الضريبة %',
    delivery_fee: 'رسوم التوصيل', min_order: 'أقل قيمة أوردر', mode: 'نظام الولاء',
    points_per: 'نقطة لكل ١٠ جنيه', welcome: 'نقاط ترحيبية', birthday: 'نقاط عيد الميلاد',
    min_redeem: 'أقل نقاط للاستبدال', stamp_goal: 'عدد الأختام', reward: 'المكافأة',
    cost_points: 'تكلفة بالنقاط', stock: 'المخزون', per_customer: 'حد لكل عميل',
    code: 'الكود', discount: 'الخصم', starts: 'يبدأ', ends: 'ينتهي',
    loyalty_join: 'انضم لكارت الولاء', loyalty_cta: 'اجمع نقاط مع كل أوردر واستبدلها بمكافآت',
    add_to_cart: 'أضف للطلب', cart: 'طلبك', checkout: 'تأكيد الطلب', order_placed: 'تم استلام طلبك',
    order_no: 'رقم الطلب', scan_title: 'سكانر الولاء', scan_hint: 'امسح كارت العميل أو اكتب رقمه',
    record_purchase: 'تسجيل شراء', amount: 'المبلغ', redeem: 'استبدال', verify_code: 'تأكيد كود',
    ok: 'تمام', yes: 'أيوه', no: 'لأ', confirm_delete: 'متأكد إنك عايز تحذف؟',
    demo_tenant: 'نسخة تجريبية', welcome_back: 'أهلاً بيك', signin: 'تسجيل الدخول',
    signup: 'ابدأ مجاناً', create_account: 'أنشئ حساب', full_name: 'الاسم',
    dont_have: 'معندكش حساب؟', have: 'عندك حساب؟', forgot: 'نسيت الباسورد؟',
    hero_kicker: 'منيو رقمي + ولاء + أوردرات',
    hero_title: 'منيو مطعمك يبقى تجربة، مش صورة PDF',
    hero_sub: 'منيو رقمي بصور، طلب أونلاين بكود QR على الترابيزة، كارت ولاء بالنقاط والأختام، وتحليلات من داتا حقيقية — كل ده من لوحة واحدة.',
    f_menu: 'منيو يتبني في دقايق', f_menu_d: 'أقسام وأطباق وأحجام وإضافات، صور متعددة، عربي وإنجليزي، وتوفر بمواعيد.',
    f_qr: 'QR لكل ترابيزة', f_qr_d: 'كود لكل ترابيزة يفتح المنيو ويربط الطلب بالترابيزة، وتقدر تطبعه أو تحطه على الستاند.',
    f_loyalty: 'كارت ولاء رقمي', f_loyalty_d: 'نقاط أو أختام أو الاتنين. العميل يشوف كرته من موبايله، والموظف يسكانه ويحسب النقاط.',
    f_orders: 'أوردرات لحظية', f_orders_d: 'صالة وتيك أواي ودليفري، بتوصل للوحة أول ما تتحط، وبتتحدث حالتها بضغطة.',
    f_analytics: 'تحليلات حقيقية', f_analytics_d: 'إيراد وأوردرات وأفضل الأطباق ومصادر الزيارات، كلها من قاعدة البيانات مش أرقام مزوقة.',
    f_site: 'موقع لكل مطعم', f_site_d: 'لينك خاص لمطعمك بغلاف ولوجو ومواعيد وخريطة ومنيو وتقييمات وبرنامج ولاء.',
    see_pricing: 'شوف الباقات', get_started: 'ابدأ دلوقتي',
    why: 'ليه سهلهالي منيو', pricing: 'الباقات', per_month: '/شهر',
    start_now: 'اشترك دلوقتي', most_popular: 'الأكثر اختياراً'
  },
  en: {
    app: 'Sahlahaly', menu_saas: 'Restaurant Menu',
    overview: 'Overview', orders: 'Orders', kitchen: 'Kitchen', tables: 'Tables', menu: 'Menu',
    loyalty: 'Loyalty', customers: 'Customers', analytics: 'Analytics', offers: 'Offers',
    reviews: 'Reviews', qrcodes: 'QR codes', notifications: 'Notifications', team: 'Team',
    settings: 'Settings', audit: 'Activity log', super: 'Platform',
    manage: 'Manage', grow: 'Grow', account: 'Account',
    save: 'Save', upload: 'Upload image', image: 'Image', download: 'Download', cancel: 'Cancel', delete: 'Delete', edit: 'Edit', add: 'Add', close: 'Close',
    search: 'Search', filter: 'Filter', all: 'All', none: 'None', loading: 'Loading…',
    saved: 'Saved', deleted: 'Deleted', error: 'Something went wrong', retry: 'Retry',
    empty_title: 'Nothing here yet', empty_body: 'Add your first item to get going.',
    today: 'Today', week: 'This week', month: 'This month', revenue: 'Revenue', order_count: 'Orders',
    aov: 'Avg. order', customers_total: 'Customers', menu_views: 'Menu views', qr_scans: 'QR scans',
    top_products: 'Top products', top_categories: 'Top categories', recent_orders: 'Recent orders',
    daily_revenue: 'Daily revenue', by_type: 'Order types', loyalty_stats: 'Loyalty',
    points_issued: 'Points issued', points_redeemed: 'Points redeemed', rewards_redeemed: 'Rewards redeemed',
    members: 'Members', active_members: 'Active members', level_dist: 'Levels',
    name_ar: 'Name (Arabic)', name_en: 'Name (English)', description: 'Description', price: 'Price',
    category: 'Category', image: 'Image', available: 'Available', reserved: 'Reserved', reserve: 'Reserve', clear_reservation: 'Clear reservation', reserved_for: 'Reserved for', party: 'Party size', when: 'Time', export_excel: 'Export to Excel', segment: 'Segment', seg_all: 'All', seg_ordered: 'Ordered before', seg_never: 'Never ordered', seg_booked: 'Booked a table', send_sms: 'Send SMS', sms_title: 'SMS to customers', sms_no_gateway: 'No SMS gateway is connected. The numbers are ready to export, and once a gateway is connected messages send from here.', customers_in_segment: 'customers in this segment', fill_all: 'Fill the required fields', featured: 'Featured', labels: 'Labels',
    calories: 'Calories', prep: 'Prep time', allergens: 'Allergens', sort: 'Order',
    new_order: 'New order', status: 'Status', total: 'Total', type: 'Type', table: 'Table',
    customer: 'Customer', phone: 'Phone', time: 'Time', actions: 'Actions',
    dine_in: 'Dine-in', takeaway: 'Takeaway', delivery: 'Delivery',
    st_new: 'New', st_preparing: 'Preparing', st_ready: 'Ready', st_completed: 'Completed', st_cancelled: 'Cancelled',
    seats: 'Seats', points: 'Points', stamps: 'Stamps', level: 'Level', visits: 'Visits', spent: 'Spent',
    last_visit: 'Last visit', joined: 'Joined', adjust: 'Adjust points', history: 'History',
    logout: 'Sign out', theme: 'Theme', language: 'Language', public_site: 'Public site',
    view_site: 'View site', copy_link: 'Copy link', copied: 'Copied',
    dish: 'Dish', table: 'Table', error: 'Something went wrong',
    publishing: 'Menu publishing', public_url: 'Public menu URL', qr_preview: 'Menu QR', share_link: 'Share',
    customize_url: 'Customize URL', publish_status: 'Publishing status', live_now: 'Live', paused: 'Paused',
    pause_publish: 'Pause publishing', resume_publish: 'Publish again', visits: 'Visits', scans: 'QR scans',
    product_views: 'Dish views', visitors: 'Visitors', popular: 'Most viewed dishes', table_scans: 'Most scanned tables',
    table_qr: 'Table QR codes', menu_preview: 'Live menu preview', preview_menu: 'Preview menu',
    open_live: 'Open menu', url_rules: 'URL: lowercase letters, numbers and dashes, 3 to 42 characters.',
    url_taken: 'That URL belongs to another restaurant', url_bad: 'That URL format is not allowed', url_reserved: 'That URL is reserved',
    url_saved: 'URL updated', copy_failed: 'Could not copy automatically, select the link and copy it', readiness: 'Menu readiness', done: 'Done', missing: 'Missing',
    permanent_note: 'The link is permanent. Changing prices, photos or dishes never changes the link or the code.',
    slug_note: 'If you change the link, printed codes stop working. Reprint them after the change.',
    share_failed: 'Sharing is not available here',

    publish: 'Publish', active: 'Active', inactive: 'Inactive', pending: 'Pending',
    approve: 'Approve', reject: 'Reject', rating: 'Rating', comment: 'Comment',
    st_approved: 'Approved', st_rejected: 'Rejected',
    k_free_item: 'Free item', k_percent: 'Percent', k_fixed: 'Fixed', k_free_product: 'Free product', k_bogo: 'Buy one get one',
    mode_points: 'Points', mode_stamps: 'Stamps', mode_both: 'Points and stamps',
    all_rights: 'All rights reserved',
    staff: 'Staff', owner: 'Owner', manager: 'Manager', cashier: 'Cashier', viewer: 'Viewer',
    role: 'Role', email: 'Email', password: 'Password', add_staff: 'Add staff',
    restaurant_name: 'Restaurant name', tagline: 'Tagline', about: 'About', logo: 'Logo',
    cover: 'Cover image', phone2: 'Phone', address: 'Address', maps: 'Map link',
    socials: 'Social', colors: 'Colors', hours: 'Opening hours', tax: 'Tax %',
    delivery_fee: 'Delivery fee', min_order: 'Min order', mode: 'Loyalty mode',
    points_per: 'Points per unit', welcome: 'Welcome points', birthday: 'Birthday points',
    min_redeem: 'Min redeem points', stamp_goal: 'Stamps per card', reward: 'Reward',
    cost_points: 'Points cost', stock: 'Stock', per_customer: 'Per customer',
    code: 'Code', discount: 'Discount', starts: 'Starts', ends: 'Ends',
    loyalty_join: 'Join the loyalty card', loyalty_cta: 'Earn points on every order and redeem rewards',
    add_to_cart: 'Add to order', cart: 'Your order', checkout: 'Place order', order_placed: 'Order received',
    order_no: 'Order no.', scan_title: 'Loyalty scanner', scan_hint: 'Scan the card or type the phone',
    record_purchase: 'Record purchase', amount: 'Amount', redeem: 'Redeem', verify_code: 'Verify code',
    ok: 'OK', yes: 'Yes', no: 'No', confirm_delete: 'Delete this for good?',
    demo_tenant: 'Demo data', welcome_back: 'Welcome back', signin: 'Sign in',
    signup: 'Start free', create_account: 'Create account', full_name: 'Your name',
    dont_have: "Don't have an account?", have: 'Already have one?', forgot: 'Forgot password?',
    hero_kicker: 'Digital menu + loyalty + orders',
    hero_title: 'Your menu should feel like an experience',
    hero_sub: 'A photo-led digital menu, table QR ordering, a points and stamps loyalty card, and analytics from real records — all from one dashboard.',
    f_menu: 'Menu in minutes', f_menu_d: 'Categories, dishes, sizes and extras, multiple photos, Arabic and English, scheduled availability.',
    f_qr: 'QR per table', f_qr_d: 'Every table gets a code that opens the menu and ties the order to that table. Print it or put it on a stand.',
    f_loyalty: 'Digital loyalty card', f_loyalty_d: 'Points, stamps or both. Customers see their card on their phone, staff scan it and the points land instantly.',
    f_orders: 'Live orders', f_orders_d: 'Dine-in, takeaway and delivery land on the dashboard the moment they are placed.',
    f_analytics: 'Real analytics', f_analytics_d: 'Revenue, orders, best sellers and traffic sources, straight from the database.',
    f_site: 'A site per restaurant', f_site_d: 'Your own link with cover, logo, hours, map, menu, reviews and the loyalty programme.',
    see_pricing: 'See pricing', get_started: 'Get started',
    why: 'Why Sahlahaly Menu', pricing: 'Pricing', per_month: '/mo',
    start_now: 'Start now', most_popular: 'Most popular'
  }
};

let lang = LS.get('lang', 'ar');
export function getLang() { return lang; }
export function setLang(l) { lang = l; LS.set('lang', l); document.documentElement.lang = l; document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr'; }
export function t(key) { return (DICT[lang] && DICT[lang][key]) || (DICT.ar[key]) || key; }
export function tr(ar, en) { return lang === 'en' ? en : ar; }
export function L(obj, base) {
  if (!obj) return '';
  const v = lang === 'ar' ? obj[base + '_ar'] : obj[base + '_en'];
  return v || obj[base + '_ar'] || obj[base + '_en'] || '';
}
export function applyLang() { setLang(lang); }

/* ------------------------------------------------------------------ theme */
export function getTheme() { return LS.get('theme', 'dark'); }
export function setTheme(v) {
  LS.set('theme', v);
  document.documentElement.dataset.theme = v;
}
export function initChrome() {
  setTheme(getTheme());
  setLang(lang);
  document.documentElement.classList.add('ready');
}

/* ------------------------------------------------------------------- fmt */
export const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
export const nf2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
export function money(v, cur = 'EGP') {
  const n = Number(v || 0);
  const s = nf2.format(n);
  return lang === 'ar' ? `${s} ${cur === 'EGP' ? 'ج.م' : cur}` : `${s} ${cur}`;
}
export function num(v) { return nf.format(Number(v || 0)); }
export function pct(v) { return `${Math.round(Number(v || 0))}%`; }
export function dt(v, opts = {}) {
  if (!v) return '—';
  const d = new Date(v);
  return d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { day: '2-digit', month: 'short', ...opts });
}
export function tm(v) {
  if (!v) return '—';
  return new Date(v).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
}
export function ago(v) {
  if (!v) return '—';
  const s = (Date.now() - new Date(v).getTime()) / 1000;
  if (s < 60) return lang === 'ar' ? 'الآن' : 'now';
  if (s < 3600) return lang === 'ar' ? `${Math.floor(s / 60)} د` : `${Math.floor(s / 60)}m`;
  if (s < 86400) return lang === 'ar' ? `${Math.floor(s / 3600)} س` : `${Math.floor(s / 3600)}h`;
  return lang === 'ar' ? `${Math.floor(s / 86400)} ي` : `${Math.floor(s / 86400)}d`;
}
export function selectText(node) {
  if (!node) return;
  try {
    const r = document.createRange(); r.selectNodeContents(node);
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
  } catch (e) { /* ignore */ }
}

export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function slugify(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]+/g, '-').replace(/^-+|-+$/g, '') || 'restaurant';
}
export function debounce(fn, ms = 280) { let h; return (...a) => { clearTimeout(h); h = setTimeout(() => fn(...a), ms); }; }

/* ----------------------------------------------------------------- icons */
const P = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  bag: '<path d="M6 2 4 6v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6l-2-4z"/><path d="M4 6h16"/><path d="M16 10a4 4 0 0 1-8 0"/>',
  table: '<path d="M3 10h18"/><path d="M5 10V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v4"/><path d="M6 10v10"/><path d="M18 10v10"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 15l3-4 3 3 5-7"/>',
  tag: '<path d="M20.6 13.4 12 22l-9-9V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3z"/><path d="M21 14v3"/><path d="M14 21h3"/>',
  bell: '<path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
  team: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  cog: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>',
  history: '<path d="M3 3v5h5"/><path d="M3.05 13A9 9 0 1 0 6 5.3L3 8"/><path d="M12 7v5l4 2"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
  edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2 4.2 2 2 0 0 1 4 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.1a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
  flame: '<path d="M12 22a7 7 0 0 0 7-7c0-5-4-6-4-11-3 2-4 4-4 6-1-1-2-2-2-4-2 2-4 5-4 9a7 7 0 0 0 7 7z"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M5 12v9h14v-9"/><path d="M12 8S9 8 7.5 6.5A2.1 2.1 0 0 1 10.5 3.5C12 5 12 8 12 8z"/><path d="M12 8s3 0 4.5-1.5a2.1 2.1 0 0 0-3-3C12 5 12 8 12 8z"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5 15.4 17.5"/><path d="M15.4 6.5 8.6 10.5"/>',
  pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/>',
  bike: '<circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><path d="M15 17.5 12 9H8"/><path d="M12 9h4l3 8"/>',
  bag2: '<path d="M6 7h12l1 13H5z"/><path d="M9 7V5a3 3 0 0 1 6 0v2"/>',
  percent: '<path d="M19 5 5 19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
  trend: '<path d="m3 17 6-6 4 4 8-8"/><path d="M21 7h-6"/><path d="M21 7v6"/>',
  scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M3 12h18"/>',
  alert: '<path d="M12 9v4"/><path d="M12 17h.01"/><circle cx="12" cy="12" r="9"/>',
  sparkle: '<path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/>',
  layers: '<path d="m12 2 9 5-9 5-9-5z"/><path d="m3 12 9 5 9-5"/><path d="m3 17 9 5 9-5"/>'
};
export function ic(name, cls = '') {
  const d = P[name] || P.grid;
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
}

/* -------------------------------------------------------------------- ui */
export function toast(msg, kind = 'ok') {
  let host = document.querySelector('.toasts');
  if (!host) { host = document.createElement('div'); host.className = 'toasts'; document.body.appendChild(host); }
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.innerHTML = ic(kind === 'bad' ? 'alert' : kind === 'info' ? 'bell' : 'check') + `<span>${esc(msg)}</span>`;
  host.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transform = 'translateY(6px)'; el.style.transition = 'all .3s'; setTimeout(() => el.remove(), 320); }, 3200);
}

export function modal({ title, body, footer, wide = false, sheet = false, onClose }) {
  const scrim = document.createElement('div');
  scrim.className = 'scrim';
  scrim.innerHTML = `<div class="modal ${wide ? 'wide' : ''}${sheet ? ' sheet' : ''}" role="dialog" aria-modal="true">
    <div class="modal-head"><h3>${esc(title || '')}</h3>
      <button class="btn ghost icon" data-x>${ic('x')}</button></div>
    <div class="modal-body">${body || ''}</div>
    ${footer ? `<div class="modal-foot">${footer}</div>` : ''}
  </div>`;
  document.body.appendChild(scrim);
  const close = () => { scrim.remove(); onClose && onClose(); };
  scrim.addEventListener('click', e => { if (e.target === scrim || e.target.closest('[data-x]')) close(); });
  document.addEventListener('keydown', function onKey(e) {
    if (e.key === 'Escape') { close(); document.removeEventListener('keydown', onKey); }
  });
  return { el: scrim, close, body: scrim.querySelector('.modal-body') };
}

export function confirmDialog(text) {
  return new Promise(resolve => {
    const m = modal({
      title: t('confirm_delete'),
      body: `<p class="lead" style="margin:0">${esc(text || '')}</p>`,
      footer: `<button class="btn" data-no>${t('cancel')}</button><button class="btn danger" data-yes>${t('delete')}</button>`
    });
    m.el.querySelector('[data-no]').onclick = () => { m.close(); resolve(false); };
    m.el.querySelector('[data-yes]').onclick = () => { m.close(); resolve(true); };
  });
}

/* one thumbnail in a multi-photo field: first photo is the dish's main image */
export function photoTile(url, i) {
  return `<figure class="ph-item${i === 0 ? ' main' : ''}" data-url="${esc(url)}">
    <img src="${esc(url)}" alt="" loading="lazy">
    ${i === 0 ? `<span class="ph-tag">رئيسية</span>` : ''}
    <div class="ph-acts">
      ${i === 0 ? '' : `<button type="button" data-main title="خليها رئيسية">${ic('star')}</button>`}
      <button type="button" data-rm title="حذف">${ic('x')}</button>
    </div></figure>`;
}

/* generic form builder -> returns values object */
export function buildForm(fields, values = {}) {
  return fields.map(f => {
    const v = values[f.name] !== undefined && values[f.name] !== null ? values[f.name] : (f.value ?? '');
    let control;
    if (f.type === 'textarea') {
      control = `<textarea name="${f.name}" ${f.rows ? `rows="${f.rows}"` : ''} placeholder="${esc(f.placeholder || '')}">${esc(v)}</textarea>`;
    } else if (f.type === 'select') {
      const opts = (f.options || []).map(o => `<option value="${esc(o.value)}" ${String(o.value) === String(v) ? 'selected' : ''}>${esc(o.label)}</option>`).join('');
      control = `<select name="${f.name}">${opts}</select>`;
    } else if (f.type === 'switch') {
      control = `<label class="switch"><input type="checkbox" name="${f.name}" ${v ? 'checked' : ''}><i></i><span>${esc(f.placeholder || '')}</span></label>`;
    } else if (f.type === 'image') {
      control = `<div class="row" data-imgfield>
        <div class="tile round" style="width:64px;height:64px;aspect-ratio:1" data-prev>${v ? `<img src="${esc(v)}" alt="">` : ic('image')}</div>
        <input type="hidden" name="${f.name}" value="${esc(v)}">
        <label class="btn sm">${ic('upload')} ${t('upload') || 'رفع'}<input type="file" accept="image/*" hidden data-file></label>
        ${v ? `<button type="button" class="btn sm ghost" data-clear>${ic('x')}</button>` : ''}
      </div>`;
    } else if (f.type === 'photos') {
      const list = Array.isArray(v) ? v : (v ? [v] : []);
      control = `<div class="ph-grid" data-photofield>
        <input type="hidden" name="${f.name}" value="${esc(JSON.stringify(list))}">
        <div class="ph-list" data-list>${list.map((u, i) => photoTile(u, i)).join('')}</div>
        <label class="ph-add">${ic('plus')}<span>${esc(f.placeholder || 'أضف صور')}</span>
          <input type="file" accept="image/*" multiple hidden data-file></label>
      </div>`;
    } else if (f.type === 'color') {
      control = `<input type="color" name="${f.name}" value="${esc(v || '#8b5cf6')}">`;
    } else {
      control = `<input type="${f.type || 'text'}" name="${f.name}" value="${esc(v)}" placeholder="${esc(f.placeholder || '')}" ${f.step ? `step="${f.step}"` : ''} ${f.min !== undefined ? `min="${f.min}"` : ''}>`;
    }
    return `<div class="field" style="${f.full ? 'grid-column:1/-1' : ''}">
      <label>${esc(f.label)}</label>${control}${f.hint ? `<span class="hint">${esc(f.hint)}</span>` : ''}</div>`;
  }).join('');
}

export function readForm(container, fields) {
  const out = {};
  for (const f of fields) {
    const el = container.querySelector(`[name="${f.name}"]`);
    if (!el) continue;
    if (f.type === 'switch') out[f.name] = el.checked;
    else if (f.type === 'photos') { try { out[f.name] = JSON.parse(el.value || '[]'); } catch { out[f.name] = []; } }
    else if (f.type === 'number') out[f.name] = el.value === '' ? null : Number(el.value);
    else out[f.name] = el.value === '' ? null : el.value;
  }
  return out;
}

export function wireImageFields(container) {
  container.querySelectorAll('[data-imgfield]').forEach(wrap => {
    const file = wrap.querySelector('[data-file]');
    const hidden = wrap.querySelector('input[type=hidden]');
    const prev = wrap.querySelector('[data-prev]');
    if (file) file.onchange = async () => {
      const f = file.files[0]; if (!f) return;
      prev.innerHTML = '<div class="skel" style="width:100%;height:100%"></div>';
      try {
        const url = await api.upload(f, 'menu');
        hidden.value = url;
        prev.innerHTML = `<img src="${url}" alt="">`;
        toast(t('saved'));
      } catch { toast(t('error'), 'bad'); prev.innerHTML = ic('image'); }
    };
    const clear = wrap.querySelector('[data-clear]');
    if (clear) clear.onclick = () => { hidden.value = ''; prev.innerHTML = ic('image'); };
  });
}

/* multi-photo field: parallel uploads, first photo wins, tap star to promote */
export function wirePhotoFields(container) {
  container.querySelectorAll('[data-photofield]').forEach(wrap => {
    const hidden = wrap.querySelector('input[type=hidden]');
    const list = wrap.querySelector('[data-list]');
    const file = wrap.querySelector('[data-file]');
    const get = () => { try { const a = JSON.parse(hidden.value || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };
    const draw = () => { list.innerHTML = get().map((u, i) => photoTile(u, i)).join(''); };
    const set = arr => { hidden.value = JSON.stringify(arr); draw(); };
    list.addEventListener('click', e => {
      const item = e.target.closest('.ph-item'); if (!item || !item.dataset.url) return;
      const url = item.dataset.url;
      if (e.target.closest('[data-rm]')) set(get().filter(u => u !== url));
      else if (e.target.closest('[data-main]')) set([url, ...get().filter(u => u !== url)]);
    });
    if (file) file.onchange = async () => {
      const files = [...file.files]; if (!files.length) return;
      files.forEach(() => {
        const d = document.createElement('div');
        d.className = 'ph-item uploading';
        d.innerHTML = '<div class="skel" style="width:100%;height:100%"></div>';
        list.appendChild(d);
      });
      await Promise.all(files.map(async f => {
        try { const url = await api.upload(f, 'menu'); set([...get(), url]); }
        catch { toast(t('error'), 'bad'); }
      }));
      file.value = '';
    };
    draw();
  });
}

/* ----------------------------------------------------------------- charts */
export function areaChart(data, { height = 220, currency = 'EGP' } = {}) {
  if (!data || !data.length) return `<div class="empty">${ic('chart')}<b>${t('empty_title')}</b></div>`;
  const narrow = typeof window !== 'undefined' && window.innerWidth < 640;
  const w = narrow ? 360 : 900, h = height, pad = narrow ? 34 : 40;
  const peak = Math.max(...data.map(d => +d.value || 0), 1);
  const max = peak * 1.16; /* headroom so the tallest point never touches the card edge */
  const stepX = (w - pad * 2) / Math.max(data.length - 1, 1);
  const y = v => h - pad - (v / max) * (h - pad * 2);
  const pts = data.map((d, i) => [pad + i * stepX, y(+d.value || 0)]);
  const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const area = `${line} L ${pts[pts.length - 1][0].toFixed(1)} ${h - pad} L ${pad} ${h - pad} Z`;
  const ticks = narrow ? 2 : (peak < 4 ? Math.max(Math.ceil(peak), 1) : 4);
  let grid = '', labels = '';
  for (let i = 0; i <= ticks; i++) {
    const v = (max / ticks) * i, yy = y(v);
    grid += `<line class="grid-line" x1="${pad}" y1="${yy}" x2="${w - pad}" y2="${yy}"/>`;
    labels += `<text class="axis" x="${pad - 8}" y="${yy + 3}" text-anchor="end">${nf.format(Math.round(v))}</text>`;
  }
  const step = Math.ceil(data.length / (narrow ? 4 : 8));
  data.forEach((d, i) => {
    if (i % step === 0 || (i === data.length - 1 && (data.length - 1) % step !== 0))
      labels += `<text class="axis" x="${pad + i * stepX}" y="${h - 8}" text-anchor="middle">${esc(d.label)}</text>`;
  });
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="height:${h}px">
    <defs><linearGradient id="agrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="var(--accent)" stop-opacity=".32"/>
      <stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/>
    </linearGradient></defs>
    ${grid}${labels}<path class="area" d="${area}"/><path class="line" d="${line}"/>
    ${pts.map(p => `<circle class="dot" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.4"/>`).join('')}
  </svg>`;
}

export function donutChart(items, { size = 190 } = {}) {
  const total = items.reduce((a, b) => a + (+b.value || 0), 0);
  if (!total) return `<div class="empty">${ic('chart')}</div>`;
  const r = 60, c = 2 * Math.PI * r;
  let off = 0;
  const colors = ['var(--accent)', 'var(--accent-2)', '#fbbf24', '#34d399', '#fb7185', '#60a5fa'];
  const segs = items.map((it, i) => {
    const frac = (+it.value || 0) / total;
    const seg = `<circle r="${r}" cx="80" cy="80" fill="none" stroke="${colors[i % colors.length]}"
      stroke-width="18" stroke-dasharray="${(frac * c).toFixed(2)} ${c}" stroke-dashoffset="${(-off * c).toFixed(2)}"
      transform="rotate(-90 80 80)" stroke-linecap="butt"/>`;
    off += frac;
    return seg;
  }).join('');
  return `<div class="row" style="gap:18px;align-items:center">
    <svg viewBox="0 0 160 160" style="width:${size}px;height:${size}px;flex:none">${segs}</svg>
    <div class="stack" style="gap:8px;flex:1">
      ${items.map((it, i) => `<div class="row" style="gap:8px;font-size:13px">
        <i style="width:9px;height:9px;border-radius:3px;background:${colors[i % colors.length]};display:inline-block"></i>
        <span class="grow truncate">${esc(it.label)}</span>
        <b class="num">${nf.format(it.value)}</b></div>`).join('')}
    </div></div>`;
}

export function barList(items, { currency } = {}) {
  const max = Math.max(...items.map(i => +i.value || 0), 1);
  return `<div class="stack" style="gap:20px;padding-block:6px">${items.map(i => `
    <div class="stack" style="gap:6px">
      <div class="spread"><span class="truncate" style="font-size:13.5px">${esc(i.label)}</span>
        <b class="num" style="font-size:13px">${currency ? money(i.value, currency) : nf.format(i.value)}</b></div>
      <div class="bar-track" style="height:11px"><div class="bar-fill" style="width:${(i.value / max * 100).toFixed(1)}%"></div></div>
    </div>`).join('')}</div>`;
}

/* -------------------------------------------------------------------- QR */
export function qrSVG(text, size = 512) {
  if (typeof window.QRCode === 'undefined') return '';
  const tmp = document.createElement('div');
  tmp.style.cssText = 'position:fixed;left:-9999px;top:0';
  document.body.appendChild(tmp);
  let svg = '';
  try {
    const inst = new window.QRCode(tmp, { text, width: 256, height: 256, correctLevel: window.QRCode.CorrectLevel.M, colorDark: '#000000', colorLight: '#ffffff' });
    const model = inst._oQRCode;
    const n = model.getModuleCount(), q = 4, total = n + q * 2;
    let cells = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (model.isDark(r, c)) cells += 'M' + (c + q) + ' ' + (r + q) + 'h1v1h-1z';
    }
    svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 ' + total + ' ' + total + '" shape-rendering="crispEdges">'
      + '<rect width="' + total + '" height="' + total + '" fill="#ffffff"/><path d="' + cells + '" fill="#000000"/></svg>';
  } finally { tmp.remove(); }
  return svg;
}

export function makeQR(node, text, size = 220) {
  node.innerHTML = '';
  if (typeof window.QRCode === 'undefined') { node.textContent = text; return; }
  new window.QRCode(node, { text, width: size, height: size, correctLevel: window.QRCode.CorrectLevel.M, colorDark: '#0b0b10', colorLight: '#ffffff' });
}

const WALLET_FN = 'https://jnyyjbezwmmliosktxsa.supabase.co/functions/v1/wallet-pass';
export async function walletSaveLink(token) {
  try {
    const r = await fetch(WALLET_FN, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CFG.key, Authorization: 'Bearer ' + CFG.key },
      body: JSON.stringify({ token })
    });
    if (!r.ok) return null;
    const j = await r.json();
    return j && j.saveUrl ? j.saveUrl : null;
  } catch (e) { return null; }
}

export async function copyText(s) {
  let ok = false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await Promise.race([
        navigator.clipboard.writeText(s).then(() => { ok = true; }),
        new Promise(r => setTimeout(r, 700))
      ]);
    }
  } catch { ok = false; }
  if (!ok) {
    try {
      const ta = document.createElement('textarea');
      ta.value = s; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove();
    } catch { ok = false; }
  }
  toast(t(ok ? 'copied' : 'copy_failed'));
  return ok;
}

function siteBase() {
  return location.origin + location.pathname.replace(/[^/]*$/, '');
}
const CANON_BASE = 'https://sahlahaly.com/menu/';
function onCanonical() { return /(^|\.)sahlahaly\.com$/i.test(location.hostname); }
export function publicSitePrefix() {
  return onCanonical() ? CANON_BASE : `${siteBase()}site.html#/r/`;
}
export function publicSiteURL(slug) {
  if (onCanonical()) return `${CANON_BASE}${slug}`;
  return `${siteBase()}site.html#/r/${slug}`;
}
export function cardURL(token) {
  return `${siteBase()}card.html#/c/${token}`;
}
