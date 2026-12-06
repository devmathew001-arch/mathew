/* "Ask about me" — scripted assistant.
   No network calls, no API keys: every answer below is written from the CV. */

(function () {
  "use strict";

  var panel = document.getElementById("ask-panel");
  if (!panel) return;

  var log = document.getElementById("ask-log");
  var chips = document.getElementById("ask-chips");
  var form = document.getElementById("ask-form");
  var input = document.getElementById("ask-input");
  var closeBtn = document.getElementById("ask-close");
  var launchers = [].slice.call(document.querySelectorAll("[data-ask-open]"));
  var lastFocus = null;

  var EMAIL = "dev.mathew001@gmail.com";

  /* ---------- answers ---------- */
  var INTENTS = [
    {
      id: "who",
      keys: [["who is", 4], ["who are", 4], ["what does he do", 6], ["what do you do", 5], ["what is his work", 5], ["about him", 3], ["about mathew", 3], ["about you", 3], ["introduce", 3], ["summary", 2], ["tell me about", 2], ["مين", 4], ["من هو", 4], ["من هي", 3]],
      a: "Mathew Maged is the founder and CEO of Sahlahaly, a platform launching in January 2027, and a Google Cloud certified Professional Machine Learning Engineer. He builds web front ends and Flutter apps, and he is based in Cairo, Egypt.",
      chips: ["What is Sahlahaly?", "His stack", "Is he available for work?"]
    },
    {
      id: "sahlahaly",
      keys: [["sahlahaly", 6], ["سهلة", 4], ["startup", 3], ["company", 2], ["what is he building", 4], ["building", 2], ["project he is working", 3], ["project he's working", 3]],
      a: "Sahlahaly is one platform for the services people already need: online menus and ordering, a booking system businesses take bookings from, e-wedding invitations, birthday pages with messages and money gifts, and a Christmas message tree. It launches in January 2027, and he builds the web front end and the Flutter apps.",
      chips: ["Other projects", "His stack", "How do I reach him?"]
    },
    {
      id: "stack",
      keys: [["stack", 5], ["skills", 5], ["technolog", 5], ["tech", 3], ["languages", 3], ["flutter", 4], ["python", 4], ["javascript", 3], ["php", 3], ["what can he code", 4], ["برمجة", 4], ["مهارات", 4]],
      a: "Flutter for mobile, and web front end work in JavaScript, HTML and CSS with PHP behind it. Python and C++ for everything else, SQL for the data, and machine learning and AI automation on top. He is Google Cloud certified as a Professional Machine Learning Engineer.",
      chips: ["Certifications", "Projects", "Experience"]
    },
    {
      id: "certs",
      keys: [["certif", 6], ["credential", 5], ["google cloud", 4], ["machine learning engineer", 4], ["shahadat", 4], ["شهادات", 5], ["شهادة", 4], ["cs50", 4], ["pcep", 4], ["meta", 3]],
      a: "Five, all listed on the page: Google Cloud Professional Machine Learning Engineer (Apr 2026 – Apr 2028), HarvardX CS50 (May 2026), the Meta Front-End Developer certificate (Sep 2023), the Python Institute PCEP (Aug 2021) and the AI Automation Lab from Ghawy AI (Aug 2026). The certificate images are on the page — click one to see it full size.",
      chips: ["What is the ML certification?", "Experience", "Hire him"]
    },
    {
      id: "experience",
      keys: [["experience", 5], ["worked", 4], ["work history", 5], ["where did he work", 7], ["where has he worked", 7], ["where does he work", 6], ["previous job", 5], ["vezeeta", 5], ["job", 3], ["خبرة", 5], ["شغل", 3]],
      a: "Founder and CEO of Sahlahaly from 2026 to now. Before that a one-month stint as a mobile application developer at Vezeeta in 2025, and he is in his third year of preparatory school at Sunrise Language School in Cairo, building Sahlahaly alongside it.",
      chips: ["Projects", "Is he available for work?", "Education"]
    },
    {
      id: "available",
      keys: [["available", 5], ["freelance", 5], ["hire", 5], ["hiring", 5], ["work with", 4], ["open to", 3], ["looking for work", 4], ["متاح", 4], ["فريلانس", 4], ["شغل", 2]],
      a: "Yes — he is open to freelance work alongside Sahlahaly. Email dev.mathew001@gmail.com with what you need and he will come back to you. Phone is +20 128 473 3291 if it is quicker.",
      chips: ["Rates", "What can he build for me?", "Contact details"]
    },
    {
      id: "rates",
      keys: [["rate", 4], ["price", 5], ["pricing", 5], ["cost", 4], ["budget", 4], ["how much", 5], ["quote", 4], ["سعر", 4], ["تكلفة", 4], ["اسعار", 4]],
      a: "Rates depend on the work, so he quotes per project rather than putting a number on the site. Send the scope to dev.mathew001@gmail.com and you will get a real figure back.",
      chips: ["Is he available?", "Contact details"]
    },
    {
      id: "contact",
      keys: [["contact", 5], ["email", 5], ["e-mail", 5], ["phone", 5], ["number", 3], ["reach", 4], ["call", 3], ["ايميل", 4], ["ايميله", 4], ["تليفون", 4], ["رقم", 3], ["تواصل", 4]],
      a: "Email dev.mathew001@gmail.com — that is the fastest way. Phone and WhatsApp: +20 128 473 3291. LinkedIn: linkedin.com/in/mathew-maged-1a969b452, and the code is on github.com/devmathew001-arch.",
      chips: ["Is he available for work?", "Where is he based?"]
    },
    {
      id: "location",
      keys: [["where is he", 4], ["where does he live", 5], ["based", 5], ["located", 5], ["location", 5], ["country", 3], ["cairo", 4], ["egypt", 4], ["remote", 3], ["فين", 4], ["مكان", 3], ["مصر", 3]],
      a: "Cairo, Egypt. He works remotely and is used to working across time zones.",
      chips: ["Contact details", "Is he available?"]
    },
    {
      id: "education",
      keys: [["education", 5], ["school", 5], ["study", 4], ["student", 4], ["university", 3], ["college", 3], ["دراسة", 4], ["مدرسة", 4]],
      a: "He is in his third year of preparatory school at Sunrise Language School in Cairo, 2026 to 2027. Most of what he uses day to day is self-taught: Python, C++, JavaScript and PHP.",
      chips: ["Experience", "Certifications"]
    },
    {
      id: "projects",
      keys: [["project", 5], ["portfolio", 5], ["github", 4], ["built", 4], ["built what", 4], ["apps", 3], ["work samples", 4], ["أعمال", 4], ["مشاريع", 4]],
      a: "Sahlahaly (in build, launching January 2027), Buildora (a business platform with point of sale, inventory, invoicing, e-commerce and CRM), the Isaiah Class church platform on Next.js and Supabase, and a digital menu app with QR codes. Each one is linked on the page and the code is at github.com/devmathew001-arch.",
      chips: ["What is Sahlahaly?", "His stack", "Contact details"]
    },
    {
      id: "cv",
      keys: [["cv", 5], ["resume", 5], ["résumé", 5], ["download", 3], ["سيرة", 4]],
      a: "Email dev.mathew001@gmail.com and he will send the CV straight over. Everything on this page is taken from it.",
      chips: ["Contact details", "Experience"]
    },
    {
      id: "age",
      keys: [["age", 5], ["how old", 5], ["birthday", 5], ["born", 4], ["عمر", 4]],
      a: "He keeps personal details like that off the site. Ask him directly: dev.mathew001@gmail.com.",
      chips: ["What does he do?", "Contact details"]
    },
    {
      id: "ai",
      keys: [["machine learning", 5], ["artificial intelligence", 5], ["ai", 3], ["automation", 4], ["data science", 4], ["ذكاء", 4]],
      a: "Machine learning and AI automation is the part he is certified in: Google Cloud Professional Machine Learning Engineer, valid to April 2028, plus the AI Automation Lab certificate from Ghawy AI in August 2026. It is the side of the work he cares most about doing properly.",
      chips: ["Certifications", "His stack"]
    },
    {
      id: "greeting",
      keys: [["hello", 4], ["hi", 3], ["hey", 3], ["good morning", 4], ["good evening", 4], ["salam", 4], ["السلام عليكم", 5], ["اهلا", 4], ["هاي", 3]],
      a: "Hi. Ask me anything about Mathew: what he does, his stack, his certifications, whether he is free for work, or how to reach him.",
      chips: ["What does he do?", "What is Sahlahaly?", "Is he available for work?"]
    },
    {
      id: "thanks",
      keys: [["thanks", 4], ["thank you", 5], ["شكرا", 4], ["شكراً", 4], ["bye", 3]],
      a: "Any time. If you want to take it further, dev.mathew001@gmail.com reaches him directly.",
      chips: ["Contact details"]
    }
  ];

  var FALLBACK = {
    a: "I do not have that one. I only answer from his CV, so rather than guess, the honest move is to email him: dev.mathew001@gmail.com.",
    chips: ["What does he do?", "Is he available for work?", "Contact details"]
  };

  /* ---------- matching ---------- */
  function normalise(text) {
    return String(text)
      .toLowerCase()
      .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      .replace(/[^\w\u0600-\u06FF\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function answerFor(text) {
    var q = " " + normalise(text) + " ";
    if (!q.trim()) return FALLBACK;
    var best = null;
    var bestScore = 0;
    INTENTS.forEach(function (intent) {
      var score = 0;
      intent.keys.forEach(function (pair) {
        var needle = pair[0];
        var weight = pair[1];
        if (q.indexOf(" " + needle) !== -1 || q.indexOf(needle + " ") !== -1 || q.indexOf(" " + needle + " ") !== -1) {
          score += weight;
        }
      });
      if (score > bestScore) { bestScore = score; best = intent; }
    });
    if (best && bestScore >= 3) return best;
    return FALLBACK;
  }

  /* ---------- ui ---------- */
  var seeded = false;
  function addMessage(text, who) {
    var el = document.createElement("div");
    el.className = "ask-msg ask-msg-" + who;
    var p = document.createElement("p");
    p.textContent = text;
    el.appendChild(p);
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
    return el;
  }

  function renderChips(list) {
    chips.innerHTML = "";
    (list || []).forEach(function (label) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "ask-chip";
      b.textContent = label;
      b.addEventListener("click", function () { ask(label); });
      chips.appendChild(b);
    });
  }

  var busy = false;
  function ask(text) {
    var clean = String(text || "").trim();
    if (!clean || busy) return;
    busy = true;
    addMessage(clean, "user");
    input.value = "";
    renderChips([]);

    var dots = document.createElement("div");
    dots.className = "ask-msg ask-msg-bot ask-typing";
    dots.innerHTML = "<span></span><span></span><span></span>";
    log.appendChild(dots);
    log.scrollTop = log.scrollHeight;

    var reply = answerFor(clean);
    var delay = 380 + Math.min(700, (reply.a.length * 4));
    window.setTimeout(function () {
      if (dots.parentNode) dots.parentNode.removeChild(dots);
      addMessage(reply.a, "bot");
      renderChips(reply.chips);
      busy = false;
    }, delay);
  }

  function openChat() {
    if (!panel.hidden) return;
    lastFocus = document.activeElement;
    panel.hidden = false;
    document.body.classList.add("ask-open");
    launchers.forEach(function (b) { b.setAttribute("aria-expanded", "true"); });
    if (!seeded) {
      seeded = true;
      addMessage("Hi, I am Mathew's assistant. I answer from his CV, so I will not invent anything. Ask me about his work, his stack, his certifications, or whether he is free.", "bot");
      renderChips(["What does he do?", "What is Sahlahaly?", "His stack", "Is he available for work?"]);
    }
    window.setTimeout(function () { input.focus(); }, 60);
  }

  function closeChat() {
    if (panel.hidden) return;
    panel.hidden = true;
    document.body.classList.remove("ask-open");
    launchers.forEach(function (b) { b.setAttribute("aria-expanded", "false"); });
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  launchers.forEach(function (b) {
    b.addEventListener("click", function () {
      if (panel.hidden) openChat();
      else closeChat();
    });
    b.addEventListener("keydown", function (e) {
      if ((e.key === "Enter" || e.key === " ") && b.tagName !== "BUTTON") {
        e.preventDefault();
        openChat();
      }
    });
  });
  closeBtn.addEventListener("click", closeChat);
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    ask(input.value);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !panel.hidden) closeChat();
    if (e.key === "Tab" && !panel.hidden) {
      var focusables = panel.querySelectorAll("button, input, a[href]");
      if (!focusables.length) return;
      var first = focusables[0];
      var last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* deep link: #ask opens the panel, #ask:some question also asks it */
  if (window.location.hash.indexOf("#ask") === 0) {
    var preset = "";
    try { preset = decodeURIComponent(window.location.hash.slice(4)).replace(/^:/, "").trim(); } catch (err) { preset = ""; }
    window.setTimeout(function () {
      openChat();
      if (preset) window.setTimeout(function () { ask(preset); }, 260);
    }, 120);
  }
})();
