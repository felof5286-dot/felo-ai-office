/* Tazkara core logic. Shared by the Node server (file DB) and the browser demo mode (localStorage DB). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TazkaraCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const HOLD_MS = 10 * 60 * 1000;
  // FIX: a chain of renewed holds can never live longer than this (stops one user locking seats forever).
  const MAX_HOLD_LIFETIME_MS = 3 * HOLD_MS;
  // FIX: upper bound for any ticket price (stops Infinity / absurd values from createEvent).
  const MAX_PRICE = 100000;
  const err = (m, code) => { const e = new Error(m); e.code = code || 400; return e; };
  const rowLabel = i => String.fromCharCode(65 + i);
  // FIX: clamp prices to a finite range, max 2 decimals. NaN -> 0, Infinity -> MAX_PRICE.
  const clampPrice = v => { v = +v; if (isNaN(v)) return 0; return Math.min(MAX_PRICE, Math.max(0, Math.round(v * 100) / 100)); };

  function luhn(num) {
    let s = 0, alt = false;
    for (let i = num.length - 1; i >= 0; i--) {
      let d = +num[i]; if (alt) { d *= 2; if (d > 9) d -= 9; } s += d; alt = !alt;
    }
    return num.length >= 13 && s % 10 === 0;
  }

  /* env: { db, save(), hash(pw,salt)->Promise<string>, sign(str)->Promise<string>, uid(), now() } */
  function create(env) {
    const db = env.db;
    for (const k of ['users', 'events', 'tickets', 'holds', 'orders']) db[k] = db[k] || [];
    const now = () => (env.now ? env.now() : Date.now());
    const cleanHolds = () => { db.holds = db.holds.filter(h => h.expires > now()); };

    function pubUser(u) { return u && { id: u.id, name: u.name, email: u.email }; }
    async function makeToken(uid) {
      const body = uid + '.' + (now() + 7 * 864e5);
      return body + '.' + await env.sign('tok:' + body);
    }
    async function auth(token) {
      if (!token) throw err('سجّل الدخول الأول', 401);
      const [uid, exp, sig] = String(token).split('.');
      if (!sig || +exp < now() || sig !== await env.sign('tok:' + uid + '.' + exp)) throw err('الجلسة انتهت، سجّل دخول تاني', 401);
      const u = db.users.find(x => x.id === uid);
      if (!u) throw err('المستخدم مش موجود', 401);
      return u;
    }
    function seatMap(ev) {
      cleanHolds();
      const sold = new Set(db.tickets.filter(t => t.eventId === ev.id && t.status !== 'cancelled').map(t => t.seat));
      const held = new Set(db.holds.filter(h => h.eventId === ev.id).flatMap(h => h.seats));
      return { sold: [...sold], held: [...held] };
    }
    function evView(ev, withMap) {
      const sold = db.tickets.filter(t => t.eventId === ev.id && t.status !== 'cancelled').length;
      const out = Object.assign({}, ev, { total: ev.rows * ev.cols, soldCount: sold });
      if (withMap) out.map = seatMap(ev);
      return out;
    }
    function priceOf(ev, seat) {
      const r = String(seat).charCodeAt(0) - 65;
      // FIX: clamp the price on the way out too, so old/odd stored values can't produce NaN/Infinity totals.
      return clampPrice(r < ev.vipRows ? ev.vipPrice : ev.price);
    }
    // FIX: strict seat normalizer. Accepts the canonical label string ("A1", no leading zeros, so "A01"
    // can no longer bypass the sold/held check) or an integer pair [row, col] with row 0-based and col 1-based.
    // Returns the canonical label, or null if it is not a real seat of this event.
    function normSeat(ev, s) {
      let r, c;
      if (typeof s === 'string') {
        const m = /^([A-Z])([1-9]\d?)$/.exec(s);
        if (!m) return null;
        r = m[1].charCodeAt(0) - 65; c = +m[2];
      } else if (Array.isArray(s) && s.length === 2 && Number.isInteger(s[0]) && Number.isInteger(s[1])) {
        r = s[0]; c = s[1];
      } else return null;
      if (r < 0 || r >= ev.rows || r > 25 || c < 1 || c > ev.cols) return null;
      return rowLabel(r) + c;
    }
    function validSeat(ev, seat) { return normSeat(ev, seat) !== null; }

    const api = {
      async register({ name, email, password }) {
        name = String(name || '').trim(); email = String(email || '').trim().toLowerCase();
        if (name.length < 2) throw err('اكتب اسمك');
        if (!/^\S+@\S+\.\S+$/.test(email)) throw err('الإيميل مش صحيح');
        if (String(password || '').length < 6) throw err('الباسورد لازم 6 حروف على الأقل');
        if (db.users.some(u => u.email === email)) throw err('الإيميل ده مسجّل قبل كده', 409);
        const salt = env.uid();
        const u = { id: env.uid(), name, email, salt, pw: await env.hash(password, salt), created: now() };
        db.users.push(u); await env.save();
        return { token: await makeToken(u.id), user: pubUser(u) };
      },
      async login({ email, password }) {
        email = String(email || '').trim().toLowerCase();
        const u = db.users.find(x => x.email === email);
        if (!u || u.pw !== await env.hash(String(password || ''), u.salt)) throw err('الإيميل أو الباسورد غلط', 401);
        return { token: await makeToken(u.id), user: pubUser(u) };
      },
      async me(_a, token) { return { user: pubUser(await auth(token)) }; },
      async listEvents({ q } = {}) {
        let list = db.events.filter(e => e.status !== 'cancelled');
        if (q) list = list.filter(e => (e.title + e.venue + e.city + e.category).includes(q));
        return { events: list.sort((a, b) => a.date - b.date).map(e => evView(e)) };
      },
      async getEvent({ id }) {
        const ev = db.events.find(e => e.id === id); if (!ev) throw err('الفعالية مش موجودة', 404);
        return { event: evView(ev, true) };
      },
      async createEvent(a, token) {
        const u = await auth(token);
        const ev = {
          id: env.uid(), organizerId: u.id, title: String(a.title || '').trim(), description: String(a.description || '').trim(),
          category: String(a.category || 'عام').trim(), venue: String(a.venue || '').trim(), city: String(a.city || '').trim(),
          date: +new Date(a.date), rows: Math.min(26, Math.max(1, +a.rows || 8)), cols: Math.min(30, Math.max(1, +a.cols || 12)),
          // FIX: prices are clamped to [0, MAX_PRICE] with 2 decimals (was Math.max(0, ...) only, so 1e999 became Infinity).
          vipRows: Math.max(0, +a.vipRows || 0), price: clampPrice(+a.price || 0), vipPrice: clampPrice(+a.vipPrice || +a.price || 0),
          image: a.image || '', status: 'open', created: now()
        };
        if (ev.title.length < 3) throw err('اسم الفعالية قصير');
        if (!ev.venue) throw err('اكتب المكان');
        if (!ev.date || isNaN(ev.date)) throw err('التاريخ مش صحيح');
        db.events.push(ev); await env.save();
        return { event: evView(ev) };
      },
      async cancelEvent({ id }, token) {
        const u = await auth(token); const ev = db.events.find(e => e.id === id);
        if (!ev) throw err('الفعالية مش موجودة', 404);
        if (ev.organizerId !== u.id) throw err('مش بتاعتك', 403);
        ev.status = 'cancelled'; db.tickets.filter(t => t.eventId === id).forEach(t => { t.status = 'cancelled'; });
        await env.save(); return { ok: true };
      },
      async myEvents(_a, token) {
        const u = await auth(token);
        return { events: db.events.filter(e => e.organizerId === u.id).map(e => evView(e)) };
      },
      async attendees({ eventId }, token) {
        const u = await auth(token); const ev = db.events.find(e => e.id === eventId);
        if (!ev) throw err('الفعالية مش موجودة', 404);
        if (ev.organizerId !== u.id) throw err('مش بتاعتك', 403);
        const rows = db.tickets.filter(t => t.eventId === eventId && t.status !== 'cancelled').map(t => ({
          code: t.code, seat: t.seat, holder: (db.users.find(x => x.id === t.userId) || {}).name || '-', checkedIn: !!t.checkedIn, checkedInAt: t.checkedInAt || null
        }));
        return { attendees: rows, checked: rows.filter(r => r.checkedIn).length, total: rows.length };
      },
      /* Reserve seats for 10 minutes so two people can't pay for the same one. */
      async holdSeats({ eventId, seats }, token) {
        const u = await auth(token); cleanHolds();
        const ev = db.events.find(e => e.id === eventId && e.status !== 'cancelled'); if (!ev) throw err('الفعالية مش موجودة', 404);
        if (ev.date < now()) throw err('الفعالية خلصت');
        // FIX: seats must be an array; each seat is strictly validated and normalized to a canonical label
        // (rejects non-strings/objects, NaN, non-integers, out-of-range, leading zeros like "A01"); duplicates are rejected, not silently merged.
        if (!Array.isArray(seats) || !seats.length) throw err('اختار مقعد');
        if (seats.length > 8) throw err('أقصى حد 8 مقاعد في الحجز الواحد');
        const labels = [], seen = new Set();
        for (const s of seats) {
          const l = normSeat(ev, s);
          if (l === null) throw err('مقعد غير صحيح');
          if (seen.has(l)) throw err('مقعد مكرر: ' + l);
          seen.add(l); labels.push(l);
        }
        // FIX: conflict check happens BEFORE touching my old hold (a failed retry no longer loses it).
        // My own old hold on this event is ignored for conflicts so I can re-select the same seats.
        const mine = db.holds.filter(h => h.userId === u.id && h.eventId === eventId);
        const sold = new Set(db.tickets.filter(t => t.eventId === ev.id && t.status !== 'cancelled').map(t => t.seat));
        const heldByOthers = new Set(db.holds.filter(h => h.eventId === eventId && h.userId !== u.id).flatMap(h => h.seats));
        for (const l of labels) if (sold.has(l) || heldByOthers.has(l)) throw err('المقعد ' + l + ' اتحجز قبل كده، اختار غيره', 409);
        // FIX: cap hold renewal. The chain keeps the original start time (born); total lifetime <= MAX_HOLD_LIFETIME_MS.
        const t0 = now();
        const born = mine.length ? Math.min(...mine.map(h => h.born || (h.expires - HOLD_MS))) : t0;
        if (t0 - born >= MAX_HOLD_LIFETIME_MS) throw err('خلّصت مرات تجديد الحجز، استنى شوية وجرّب تاني', 429);
        const hold = { id: env.uid(), userId: u.id, eventId, seats: labels, born, expires: Math.min(t0 + HOLD_MS, born + MAX_HOLD_LIFETIME_MS) };
        // FIX: replace old hold and add the new one in the same synchronous step, after all checks passed.
        db.holds = db.holds.filter(h => !(h.userId === u.id && h.eventId === eventId));
        db.holds.push(hold); await env.save();
        const total = labels.reduce((s, x) => s + priceOf(ev, x), 0);
        return { hold: { id: hold.id, seats: labels, expires: hold.expires, total } };
      },
      async releaseHold({ holdId }, token) {
        const u = await auth(token);
        db.holds = db.holds.filter(h => !(h.id === holdId && h.userId === u.id)); await env.save(); return { ok: true };
      },
      /* Test payment gateway: Luhn check, only last4 stored. 4242... succeeds, 4000 0000 0000 0002 is declined. */
      async checkout({ holdId, card }, token) {
        const u = await auth(token); cleanHolds();
        const hold = db.holds.find(h => h.id === holdId && h.userId === u.id);
        if (!hold) throw err('وقت الحجز خلص (10 دقايق). اختار المقاعد تاني', 410);
        const ev = db.events.find(e => e.id === hold.eventId);
        // FIX: reject a missing, cancelled or past event (was a TypeError / valid tickets for a dead event).
        if (!ev || ev.status === 'cancelled' || ev.date < now()) throw err('الفعالية مش متاحة', 409);
        const num = String((card && card.number) || '').replace(/\s+/g, '');
        const exp = /^(\d{2})\s*\/\s*(\d{2})$/.exec((card && card.exp) || '');
        if (!/^\d{13,19}$/.test(num) || !luhn(num)) throw err('رقم الكارت غلط');
        if (!exp || +exp[1] < 1 || +exp[1] > 12) throw err('تاريخ الانتهاء غلط (MM/YY)');
        const ey = 2000 + +exp[2], d = new Date(now());
        if (ey < d.getFullYear() || (ey === d.getFullYear() && +exp[1] < d.getMonth() + 1)) throw err('الكارت منتهي');
        if (!/^\d{3,4}$/.test((card && card.cvc) || '')) throw err('الـ CVC غلط');
        const total = hold.seats.reduce((s, x) => s + priceOf(ev, x), 0);
        const order = { id: env.uid(), userId: u.id, eventId: ev.id, total, currency: 'EGP', last4: num.slice(-4), gateway: 'test', created: now(), status: 'failed' };
        if (num === '4000000000000002') {
          db.orders.push(order); await env.save(); throw err('الكارت اترفض من البنك (كارت تجريبي للرفض)', 402);
        }
        // FIX: do ALL async work (signing) first, with no state changes yet.
        const seats = hold.seats.slice();
        const ids = seats.map(() => env.uid());
        const sigs = await Promise.all(seats.map((seat, i) => env.sign('tkt:' + ev.id + ':' + seat + ':' + ids[i])));
        // FIX: from here to the end of the ticket insert there is NO await. Re-check hold (exists, owned, unexpired)
        // and event state, consume the hold, then push tickets and order, so a double submit finds no hold (410).
        cleanHolds();
        const hold2 = db.holds.find(h => h.id === holdId && h.userId === u.id);
        if (!hold2) throw err('وقت الحجز خلص (10 دقايق). اختار المقاعد تاني', 410);
        const ev2 = db.events.find(e => e.id === hold2.eventId);
        if (!ev2 || ev2.status === 'cancelled' || ev2.date < now()) throw err('الفعالية مش متاحة', 409);
        // final seat check inside the same synchronous step
        const taken = new Set(db.tickets.filter(t => t.eventId === ev2.id && t.status !== 'cancelled').map(t => t.seat));
        if (seats.some(s => taken.has(s))) throw err('مقعد اتباع في اللحظة دي', 409);
        db.holds = db.holds.filter(h => h.id !== hold2.id); // FIX: consume the hold before anything else is inserted
        order.status = 'paid';
        const tickets = [];
        seats.forEach((seat, i) => {
          const id = ids[i];
          const code = id + '-' + sigs[i].slice(0, 12);
          const t = { id, code, eventId: ev2.id, userId: u.id, orderId: order.id, seat, price: priceOf(ev2, seat), status: 'valid', checkedIn: false, created: now() };
          db.tickets.push(t); tickets.push(t);
        });
        db.orders.push(order);
        await env.save();
        return { order: { id: order.id, total, last4: order.last4, status: order.status }, tickets: tickets.map(t => Object.assign({}, t, { eventTitle: ev2.title })) };
      },
      async myTickets(_a, token) {
        const u = await auth(token);
        return {
          tickets: db.tickets.filter(t => t.userId === u.id).sort((a, b) => b.created - a.created).map(t => {
            const ev = db.events.find(e => e.id === t.eventId) || {};
            return Object.assign({}, t, { eventTitle: ev.title, venue: ev.venue, city: ev.city, date: ev.date });
          })
        };
      },
      async refund({ ticketId }, token) {
        const u = await auth(token); const t = db.tickets.find(x => x.id === ticketId && x.userId === u.id);
        if (!t) throw err('التذكرة مش موجودة', 404);
        if (t.checkedIn) throw err('التذكرة اتستخدمت');
        const ev = db.events.find(e => e.id === t.eventId);
        if (ev && ev.date - now() < 864e5) throw err('الإلغاء متاح لحد 24 ساعة قبل الفعالية');
        t.status = 'cancelled'; await env.save(); return { ok: true };
      },
      /* Gate scanning: only the organizer of the event can check a ticket in; each ticket works once. */
      async checkin({ code }, token) {
        const u = await auth(token);
        const t = db.tickets.find(x => x.code === String(code || '').trim());
        if (!t) throw err('تذكرة مش صحيحة', 404);
        const ev = db.events.find(e => e.id === t.eventId);
        if (!ev || ev.organizerId !== u.id) throw err('التذكرة دي مش لفعالية بتاعتك', 403);
        const holder = (db.users.find(x => x.id === t.userId) || {}).name || '-';
        if (t.status === 'cancelled') throw err('التذكرة دي ملغية', 409);
        if (t.checkedIn) throw err('التذكرة دي اتستخدمت قبل كده (' + new Date(t.checkedInAt).toLocaleTimeString('ar-EG') + ')', 409);
        t.checkedIn = true; t.checkedInAt = now(); await env.save();
        return { ok: true, seat: t.seat, holder, eventTitle: ev.title };
      }
    };
    return { api, rowLabel, priceOf };
  }

  function seed(db, uid) {
    if (db.events.length) return;
    const demo = { id: uid(), name: 'منظّم تجريبي', email: 'demo@tazkara.app', salt: 'demo', pw: null, created: Date.now(), demo: true };
    db.users.push(demo);
    const d = n => Date.now() + n * 864e5;
    const E = (title, category, venue, city, days, rows, cols, vipRows, price, vipPrice, description) => db.events.push({
      id: uid(), organizerId: demo.id, title, category, venue, city, date: d(days), rows, cols, vipRows, price, vipPrice, description, image: '', status: 'open', created: Date.now()
    });
    E('حفلة عمرو دياب', 'حفلات', 'دار الأوبرا المصرية', 'القاهرة', 12, 10, 14, 3, 600, 1500, 'ليلة غنائية كاملة مع أشهر أغاني الهضبة، مقاعد VIP في الصفوف الأولى.');
    E('مؤتمر المطورين العرب', 'تقنية', 'مركز المنصورة للمؤتمرات', 'المنصورة', 20, 8, 12, 2, 250, 500, 'يوم كامل من الجلسات عن الويب والذكاء الاصطناعي والـ Backend مع ورش عملية.');
    E('الأهلي × الزمالك', 'رياضة', 'ستاد القاهرة الدولي', 'القاهرة', 6, 12, 16, 4, 300, 800, 'قمة الكرة المصرية، اوعى تفوتها.');
    E('ليلة ستاند أب كوميدي', 'كوميديا', 'ساقية الصاوي', 'الجيزة', 9, 6, 10, 1, 180, 350, 'أمسية ضحك مع أفضل كوميديانات الستاند أب.');
    E('معرض الكتاب: ندوة وتوقيع', 'ثقافة', 'مركز مصر للمعارض', 'القاهرة الجديدة', 15, 7, 10, 0, 100, 100, 'لقاء مع الكتّاب وتوقيع الإصدارات الجديدة.');
    E('مهرجان السينما المفتوحة', 'سينما', 'حديقة الأزهر', 'القاهرة', 28, 9, 14, 2, 150, 300, 'عرض أفلام تحت النجوم مع موسيقى حية.');
  }

  return { create, seed, luhn, HOLD_MS };
});
