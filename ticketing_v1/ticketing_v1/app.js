(function () {
  const $ = s => document.querySelector(s), app = $('#app');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => Number(n).toLocaleString('ar-EG') + ' ج.م';
  const fdate = t => new Date(t).toLocaleString('ar-EG', { dateStyle: 'full', timeStyle: 'short' });
  const ICON = { 'حفلات': '🎤', 'تقنية': '💻', 'رياضة': '⚽', 'كوميديا': '😂', 'ثقافة': '📚', 'سينما': '🎬' };
  const GRAD = ['#6d28d9,#db2777', '#0e7490,#6d28d9', '#15803d,#0e7490', '#b45309,#be123c', '#4338ca,#0f766e', '#be185d,#7c3aed'];
  let token = localStorage.getItem('tz_token') || '', user = JSON.parse(localStorage.getItem('tz_user') || 'null');
  let mode = 'server', local = null;

  function toast(m, t) { const e = $('#toast'); e.textContent = m; e.className = 'show ' + (t || ''); clearTimeout(toast.t); toast.t = setTimeout(() => e.className = '', 3200); }

  // ---------- API layer: real Node server if reachable, otherwise browser demo mode (same core logic) ----------
  async function sha(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
  async function initLocal() {
    const KEY = 'tz_demo_db';
    const db = JSON.parse(localStorage.getItem(KEY) || 'null') || { users: [], events: [], tickets: [], holds: [], orders: [] };
    const uid = () => [...crypto.getRandomValues(new Uint8Array(8))].map(x => x.toString(16).padStart(2, '0')).join('');
    const env = { db, uid, save: async () => localStorage.setItem(KEY, JSON.stringify(db)), hash: (p, s) => sha('pw:' + s + p), sign: s => sha('demo-secret:' + s) };
    if (!db.events.length) { TazkaraCore.seed(db, uid); const d = db.users.find(u => u.demo); d.pw = await env.hash('demo1234', d.salt); await env.save(); }
    local = TazkaraCore.create(env).api;
  }
  async function call(fn, body) {
    if (mode === 'server') {
      const r = await fetch('/api/' + fn, { method: 'POST', headers: { authorization: 'Bearer ' + token }, body: JSON.stringify(body || {}) });
      const j = await r.json(); if (!r.ok) { const e = new Error(j.error || 'خطأ'); e.code = r.status; throw e; } return j;
    }
    return local[fn](body || {}, token);
  }
  async function guard(fn, body) {
    try { return await call(fn, body); } catch (e) {
      if (e.code === 401) { setUser('', null); location.hash = '#/login'; }
      toast(e.message, 'bad'); throw e;
    }
  }
  function setUser(t, u) { token = t; user = u; localStorage.setItem('tz_token', t); localStorage.setItem('tz_user', JSON.stringify(u)); nav(); }

  function nav() {
    $('#nav').innerHTML = '<a href="#/">الفعاليات</a>' + (user
      ? '<a href="#/tickets">تذاكري</a><a href="#/dash">لوحة المنظّم</a><a href="#/scan">فحص التذاكر</a><button id="lo">خروج (' + esc(user.name) + ')</button>'
      : '<a href="#/login">دخول / تسجيل</a>');
    const lo = $('#lo'); if (lo) lo.onclick = () => { setUser('', null); location.hash = '#/'; };
  }
  function cover(ev, i) { return '<div class="cover" style="background:linear-gradient(135deg,' + GRAD[(i || 0) % GRAD.length] + ')">' + (ICON[ev.category] || '🎟️') + '</div>'; }
  function qr(text, size) { const q = qrcode(0, 'M'); q.addData(text); q.make(); return '<div class="qr">' + q.createSvgTag({ cellSize: size || 4, margin: 0, scalable: false }) + '</div>'; }

  // ---------- views ----------
  async function home() {
    app.innerHTML = '<h1>الفعاليات القادمة</h1><input id="q" placeholder="ابحث باسم الفعالية أو المكان أو المدينة...">' + '<div class="grid" id="g">جاري التحميل...</div>';
    const draw = async () => {
      const { events } = await call('listEvents', { q: $('#q').value.trim() });
      $('#g').innerHTML = events.map((e, i) => '<div class="card ev" data-id="' + e.id + '">' + cover(e, i) +
        '<div><span class="tag">' + esc(e.category) + '</span></div><h2>' + esc(e.title) + '</h2><div class="mut">📍 ' + esc(e.venue) + '، ' + esc(e.city) + '</div><div class="mut">🗓 ' + fdate(e.date) + '</div>' +
        '<div class="price">من ' + money(e.price) + '</div><div class="mut">' + (e.total - e.soldCount) + ' مقعد متاح</div></div>').join('') || '<p class="mut">مفيش فعاليات.</p>';
      document.querySelectorAll('.ev').forEach(c => c.onclick = () => location.hash = '#/event/' + c.dataset.id);
    };
    $('#q').oninput = draw; draw();
  }

  async function eventPage(id) {
    const { event: ev } = await guard('getEvent', { id });
    const sel = new Set();
    const unavailable = new Set([...ev.map.sold, ...ev.map.held]), sold = new Set(ev.map.sold);
    let rowsHtml = '';
    for (let r = 0; r < ev.rows; r++) {
      const L = String.fromCharCode(65 + r); let s = '<div class="srow"><span class="rl">' + L + '</span>';
      for (let c = 1; c <= ev.cols; c++) { const k = L + c; s += '<button class="seat ' + (r < ev.vipRows ? 'vip ' : '') + (sold.has(k) ? 'sold' : unavailable.has(k) ? 'held' : '') + '" data-s="' + k + '" ' + (unavailable.has(k) ? 'disabled' : '') + ' title="' + k + '">' + c + '</button>'; }
      rowsHtml += s + '<span class="rl">' + L + '</span></div>';
    }
    app.innerHTML = '<a href="#/" class="mut">← كل الفعاليات</a>' + cover(ev, 0).replace('height:110px', 'height:150px') +
      '<h1>' + esc(ev.title) + '</h1><p>' + esc(ev.description) + '</p><p class="mut">📍 ' + esc(ev.venue) + '، ' + esc(ev.city) + ' &nbsp; 🗓 ' + fdate(ev.date) + '</p>' +
      '<div class="card"><h2>اختار مقاعدك</h2><div class="stage">المسرح / الشاشة</div><div class="seats">' + rowsHtml + '</div>' +
      '<div class="legend"><span><i style="background:#4c3f86"></i>عادي ' + money(ev.price) + '</span>' + (ev.vipRows ? '<span><i style="background:#92620b"></i>VIP ' + money(ev.vipPrice) + '</span>' : '') +
      '<span><i style="background:var(--ok)"></i>مختار</span><span><i style="background:#2a2540"></i>محجوز</span></div></div>' +
      '<div class="bar"><div id="sum" class="mut">لسه ما اخترتش مقاعد</div><button class="p" id="go" disabled>كمّل للدفع</button></div>';
    const price = k => (k.charCodeAt(0) - 65 < ev.vipRows ? ev.vipPrice : ev.price);
    const upd = () => { const t = [...sel].reduce((a, k) => a + price(k), 0); $('#sum').innerHTML = sel.size ? '<b>' + [...sel].join('، ') + '</b> · الإجمالي <span class="price">' + money(t) + '</span>' : 'لسه ما اخترتش مقاعد'; $('#go').disabled = !sel.size; };
    document.querySelectorAll('.seat').forEach(b => b.onclick = () => { const k = b.dataset.s; if (sel.has(k)) { sel.delete(k); b.classList.remove('sel'); } else { if (sel.size >= 8) return toast('أقصى حد 8 مقاعد', 'bad'); sel.add(k); b.classList.add('sel'); } upd(); });
    $('#go').onclick = async () => {
      if (!user) { sessionStorage.setItem('tz_next', location.hash); toast('سجّل الدخول الأول', 'bad'); return location.hash = '#/login'; }
      try { const { hold } = await guard('holdSeats', { eventId: id, seats: [...sel] }); sessionStorage.setItem('tz_hold', JSON.stringify({ hold, title: ev.title, eventId: id })); location.hash = '#/pay'; } catch (e) { if (e.code === 409) eventPage(id); }
    };
  }

  function pay() {
    const h = JSON.parse(sessionStorage.getItem('tz_hold') || 'null'); if (!h) return location.hash = '#/';
    app.innerHTML = '<div class="form card"><h1>الدفع</h1><p><b>' + esc(h.title) + '</b><br>المقاعد: ' + h.hold.seats.join('، ') + '<br>الإجمالي: <span class="price">' + money(h.hold.total) + '</span></p>' +
      '<p class="mut">المقاعد محجوزة ليك <b id="cd"></b> دقيقة.</p>' +
      '<label>رقم الكارت</label><input id="cn" inputmode="numeric" placeholder="4242 4242 4242 4242" autocomplete="off">' +
      '<div class="row"><div><label>الانتهاء (MM/YY)</label><input id="ce" placeholder="12/30"></div><div><label>CVC</label><input id="cc" inputmode="numeric" placeholder="123"></div></div>' +
      '<button class="p" id="pb" style="width:100%">ادفع ' + money(h.hold.total) + '</button>' +
      '<p class="mut">⚠️ بوابة دفع تجريبية: ما بتتسحبش فلوس حقيقية. كارت النجاح 4242 4242 4242 4242، كارت الرفض 4000 0000 0000 0002. بيتخزن آخر 4 أرقام بس.</p></div>';
    const tick = () => { const s = Math.max(0, Math.round((h.hold.expires - Date.now()) / 1000)); const e = $('#cd'); if (e) e.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); if (!s) { clearInterval(iv); toast('الوقت خلص', 'bad'); location.hash = '#/event/' + h.eventId; } };
    const iv = setInterval(() => { if (!$('#cd')) return clearInterval(iv); tick(); }, 1000); tick();
    $('#cn').oninput = e => e.target.value = e.target.value.replace(/\D/g, '').slice(0, 19).replace(/(.{4})/g, '$1 ').trim();
    $('#pb').onclick = async () => {
      $('#pb').disabled = true;
      try { const r = await guard('checkout', { holdId: h.hold.id, card: { number: $('#cn').value, exp: $('#ce').value, cvc: $('#cc').value } }); sessionStorage.removeItem('tz_hold'); toast('تم الدفع ✅', 'good'); location.hash = '#/tickets'; }
      catch (e) { $('#pb').disabled = false; }
    };
  }

  async function tickets() {
    if (!user) return location.hash = '#/login';
    const { tickets: ts } = await guard('myTickets');
    app.innerHTML = '<h1>تذاكري</h1>' + (ts.map(t => '<div class="card ticket" style="margin-bottom:12px">' + qr(t.code, 4) +
      '<div style="flex:1"><h2>' + esc(t.eventTitle) + '</h2><div class="mut">📍 ' + esc(t.venue) + '، ' + esc(t.city) + '<br>🗓 ' + fdate(t.date) + '</div><p>المقعد: <b>' + t.seat + '</b> · ' + money(t.price) + '</p>' +
      '<span class="badge ' + (t.status === 'cancelled' ? 'b-x' : t.checkedIn ? 'b-used' : 'b-ok') + '">' + (t.status === 'cancelled' ? 'ملغية' : t.checkedIn ? 'اتستخدمت' : 'صالحة') + '</span> <span class="mut" style="direction:ltr;display:inline-block">' + esc(t.code) + '</span>' +
      (t.status === 'valid' && !t.checkedIn ? '<br><br><button class="d" data-r="' + t.id + '">إلغاء التذكرة</button>' : '') + '</div></div>').join('') || '<p class="mut">لسه ما حجزتش حاجة. <a href="#/">شوف الفعاليات</a></p>');
    document.querySelectorAll('[data-r]').forEach(b => b.onclick = async () => { if (!confirm('تلغي التذكرة؟')) return; try { await guard('refund', { ticketId: b.dataset.r }); toast('اتلغت', 'good'); tickets(); } catch (e) { } });
  }

  function login() {
    app.innerHTML = '<div class="form card"><h1>دخول / تسجيل</h1><div id="nm"><label>الاسم (للتسجيل بس)</label><input id="n"></div><label>الإيميل</label><input id="e" type="email" dir="ltr"><label>الباسورد</label><input id="p" type="password" dir="ltr">' +
      '<div class="row"><button class="p" id="li">دخول</button><button class="s" id="su">حساب جديد</button></div><p class="mut">حساب تجريبي كمنظّم: demo@tazkara.app / demo1234</p></div>';
    const done = r => { setUser(r.token, r.user); const nx = sessionStorage.getItem('tz_next'); sessionStorage.removeItem('tz_next'); location.hash = nx || '#/'; };
    $('#li').onclick = async () => { try { done(await guard('login', { email: $('#e').value, password: $('#p').value })); } catch (e) { } };
    $('#su').onclick = async () => { try { done(await guard('register', { name: $('#n').value, email: $('#e').value, password: $('#p').value })); } catch (e) { } };
  }

  async function dash() {
    if (!user) return location.hash = '#/login';
    const { events } = await guard('myEvents');
    const dt = new Date(Date.now() + 7 * 864e5); dt.setMinutes(dt.getMinutes() - dt.getTimezoneOffset());
    app.innerHTML = '<h1>لوحة المنظّم</h1><div class="card" style="margin-bottom:16px"><h2>إنشاء فعالية</h2><div class="row"><div><label>الاسم</label><input id="t"></div><div><label>التصنيف</label><select id="cat">' + Object.keys(ICON).map(k => '<option>' + k + '</option>').join('') + '</select></div></div>' +
      '<label>الوصف</label><textarea id="d" rows="2"></textarea><div class="row"><div><label>المكان</label><input id="v"></div><div><label>المدينة</label><input id="ci"></div></div><label>التاريخ والوقت</label><input id="dt" type="datetime-local" value="' + dt.toISOString().slice(0, 16) + '">' +
      '<div class="row"><div><label>عدد الصفوف</label><input id="r" type="number" value="8"></div><div><label>مقاعد الصف</label><input id="c" type="number" value="12"></div><div><label>صفوف VIP</label><input id="vr" type="number" value="2"></div></div>' +
      '<div class="row"><div><label>سعر عادي (ج.م)</label><input id="pr" type="number" value="200"></div><div><label>سعر VIP</label><input id="vp" type="number" value="400"></div></div><button class="p" id="mk">إنشاء</button></div>' +
      '<h2>فعالياتي</h2><div id="mine"></div>';
    $('#mk').onclick = async () => { try { await guard('createEvent', { title: $('#t').value, category: $('#cat').value, description: $('#d').value, venue: $('#v').value, city: $('#ci').value, date: $('#dt').value, rows: $('#r').value, cols: $('#c').value, vipRows: $('#vr').value, price: $('#pr').value, vipPrice: $('#vp').value }); toast('اتعملت ✅', 'good'); dash(); } catch (e) { } };
    $('#mine').innerHTML = events.map(e => '<div class="card" style="margin-bottom:10px"><b>' + esc(e.title) + '</b> ' + (e.status === 'cancelled' ? '<span class="badge b-x">ملغية</span>' : '') + '<div class="mut">' + fdate(e.date) + ' · اتباع ' + e.soldCount + ' من ' + e.total + '</div><br>' +
      '<button class="s" data-a="' + e.id + '">الحضور</button> <a class="s" style="text-decoration:none;display:inline-block;padding:8px 14px;border-radius:10px;border:1px solid var(--line);color:var(--txt)" href="#/event/' + e.id + '">فتح</a> ' + (e.status !== 'cancelled' ? '<button class="d" data-x="' + e.id + '">إلغاء الفعالية</button>' : '') + '<div id="a' + e.id + '"></div></div>').join('') || '<p class="mut">لسه ما عملتش فعاليات.</p>';
    document.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => {
      const r = await guard('attendees', { eventId: b.dataset.a });
      $('#a' + b.dataset.a).innerHTML = '<p>دخلوا ' + r.checked + ' من ' + r.total + '</p><table><tr><th>المقعد</th><th>الاسم</th><th>الحالة</th></tr>' + r.attendees.map(a => '<tr><td>' + a.seat + '</td><td>' + esc(a.holder) + '</td><td>' + (a.checkedIn ? '✅ دخل' : '⏳ لسه') + '</td></tr>').join('') + '</table>';
    });
    document.querySelectorAll('[data-x]').forEach(b => b.onclick = async () => { if (confirm('إلغاء الفعالية وكل تذاكرها؟')) { await guard('cancelEvent', { id: b.dataset.x }); dash(); } });
  }

  function scan() {
    if (!user) return location.hash = '#/login';
    app.innerHTML = '<div class="form card"><h1>فحص التذاكر</h1><p class="mut">اكتب كود التذكرة (أو الصق اللي في الـ QR). بتشتغل بس لفعاليات انت منظّمها، والتذكرة بتتقبل مرة واحدة.</p><input id="code" dir="ltr" placeholder="كود التذكرة"><button class="p" id="ck" style="width:100%">تحقق ودخّل</button>' +
      '<button class="s" id="cam" style="width:100%;margin-top:8px">📷 افتح الكاميرا</button><video id="v" style="width:100%;display:none;border-radius:10px;margin-top:8px" playsinline></video><div id="out"></div></div>';
    const run = async code => { try { const r = await call('checkin', { code }); $('#out').innerHTML = '<div class="res good">✅ دخول مقبول<br>' + esc(r.holder) + ' · مقعد ' + r.seat + '<br>' + esc(r.eventTitle) + '</div>'; } catch (e) { $('#out').innerHTML = '<div class="res bad">❌ ' + esc(e.message) + '</div>'; } };
    $('#ck').onclick = () => run($('#code').value);
    $('#cam').onclick = async () => {
      if (!('BarcodeDetector' in window)) return toast('المتصفح ده مش بيدعم قراءة QR. اكتب الكود.', 'bad');
      const v = $('#v'); v.style.display = 'block'; v.srcObject = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); v.play();
      const bd = new BarcodeDetector({ formats: ['qr_code'] }); let busy = false;
      const loop = async () => { if (!$('#v')) return v.srcObject.getTracks().forEach(t => t.stop()); if (!busy) { busy = true; try { const f = await bd.detect(v); if (f[0]) { await run(f[0].rawValue); await new Promise(r => setTimeout(r, 2500)); } } catch (e) { } busy = false; } requestAnimationFrame(loop); };
      loop();
    };
  }

  async function route() {
    const h = location.hash || '#/', parts = h.slice(2).split('/');
    try {
      if (parts[0] === 'event') await eventPage(parts[1]); else if (parts[0] === 'pay') pay(); else if (parts[0] === 'tickets') await tickets();
      else if (parts[0] === 'login') login(); else if (parts[0] === 'dash') await dash(); else if (parts[0] === 'scan') scan(); else await home();
    } catch (e) { if (!e.code) console.error(e); }
    window.scrollTo(0, 0);
  }
  (async function boot() {
    try { const r = await fetch('/api/listEvents', { method: 'POST', body: '{}' }); if (!r.ok) throw 0; await r.json(); }
    catch (e) { mode = 'demo'; await initLocal(); $('#banner').textContent = 'وضع تجربة: البيانات محفوظة في متصفحك بس (نفس المنطق بتاع السيرفر). السيرفر الحقيقي: node server.js'; }
    nav(); window.addEventListener('hashchange', route); route();
  })();
})();
