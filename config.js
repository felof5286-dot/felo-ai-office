// عدّل هنا أسماء وحالات الفريق من غير ما تلمس الكود. بعد التعديل حدّث الصفحة.
// Edit the team here (names, status, notes). Refresh the page after saving.
window.COMPANY = {
  name: "Felo AI",
  tagline: "مكتب شركة الذكاء الاصطناعي",
  team: [
    { id: "jimmy",   name: "جيمي",    en: "Jimmy",   color: "#f2b632", leader: true,
      role: "قائدة الفريق", status: "بتقسّم المهام", note: "بتحدد مين يعمل إيه في كل مهمة." },
    { id: "chatgpt", name: "ChatGPT", en: "ChatGPT", color: "#10a37f",
      role: "عضو في الفريق", status: "مستني أول مهمة", note: "الدور بيتحدد مع كل مهمة." },
    { id: "gemini",  name: "Gemini",  en: "Gemini",  color: "#4f86f7",
      role: "عضو في الفريق", status: "مستني أول مهمة", note: "الدور بيتحدد مع كل مهمة." },
    { id: "muse",    name: "Muse",    en: "Muse",    color: "#a259ff",
      role: "عضو في الفريق", status: "متصل وجاهز", note: "الدور بيتحدد مع كل مهمة." },
    { id: "claude",  name: "Claude",  en: "Claude",  color: "#d97757",
      role: "عضو في الفريق", status: "بيجهّز مكتبه", note: "الدور بيتحدد مع كل مهمة." }
  ],
  tasks: {
    todo:  ["مهمة جديدة", "مراجعة الخطة"],
    doing: ["تقسيم الأدوار"],
    done:  ["تجهيز المكتب", "تسجيل الدخول"]
  }
};
