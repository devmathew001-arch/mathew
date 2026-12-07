/* ==========================================================================
   sahlahaly — the offer list
   --------------------------------------------------------------------------
   This file is the single source of truth for what sahlahaly offers.
   The homepage cards, the trade grid, the ticker and the footer all read
   from here. Change a line here and every place it appears changes with it.
   Do not add an offering that is not on this list.

   Status: 'live' or 'soon'. Miaadi is the only system that is actually
   built, so it is the only one marked live.
   ========================================================================== */

export const modules = [
  {
    id: 'education',
    status: 'soon',
    icon: 'cap',
    ar: {
      title: 'سهلهالي Education',
      desc: 'أكاديمية باسمك، فيديو محمي بعلامة مائية متحركة، دخول بكود للطالب، دفع بفودافون كاش وإنستاباي وفوري، وحضور مباشر.'
    },
    en: {
      title: 'sahlahaly Education',
      desc: 'White-label academy, protected video with a moving watermark, student code login, Vodafone Cash, InstaPay and Fawry payments, live attendance.'
    }
  },
  {
    id: 'crm',
    status: 'soon',
    icon: 'funnel',
    ar: {
      title: 'المبيعات والعملاء',
      desc: 'خط البيع، المكالمات، محادثات واتساب والتوقعات في شاشة واحدة.'
    },
    en: {
      title: 'Sales and CRM',
      desc: 'Pipeline, calls, WhatsApp threads and forecasts in one view.'
    }
  },
  {
    id: 'projects',
    status: 'soon',
    icon: 'check',
    ar: {
      title: 'المشاريع والمهام',
      desc: 'خطط وموافقات، والعقبات بتظهر قبل ما تعطّل الشغل.'
    },
    en: {
      title: 'Projects and tasks',
      desc: 'Plans, approvals and bottlenecks flagged before they bite.'
    }
  },
  {
    id: 'people',
    status: 'soon',
    icon: 'users',
    ar: {
      title: 'الموظفين والحضور والرواتب',
      desc: 'ورديات، بصمة، سلف، ورواتب كاملة.'
    },
    en: {
      title: 'People, attendance and payroll',
      desc: 'Shifts, biometric check-in, advances, full payroll.'
    }
  },
  {
    id: 'finance',
    status: 'soon',
    icon: 'ledger',
    ar: {
      title: 'الحسابات والمالية',
      desc: 'الكاش فلو، دفاتر قيد مزدوج، وتقارير من نفس البيانات.'
    },
    en: {
      title: 'Finance and accounting',
      desc: 'Cash flow, double-entry books, reports from the same data.'
    }
  },
  {
    id: 'ai',
    status: 'soon',
    icon: 'spark',
    ar: {
      title: 'تشغيل بالذكاء الاصطناعي',
      desc: 'بيراقب سير العمل، يوجّه الموافقات، ويقترح الخطوة الجاية.'
    },
    en: {
      title: 'AI operations',
      desc: 'Watches workflows, routes approvals, recommends the next action.'
    }
  }
];

export const trades = [
  { ar: 'المتاجر والتجزئة', en: 'Stores and retail' },
  { ar: 'المطاعم والكافيهات', en: 'Restaurants and cafés' },
  { ar: 'الجيم والأندية الرياضية', en: 'Gyms and sports clubs' },
  { ar: 'العيادات والمراكز الطبية', en: 'Clinics and medical centres' },
  { ar: 'العقارات والمقاولات', en: 'Real estate and contracting' },
  { ar: 'الحجز والمواعيد', en: 'Booking and appointments' },
  { ar: 'المدارس والتعليم', en: 'Schools and education' },
  { ar: 'الشحن والتوصيل', en: 'Shipping and delivery' }
];

export const live = {
  id: 'miaadi',
  ar: { name: 'معادي — نظام الحجز' },
  en: { name: 'Miaadi — booking system' }
};

export const icons = {
  cap: '<path d="M3 9.2 12 5l9 4.2-9 4.2-9-4.2Z"/><path d="M7 11.6V16c0 1.7 2.2 3 5 3s5-1.3 5-3v-4.4"/><path d="M21 9.2v5"/>',
  funnel: '<path d="M4 5h16l-6.2 7.3V19L10.2 21v-8.7L4 5Z"/>',
  check: '<path d="M9 6h11M9 12h11M9 18h7"/><path d="M3.6 6.2 5 7.6l2.2-2.6"/><path d="M3.6 12.2 5 13.6l2.2-2.6"/>',
  users: '<circle cx="12" cy="8.2" r="3.2"/><path d="M5.6 19.4v-1.2c0-2 2-3.6 4.4-3.6h4c2.4 0 4.4 1.6 4.4 3.6v1.2"/>',
  ledger: '<path d="M5 4.5h11a3 3 0 0 1 3 3v12H8a3 3 0 0 1-3-3v-12Z"/><path d="M9.2 9.5h6M9.2 13.5h6"/>',
  spark: '<path d="M12 3.5 13.7 8.3 18.5 10 13.7 11.7 12 16.5 10.3 11.7 5.5 10 10.3 8.3 12 3.5Z"/><path d="M17.8 16.2 18.6 18.4 20.8 19.2 18.6 20 17.8 22.2 17 20 14.8 19.2 17 18.4 17.8 16.2Z"/>'
};
