/* projects2.js - data file for the project panel and the meeting banner.
   state: "working" | "waiting" | "done". Only mark "done" when the output exists.
   To add names/results later: edit "result" on a part. */
window.PROJECTS = {
  current: "tazkara",
  list: {
    tazkara: {
      name: "تذكرة / Tazkara",
      ask: "منصة لحجز تذاكر الفعاليات (مباريات، حفلات، ستاند أب): الناس تختار الفعالية والمقعد وتدفع وتاخد تذكرة QR، والمنظم يدخل الناس بالسكانر.",
      parts: [
        { n: 1, title: "الأساس والباك إند", owner: "Jimmy", state: "working", what: "المستخدمين والدخول، الفعاليات، حجز المقاعد مؤقتاً، الحجز والدفع، تذاكر QR، وتسجيل الدخول عند البوابة." },
        { n: 2, title: "الواجهة", owner: "Jimmy", state: "working", what: "صفحة الفعاليات، خريطة المقاعد، صفحة الدفع، تذاكري، لوحة المنظم، والسكانر." },
        { n: 3, title: "التصميم", owner: "Gemini + Muse", state: "working", what: "الألوان وشكل الموبايل والصور. Gemini للصور والاتجاه، وMuse للـ CSS والتخطيط.", result: "تصميم Gemini اتطبق على صفحة /ticketing/ (style2.css) مع باتش صغير منه للتباين وألوان مفتاح الخريطة (style3.css). Muse ما اتطلبش منه حاجة. لسه مفيش صور فعاليات مولّدة." },
        { n: 4, title: "المراجعة والأمان", owner: "Claude", state: "done", what: "مراجعة الحجز المزدوج، الدخول، تزوير التذاكر، والدفع.", result: "Claude كتب إصلاحات الكود واتطبقت واتجربت على الصفحة الحية: سباق checkout، تحقق المقاعد، رفض الفعالية الملغية أو اللي عدّى تاريخها، سقف تجديد الحجز وحد للأسعار. Claude ما راجعش الإصلاحات بعد التطبيق. لسه ما اتصلحش: الهاش البسيط، rate limit للدخول، والدفع تجريبي بس." },
        { n: 5, title: "بيانات تجريبية ونصوص عربي", owner: "ChatGPT", state: "waiting", what: "٦ فعاليات تجريبية على الأقل بنصوص عربي." }
      ]
    },
    fruit: {
      name: "اسم براند فواكه",
      ask: "نخترع اسم براند لمشروع فواكه.",
      parts: [
        { n: 1, title: "أفكار الأسماء", owner: "ChatGPT + Gemini + Claude + Jimmy", state: "done", what: "كل واحد اقترح أسماء للبراند.", result: "" },
        { n: 2, title: "أفكار Muse", owner: "Muse", state: "waiting", what: "Muse ما قدرش يقدّم أفكار، تطبيقه كان مش شغّال. لسه ما اتعملش.", result: "" },
        { n: 3, title: "دمج القائمة المختصرة", owner: "Jimmy", state: "done", what: "جمع الأسماء في قائمة واحدة مع اسم اللي اقترح كل اسم.", result: "Bustan (Gemini + Claude) • Yalla Fruit (ChatGPT + Claude) • Tazza (Claude) • Fakha (Claude) • Thimar (Gemini) • Fruvia (ChatGPT) • Shahd (Jimmy)" },
        { n: 4, title: "فحص الدومين والحسابات", owner: "منتظر طلب فيلو", state: "waiting", what: "نتأكد إن الاسم متاح كدومين وحسابات سوشيال. هيتعمل بس لو فيلو طلب.", result: "" }
      ]
    }
  }
};
