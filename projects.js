/* projects.js - single data file for the work panel and the briefing banner.
   state: "working" | "waiting" | "done". Only mark done when the output exists. */
window.PROJECTS = {
  current: "tazkara",
  list: {
    tazkara: {
      name: "تذكرة / Tazkara",
      desc: "منصة حجز تذاكر فعاليات",
      parts: [
        { n: 1, title: "الأساس والباك إند (مستخدمين، دخول، فعاليات، حجز مقاعد، دفع، تذاكر QR، تشيك إن)", owner: "Jimmy", state: "working" },
        { n: 2, title: "الواجهة (فعاليات، خريطة مقاعد، دفع، تذاكري، لوحة المنظم، سكانر)", owner: "Jimmy", state: "working" },
        { n: 3, title: "التصميم (ألوان، موبايل، صور)", owner: "Gemini + Muse", state: "waiting" },
        { n: 4, title: "مراجعة وأمان (حجز مزدوج، دخول، تزوير تذاكر، دفع)", owner: "Claude", state: "waiting" },
        { n: 5, title: "بيانات تجريبية ونصوص عربي (٦+ فعاليات)", owner: "ChatGPT", state: "waiting" }
      ]
    }
  }
};
