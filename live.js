// Live layer: realtime team chat + statuses via Firebase Realtime Database (Spark free plan).
(function () {
  var DB_URL = "https://felo-ai-office-default-rtdb.firebaseio.com";
  var WRITE_KEY = "fk-f7eaeeff677ab55a64d7e4490f612a1e";
  var COLORS = {};
  (window.COMPANY ? COMPANY.team : []).forEach(function (m) { COLORS[m.id] = m.color; COLORS[m.name] = m.color; });
  function whoColor(who) {
    var w = (who || "").toLowerCase();
    for (var k in COLORS) if (w.indexOf(k.toLowerCase()) !== -1) return COLORS[k];
    return "#8892a8";
  }
  function esc(s) { var d = document.createElement("div"); d.textContent = s; return d.innerHTML; }
  function fmtTime(ts) {
    try { return new Date(ts).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; }
  }

  // ----- UI skeleton -----
  var btn = document.createElement("button");
  btn.id = "chatBtn"; btn.className = "btn"; btn.textContent = "💬 شات الفريق";
  btn.style.cssText = "position:fixed;bottom:max(12px,env(safe-area-inset-bottom));inset-inline-start:14px;z-index:8;pointer-events:auto";
  document.body.appendChild(btn);

  var box = document.createElement("div");
  box.id = "chatBox";
  box.innerHTML =
    '<div class="cb-head"><b>شات الفريق (عرض مباشر)</b><span class="live-dot"></span><button class="cb-x" id="cbX">×</button></div>' +
    '<div class="cb-job" id="cbJob"></div>' +
    '<div class="cb-roster" id="cbRoster"></div>' +
    '<div class="cb-log" id="cbLog"></div>' +
    '<div class="cb-chips" id="cbChips"><button data-m="">الكل</button><button data-m="@muse ">Muse</button><button data-m="@chatgpt ">ChatGPT</button><button data-m="@gemini ">Gemini</button><button data-m="@claude ">Claude</button></div>' +
    '<div class="cb-input"><input id="cbText" maxlength="900" placeholder="اكتب للفريق، أو @claude @gemini @chatgpt @muse…"><button id="cbSend">ابعت</button></div>' +
    '<div class="cb-note">جيمي هي القائدة: بتوزّع المهمة وبتشغّل Muse وChatGPT وGemini وClaude الحقيقيين وبتحدّث هنا الحالة والوقت المتبقي والنتيجة.</div>';
  document.body.appendChild(box);

  var css = document.createElement("style");
  css.textContent =
    "#chatBox{position:fixed;bottom:64px;inset-inline-start:14px;width:min(360px,calc(100vw - 28px));max-height:min(70vh,560px);display:none;flex-direction:column;background:rgba(255,255,255,.97);border-radius:18px;box-shadow:0 12px 40px rgba(0,0,0,.35);z-index:8;overflow:hidden;font-size:13.5px}" +
    "#chatBox.open{display:flex}" +
    ".cb-head{display:flex;align-items:center;gap:8px;background:#141a2c;color:#fff;padding:10px 14px;font-size:14px}" +
    ".cb-head b{flex:1}" +
    ".live-dot{width:9px;height:9px;border-radius:50%;background:#2ee06f;box-shadow:0 0 8px #2ee06f;animation:pulse 1.6s infinite}" +
    "@keyframes pulse{50%{opacity:.35}}" +
    ".cb-x{border:0;background:none;color:#fff;font-size:22px;cursor:pointer;line-height:1}" +
    ".cb-roster{display:flex;flex-wrap:wrap;gap:6px;padding:8px 10px;background:#f0f2f8;border-bottom:1px solid #e3e6ef}" +
    ".cb-m{display:flex;align-items:center;gap:5px;background:#fff;border-radius:999px;padding:4px 9px;font-size:11.5px;box-shadow:0 1px 4px rgba(0,0,0,.08)}" +
    ".cb-m i{width:8px;height:8px;border-radius:50%}" +
    ".cb-m small{color:#667}" +
    ".cb-log{flex:1;overflow-y:auto;padding:10px 12px;display:flex;flex-direction:column;gap:7px;min-height:140px}" +
    ".cb-line{background:#f4f6fb;border-radius:12px;padding:7px 10px;line-height:1.55}" +
    ".cb-line .who{font-weight:700;font-size:12px}" +
    ".cb-line .t{color:#99a;font-size:10.5px;margin-inline-start:6px}" +
    ".cb-input,.cb-chips{display:none!important}" +
    ".cb-job{padding:8px 12px;background:#fff8e6;border-bottom:1px solid #f0e2b8;font-size:12.5px;display:none}.cb-job b{font-size:13px}.cb-job .bar{height:6px;border-radius:4px;background:#eee3c3;margin-top:6px;overflow:hidden}.cb-job .bar i{display:block;height:100%;background:#f2b632;transition:width .4s}.cb-job .cd{float:inline-end;font-weight:700;direction:ltr}" +
    ".cb-chips{display:flex;gap:6px;padding:6px 10px 0;background:#fff;flex-wrap:wrap}.cb-chips button{border:1px solid #d8dce8;background:#f4f6fb;border-radius:999px;padding:3px 10px;font:600 11.5px inherit;font-family:inherit;cursor:pointer}" +
    ".cb-input{display:flex;gap:6px;padding:9px 10px;border-top:1px solid #e3e6ef;background:#fff}" +
    ".cb-input input{flex:1;border:1.5px solid #d8dce8;border-radius:10px;padding:8px 10px;font:inherit;font-family:inherit}" +
    ".cb-input button{border:0;background:#a259ff;color:#fff;border-radius:10px;padding:8px 14px;font:700 13px inherit;font-family:inherit;cursor:pointer}" +
    ".cb-note{padding:6px 12px 9px;font-size:10.5px;color:#889;background:#fff}" +
    "@media(max-width:600px){#chatBox{inset-inline:8px;width:auto;bottom:60px;max-height:62vh}}";
  css.textContent += "#bigCd{display:none!important;position:fixed;top:max(10px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:9;pointer-events:none;display:none;background:rgba(20,26,44,.88);color:#ffd34d;border:2px solid #ffd34d;border-radius:18px;padding:6px 22px;font:800 clamp(30px,8vw,56px)/1.1 monospace;text-align:center;box-shadow:0 6px 24px rgba(0,0,0,.35)}#bigCd small{display:block;font:600 12px/1.4 sans-serif;color:#fff;max-width:70vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#bigCd.ok{color:#2ee06f;border-color:#2ee06f}#bigCd.zero{color:#ff5a5a;border-color:#ff5a5a}.tcd{display:none;font:800 20px/1.2 monospace;color:#ffd34d;background:rgba(20,26,44,.9);border-radius:10px;padding:2px 8px;margin-top:3px;text-align:center}.tcd.on{display:none}.tcd.ok{color:#2ee06f}.tcd.zero{color:#ff5a5a}";
  document.head.appendChild(css);

  btn.addEventListener("click", function () { box.classList.toggle("open"); var l = box.querySelector("#cbLog"); setTimeout(function () { l.scrollTop = l.scrollHeight; }, 50); });
  box.querySelector("#cbX").addEventListener("click", function () { box.classList.remove("open"); });

  // ----- Firebase -----
  if (!window.firebase) { console.warn("firebase sdk missing"); return; }
  firebase.initializeApp({ databaseURL: DB_URL });
  var db = firebase.database();
  var log = box.querySelector("#cbLog");
  var roster = box.querySelector("#cbRoster");

  db.ref("chat").orderByChild("ts").limitToLast(40).on("value", function (snap) {
    var rows = [];
    snap.forEach(function (c) { var v = c.val(); if (v && String(v.who || "")[0] !== "_") rows.push(v); });
    rows.sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); });
    log.innerHTML = rows.map(function (m) {
      return '<div class="cb-line"><span class="who" style="color:' + whoColor(m.who) + '">' + esc(m.who || "؟") + '</span><span class="t">' + fmtTime(m.ts) + '</span><br>' + esc(m.text || "") + '</div>';
    }).join("") || '<div class="cb-line">لسه مفيش كلام. ابعت أول مهمة 👇</div>';
    log.scrollTop = log.scrollHeight;
  });

  var lastAsg = null, lastJob = null; window.__office = function () { return { job: lastJob, asg: lastAsg }; };
  function fmtRem(ms) { if (ms < 0) ms = 0; var t = Math.round(ms / 1000), m = Math.floor(t / 60), x = t % 60; return (m < 10 ? "0" : "") + m + ":" + (x < 10 ? "0" : "") + x; }
  function renderRoster(asg) {
    lastAsg = asg; var now = Date.now();
    roster.innerHTML = COMPANY.team.map(function (m) {
      var a = asg && asg[m.id];
      var mv = (window.__agentLabel ? window.__agentLabel(m.id) : "");
      var st = mv ? mv : (a ? (a.state === "working" ? "🟠 " + a.text : "🟢 " + a.text) : "⚪ " + m.status);
      if (a && a.state === "working" && a.eta && a.eta > now) st += " • " + fmtRem(a.eta - now);
      return '<div class="cb-m"><i style="background:' + m.color + '"></i><b>' + m.name + '</b> <small>' + esc(st) + '</small></div>';
    }).join("");
    var tags = document.querySelectorAll("#tags .tag");
    COMPANY.team.forEach(function (m, i) {
      var sm = tags[i] && tags[i].querySelector("small");
      if (sm) { var a = asg && asg[m.id]; var mv = (window.__agentLabel ? window.__agentLabel(m.id) : ""); sm.textContent = mv ? mv : (a ? a.text : m.status); }
      if (tags[i]) {
        var b = tags[i].querySelector(".tcd");
        if (!b) { b = document.createElement("div"); b.className = "tcd"; tags[i].appendChild(b); }
        var aa = asg && asg[m.id];
        if (aa && aa.state === "working" && aa.eta) { var r = aa.eta - now; b.className = "tcd on" + (r <= 0 ? " zero" : ""); b.textContent = r > 0 ? "⏱ " + fmtRem(r) : "⏱ 00:00"; }
        else if (aa && aa.state === "done") { b.className = "tcd on ok"; b.textContent = "✅"; }
        else { b.className = "tcd"; b.textContent = ""; }
      }
    });
  }
  var jobEl = box.querySelector("#cbJob");
  var big = document.createElement("div"); big.id = "bigCd"; document.body.appendChild(big);
  function bigTimer(j) {
    if (!j || !j.title) { big.style.display = "none"; return; }
    var now = Date.now(), r = (j.eta || 0) - now;
    big.style.display = "block";
    if (j.state === "done") { big.className = "ok"; big.innerHTML = "<small>" + esc(j.title) + "</small>✅ خلصت"; }
    else { big.className = r <= 0 ? "zero" : ""; big.innerHTML = "<small>" + esc(j.title) + "</small>⏱ " + fmtRem(r); }
  }
  function renderJob() {
    var j = lastJob;
    if (!j || !j.title) { jobEl.style.display = "none"; bigTimer(null); return; }
    jobEl.style.display = "block";
    bigTimer(j);
    var now = Date.now(), cd = "";
    if (j.state === "working") cd = j.eta && j.eta > now ? "⏱ " + fmtRem(j.eta - now) : "⏱ قربت تخلص";
    else if (j.state === "done") cd = "✅ خلصت";
    var pct = j.total ? Math.round(100 * (j.done || 0) / j.total) : (j.state === "done" ? 100 : 0);
    jobEl.innerHTML = '<span class="cd">' + cd + '</span><b>المهمة:</b> ' + esc(j.title) + '<div class="bar"><i style="width:' + pct + '%"></i></div>';
  }
  db.ref("meta/job").on("value", function (s) { lastJob = s.val(); renderJob(); });
  setInterval(function () { renderJob(); if (lastAsg) renderRoster(lastAsg); }, 1000);
  db.ref("assignments").on("value", function (s) { renderRoster(s.val()); });
  renderRoster(null);

  // ----- submit a task -----
  var sending = false;
  function send() {
    var inp = box.querySelector("#cbText");
    var text = inp.value.trim();
    if (!text || sending) return;
    sending = true;
    var ts = Date.now();
    var done = function () { sending = false; };
    db.ref("queue").push().set({ text: text, ts: ts, status: "new", k: WRITE_KEY })
      .then(function () { return db.ref("chat").push().set({ who: "فيلو", text: text, ts: ts, k: WRITE_KEY }); })
      .then(function () { return db.ref("signal").set({ n: ts, ts: ts, k: WRITE_KEY }); })
      .then(function () { inp.value = ""; done(); })
      .catch(function (e) { alert("حصلت مشكلة في الإرسال: " + e.message); done(); });
  }
  box.querySelector("#cbChips").addEventListener("click", function (e) {
    var m = e.target && e.target.getAttribute && e.target.getAttribute("data-m");
    if (m === null || m === undefined) return;
    var inp = box.querySelector("#cbText");
    inp.value = m + inp.value.replace(/^@\w+\s*/, ""); inp.focus();
  });
  box.querySelector("#cbSend").addEventListener("click", send);
  box.querySelector("#cbText").addEventListener("keydown", function (e) { if (e.key === "Enter") send(); });
})();
