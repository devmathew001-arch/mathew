/* ==========================================================================
   sahlahaly — the offer list
   --------------------------------------------------------------------------
   This file is the single source of truth for what sahlahaly offers.
   The homepage cards, the ticker and the buy page all read from here.
   Change a line here and every place it appears changes with it.

   visual: which picture the card draws (book | menu | site | invite)
   ========================================================================== */

export const modules = [
  {
    id: 'bookings',
    status: 'soon',
    visual: 'book',
    icon: 'calendar',
    ar: {
      title: 'الحجوزات',
      desc: 'موقع بيحجز منه العميل بنفسه: يختار الخدمة والوقت وياخد تأكيد، والمواعيد توصل لك مرتبة على تقويم واحد.'
    },
    tagline: { ar: 'العميل يحجز لوحده، وكل المواعيد توصل لك على تقويم واحد.', en: 'Customers book themselves, and every appointment lands on one calendar.' },
    en: {
      title: 'Bookings',
      desc: 'A site your customers book from: they pick a service and a time and get a confirmation, and every appointment lands on one calendar.'
    }
  },
  {
    id: 'menu',
    status: 'soon',
    visual: 'menu',
    icon: 'menu',
    ar: {
      title: 'المنيو',
      desc: 'منيو أونلاين بصور الأطباق والأسعار، والعميل يطلب من الصفحة على طول والطلب يوصلك.'
    },
    tagline: { ar: 'منيو بصور وأسعار، والطلب يوصلك من نفس الصفحة.', en: 'A menu with photos and prices, and the order reaches you from the same page.' },
    en: {
      title: 'Menu',
      desc: 'An online menu with dish photos and prices. The customer orders straight from the page and the order reaches you.'
    }
  },
  {
    id: 'teachers',
    status: 'soon',
    visual: 'site',
    icon: 'user',
    ar: {
      title: 'مواقع المدرسين',
      desc: 'موقع باسم المدرس: اسمه ومادته والصفوف اللي بيدرّسها، جدول وأسعار بالحصة وبالشهر، آراء طلابه، وزر واتساب. الحصة التجريبية بلينك على يوتيوب أو درايف، والطلب بيوصلك على واتساب.'
    },
    tagline: { ar: 'اسمه ومادته وجدوله وأسعاره وآراء طلابه، وزر واتساب. والطلب بيوصلك على واتساب.', en: 'Their name, subject, timetable, prices and reviews with a WhatsApp button, and the booking request reaches you on WhatsApp.' },
    en: {
      title: 'Teacher sites',
      desc: 'A site in the teacher name: their name, subject and grades, a timetable, prices per lesson and per month, student reviews and a WhatsApp button. The trial lesson links out to YouTube or Drive, and the booking request reaches you on WhatsApp.'
    }
  },
  {
    id: 'invites',
    status: 'soon',
    visual: 'invite',
    icon: 'mail',
    demo: 'invite.html',
    ar: {
      title: 'الدعوات',
      desc: 'دعوات بتتصمم وتتبعت بلينك: أعياد ميلاد، دعوات أفراح، وكروت معايدة زي ميري كريسماس.'
    },
    tagline: { ar: 'دعوة بتتصمم وتوصل بلينك: ميلاد، فرح، أو كارت معايدة.', en: 'An invitation designed and sent as a link: a birthday, a wedding, or a greeting card.' },
    en: {
      title: 'Invitations',
      desc: 'Invitations designed and sent as a link: birthdays, wedding invites, and greeting cards like Merry Christmas.'
    }
  }
];

/* The sector list is empty until he sends the new one. renderTrades() hides the
   section while this is empty and brings it back the moment it has entries. */
export const trades = [];

export const icons = {
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M8 3.5v3M16 3.5v3M3.5 10h17"/><path d="M8 14h2.5M13.5 14H16"/>',
  menu: '<path d="M6 4.5h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2Z"/><path d="M8.5 9h7M8.5 13h7M8.5 17h4"/>',
  user: '<circle cx="12" cy="8.5" r="3.4"/><path d="M5.5 20c0-3 2.9-5.2 6.5-5.2s6.5 2.2 6.5 5.2"/>',
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3.6 7.2 12 13l8.4-5.8"/>'
};
