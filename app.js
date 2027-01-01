'use strict';
const express = require('express');
const crypto = require('crypto');
const QRCode = require('qrcode');
const { services, shop } = require('./services');

const { emptyDb } = require('./store');

/* ---------- configuration + storage (set by server.js locally, or by the Netlify function) ---------- */
let store, SECRET, db, version;
function configure(opts) { store = opts.store; SECRET = opts.secret; }

async function loadDb() {
  const r = await store.load();
  db = r.db; version = r.version;
  db.users = db.users || []; db.orders = db.orders || [];
  db.settings = db.settings || emptyDb().settings;
  db.settings.advance = db.settings.advance || {};
  db.testimonials = db.testimonials || [];
  if (!db.users.some((u) => u.role === 'admin')) await seedAdmin();
}
async function save() { version = await store.save(db, version); }

/* ---------- helpers ---------- */
const hashPw = (pw) => {
  const salt = crypto.randomBytes(16).toString('hex');
  return salt + ':' + crypto.scryptSync(pw, salt, 64).toString('hex');
};
const checkPw = (pw, stored) => {
  const [salt, hash] = String(stored).split(':');
  const a = Buffer.from(hash, 'hex');
  const b = crypto.scryptSync(pw, salt, 64);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
const sign = (payload) => {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const mac = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return body + '.' + mac;
};
const verify = (token) => {
  if (!token || !token.includes('.')) return null;
  const [body, mac] = token.split('.');
  const good = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  if (mac.length !== good.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(good))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    return p.exp > Date.now() ? p : null;
  } catch { return null; }
};
const DUMMY_PW = hashPw('not-a-real-password');
const uid = () => crypto.randomBytes(8).toString('hex');
const clean = (s, n = 200) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, n);
const normPhone = (p) => String(p || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function orderId() {
  const d = new Date();
  const ymd = String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let r = '';
  for (let i = 0; i < 4; i++) r += letters[crypto.randomInt(letters.length)];
  return `GG-${ymd}-${r}`;
}
const advanceFor = (slug) => {
  const s = services.find((x) => x.slug === slug);
  if (!s) return null;
  const custom = Number(db.settings.advance[slug]);
  return Number.isFinite(custom) && custom > 0 ? custom : s.advance;
};

const phoneOk = (v) => /^[+\d][\d\s-]{7,18}$/.test(v) && v.replace(/\D/g, '').length >= 8;
const shopInfo = () => {
  const s = db.settings.shop || {};
  return {
    name: shop.name, owner: shop.owner,
    phone: s.phone ? s.phone.replace(/[\s-]/g, '') : shop.phone, phoneDisplay: s.phone || shop.phoneDisplay,
    whatsapp: (s.whatsapp || s.phone || shop.phone).replace(/[\s-]/g, ''),
    email: s.email || shop.email, address: s.address || shop.address, hours: s.hours || '', announcement: s.announcement || ''
  };
};
const payOptions = () => ({ upi: db.settings.acceptUpi !== false && !!db.settings.upiId, cash: db.settings.acceptCash !== false });
const upiLink = (amount, ref, note) => `upi://pay?pa=${encodeURIComponent(db.settings.upiId)}&pn=${encodeURIComponent(db.settings.upiName || shop.name)}${amount ? `&am=${Number(amount).toFixed(2)}` : ''}&cu=INR${note ? `&tn=${encodeURIComponent(note)}` : ''}${ref ? `&tr=${encodeURIComponent(ref)}` : ''}`;
const qrPng = (text) => QRCode.toDataURL(text, { margin: 2, width: 420, color: { dark: '#05241F', light: '#FFFFFF' } });
const WORK_STATUSES = ['received', 'designing', 'proof', 'printing', 'ready', 'completed', 'cancelled'];

/* ---------- seed admin ---------- */
async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL, envPw = process.env.ADMIN_PASSWORD;
  if (!store.allowRandomAdmin && (!email || !envPw)) throw new Error('Set the ADMIN_EMAIL and ADMIN_PASSWORD environment variables, then try again.');
  const pw = envPw || crypto.randomBytes(6).toString('base64url');
  db.users.push({ id: uid(), role: 'admin', name: shop.owner, email: (email || 'owner@gaurgraphics.local').toLowerCase(), phone: '', pw: hashPw(pw), active: true, created: Date.now() });
  await save();
  if (!envPw) { console.log('\n=== FIRST RUN: admin account created ===\n  login :', email || 'owner@gaurgraphics.local', '\n  pass  :', pw, '(random: change it after logging in)\n========================================\n'); }
}

/* ---------- app ---------- */
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://*.supabase.co; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin'
  });
  if (process.env.NETLIFY || process.env.NODE_ENV === 'production') res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  if (req.path.startsWith('/api/')) res.set({ 'Cache-Control': 'no-store', 'Pragma': 'no-cache' });
  next();
});
app.use(express.json({ limit: '20kb' }));
app.use('/api', async (req, res, next) => { if (!db || store.reloadEachRequest) await loadDb(); next(); });

// Reject cross-site state-changing requests (cookie is SameSite=Strict as well)
app.use('/api', (req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const origin = req.get('origin');
    if (!origin) return res.status(403).json({ error: 'Blocked: missing origin.' });
    try { if (new URL(origin).host !== (req.get('x-forwarded-host') || req.get('host'))) return res.status(403).json({ error: 'Blocked cross-site request.' }); } catch { return res.status(403).json({ error: 'Bad origin.' }); }
    const sfs = req.get('sec-fetch-site');
    if (sfs && !['same-origin', 'none'].includes(sfs)) return res.status(403).json({ error: 'Blocked cross-site request.' });
  }
  next();
});

/* rate limiting (in-memory) */
const hits = new Map();
const limit = (key, max, windowMs) => (req, res, next) => {
  const k = key + ':' + (req.get('x-nf-client-connection-ip') || req.ip);
  const now = Date.now();
  const arr = (hits.get(k) || []).filter((t) => now - t < windowMs);
  if (arr.length >= max) return res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
  arr.push(now); hits.set(k, arr); next();
};
setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (!v.some((t) => now - t < 3600e3)) hits.delete(k); }, 600e3).unref();

/* auth middleware */
const cookie = (req, name) => (req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).find(([k]) => k === name)?.[1];
function auth(req, res, next) {
  const p = verify(cookie(req, 'gg_session'));
  const user = p && db.users.find((u) => u.id === p.uid && u.active && (u.tv || 0) === (p.tv || 0));
  if (!user) return res.status(401).json({ error: 'Please log in.' });
  req.user = user; next();
}
const needRole = (...roles) => (req, res, next) => roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'Not allowed.' });
const isStaff = (u) => u.role === 'staff' || u.role === 'admin';
const setSession = (res, user) => {
  const token = sign({ uid: user.id, tv: user.tv || 0, exp: Date.now() + 7 * 864e5 });
  const secure = (process.env.NODE_ENV === 'production' || process.env.NETLIFY) ? '; Secure' : '';
  res.set('Set-Cookie', `gg_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${7 * 86400}${secure}`);
};
const publicUser = (u) => ({ id: u.id, role: u.role, name: u.name, email: u.email, phone: u.phone });

/* order views: clients never see the cash code or staff notes */
function view(o, user) {
  const out = {
    id: o.id, service: o.service, serviceName: o.serviceName, quantity: o.quantity, details: o.details,
    neededBy: o.neededBy, status: o.status, designNeeded: o.designNeeded, files: (o.files || []).map((x) => x.name), eta: o.eta, etaNote: o.etaNote, total: o.total,
    advance: o.advance, payment: { status: o.payment.status, method: o.payment.method, paidAt: o.payment.paidAt },
    balancePaid: o.balancePaid, created: o.created, history: o.history
  };
  if (isStaff(user)) {
    out.client = { id: o.clientId, name: o.clientName, phone: o.clientPhone };
    out.payment.utr = o.payment.utr;
    out.payment.cashCode = o.payment.status === 'cash_code_issued' ? o.payment.cashCode : undefined;
    out.staffNote = o.staffNote;
  }
  return out;
}
const log = (o, text, by) => o.history.push({ t: Date.now(), text, by });

/* ---------- auth routes ---------- */
app.post('/api/auth/register', limit('reg', 8, 3600e3), async (req, res) => {
  const name = clean(req.body.name, 60), phone = normPhone(req.body.phone), email = clean(req.body.email, 80).toLowerCase(), pw = String(req.body.password || '');
  if (name.length < 2) return res.status(400).json({ error: 'Enter your name.' });
  if (!/^[6-9]\d{9}$/.test(phone)) return res.status(400).json({ error: 'Enter a valid 10-digit mobile number.' });
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email or leave it empty.' });
  if (pw.length < 8 || pw.length > 200) return res.status(400).json({ error: 'Password needs 8 to 200 characters.' });
  if (db.users.some((u) => u.phone === phone || (email && u.email === email))) return res.status(409).json({ error: 'An account with this phone or email already exists. Log in instead.' });
  const user = { id: uid(), role: 'client', name, phone, email, pw: hashPw(pw), active: true, created: Date.now() };
  db.users.push(user); await save(); setSession(res, user);
  res.json({ user: publicUser(user) });
});

app.post('/api/auth/login', limit('login', 10, 10 * 60e3), async (req, res) => {
  const id = clean(req.body.id, 80).toLowerCase(), pw = String(req.body.password || '');
  const phone = normPhone(id);
  const user = db.users.find((u) => u.active && (u.email === id || (phone && u.phone === phone)));
  if (user && user.lockedUntil && user.lockedUntil > Date.now()) return res.status(429).json({ error: 'Too many wrong passwords. Try again in 15 minutes.' });
  if (!user) { checkPw(pw.slice(0, 200), DUMMY_PW); return res.status(401).json({ error: 'Phone/email or password is wrong.' }); }
  if (!checkPw(pw.slice(0, 200), user.pw)) {
    if (user) { user.fails = (user.fails || 0) + 1; if (user.fails >= 8) { user.lockedUntil = Date.now() + 15 * 60e3; user.fails = 0; } await save(); }
    return res.status(401).json({ error: 'Phone/email or password is wrong.' });
  }
  if (user.fails || user.lockedUntil) { user.fails = 0; user.lockedUntil = 0; await save(); }
  setSession(res, user);
  res.json({ user: publicUser(user) });
});
/* ---------- forgot password: the owner sends a one-time link to the registered number ---------- */
const hashToken = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
app.post('/api/auth/forgot', limit('forgot', 5, 3600e3), async (req, res) => {
  const id = clean(req.body.id, 80).toLowerCase(), phone = normPhone(id);
  const user = db.users.find((u) => u.active && u.role !== 'admin' && (u.email === id || (phone && u.phone === phone)));
  if (user) { user.resetAsked = Date.now(); await save(); }
  res.json({ ok: true }); // same answer either way, so nobody can check who has an account
});
app.get('/api/resets', auth, needRole('admin'), async (req, res) => res.json({
  resets: db.users.filter((u) => u.active && u.resetAsked > Date.now() - 7 * 86400e3).map((u) => ({ ...publicUser(u), asked: u.resetAsked }))
}));
app.post('/api/resets/:id', auth, needRole('admin'), async (req, res) => {
  const u = db.users.find((x) => x.id === req.params.id && x.active && x.role !== 'admin');
  if (!u) return res.status(404).json({ error: 'Account not found.' });
  const token = crypto.randomBytes(32).toString('hex');
  u.reset = { hash: hashToken(token), expires: Date.now() + 30 * 60e3 };
  await save(); res.json({ token });
});
app.post('/api/auth/reset', limit('reset', 10, 3600e3), async (req, res) => {
  const hash = hashToken(req.body.token), pw = String(req.body.password || '');
  const u = db.users.find((x) => x.active && x.reset && x.reset.hash === hash && x.reset.expires > Date.now());
  if (!u) return res.status(400).json({ error: 'This link has expired or was already used. Ask for a new one.' });
  if (pw.length < 8 || pw.length > 200) return res.status(400).json({ error: 'Use at least 8 characters.' });
  u.pw = hashPw(pw); u.tv = (u.tv || 0) + 1; u.lockedUntil = 0;
  delete u.reset; delete u.resetAsked;
  await save(); res.json({ ok: true });
});

app.post('/api/auth/logout', async (req, res) => { res.set('Set-Cookie', 'gg_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'); res.json({ ok: true }); });
app.get('/api/me', auth, async (req, res) => res.json({ user: publicUser(req.user) }));

app.post('/api/me/password', auth, limit('pw', 6, 3600e3), async (req, res) => {
  if (!checkPw(String(req.body.current || ''), req.user.pw)) return res.status(400).json({ error: 'Current password is wrong.' });
  const n = String(req.body.next || '');
  if (n.length < 8) return res.status(400).json({ error: 'New password needs at least 8 characters.' });
  if (n.length > 200) return res.status(400).json({ error: 'Password is too long.' });
  req.user.pw = hashPw(n); req.user.tv = (req.user.tv || 0) + 1; await save();
  setSession(res, req.user); res.json({ ok: true });
});

/* ---------- public data ---------- */
app.get('/api/services', async (req, res) => res.json({ services: services.map((s) => ({ slug: s.slug, name: s.name, group: s.group, advance: advanceFor(s.slug) })), shop: shopInfo(), acceptingOrders: db.settings.acceptingOrders !== false, pauseMessage: db.settings.pauseMessage || '', pay: payOptions() }));
app.get('/api/shop', async (req, res) => res.json({ shop: shopInfo(), acceptingOrders: db.settings.acceptingOrders !== false, pauseMessage: db.settings.pauseMessage || '', pay: payOptions() }));

/* ---------- customer files ---------- */
const FILE_TYPES = /\.(jpe?g|png|webp|heic|pdf|cdr|ai|psd|eps|svg|tiff?|zip)$/i;
const MAX_FILE = 50 * 1024 * 1024;
app.post('/api/uploads', auth, needRole('client'), limit('upload', 40, 3600e3), async (req, res) => {
  const name = clean(req.body.name, 100), size = Number(req.body.size);
  if (!FILE_TYPES.test(name)) return res.status(400).json({ error: 'Upload an image, PDF, CDR, AI, PSD, EPS, SVG, TIFF or ZIP file.' });
  if (!(size > 0 && size <= MAX_FILE)) return res.status(400).json({ error: 'Each file must be 50 MB or smaller. Send bigger files on WhatsApp.' });
  const key = `${req.user.id}/${uid()}${name.match(FILE_TYPES)[0].toLowerCase()}`;
  res.json({ key, url: store.uploadUrl ? await store.uploadUrl(key) : '/api/uploads/' + key });
});
// local / VPS server only: the browser sends the file here
app.put('/api/uploads/:owner/:file', auth, needRole('client'), express.raw({ type: () => true, limit: MAX_FILE }), async (req, res) => {
  const { owner, file } = req.params;
  if (!store.filesDir || owner !== req.user.id || !/^[a-f0-9]{16}\.[a-z]{2,4}$/.test(file)) return res.status(404).json({ error: 'Not found.' });
  const fs = require('fs'), path = require('path');
  fs.mkdirSync(path.join(store.filesDir, owner), { recursive: true });
  fs.writeFileSync(path.join(store.filesDir, owner, file), req.body, { flag: 'wx' });
  res.json({ ok: true });
});

/* ---------- orders ---------- */
app.post('/api/orders', auth, needRole('client'), limit('order', 20, 3600e3), async (req, res) => {
  if (db.settings.acceptingOrders === false) return res.status(503).json({ error: db.settings.pauseMessage || 'The shop is not taking online orders right now. Please call the shop.' });
  const svc = services.find((s) => s.slug === req.body.service);
  if (!svc) return res.status(400).json({ error: 'Choose a service.' });
  const quantity = clean(req.body.quantity, 40);
  let details = clean(req.body.details, 1500);
  const mine = new RegExp(`^${req.user.id}/[a-f0-9]{16}\\.[a-z]{2,4}$`);
  const files = (Array.isArray(req.body.files) ? req.body.files : []).slice(0, 5)
    .filter((x) => x && mine.test(x.key)).map((x) => ({ key: x.key, name: clean(x.name, 100) || 'file' }));
  const needsDesignChoice = svc.group === 'print' && svc.slug !== 'photo-frame';
  if (needsDesignChoice && typeof req.body.designNeeded !== 'boolean') return res.status(400).json({ error: 'Tell us if you need us to make the design.' });
  const designNeeded = needsDesignChoice ? req.body.designNeeded : svc.group === 'design';
  if (!files.length && (svc.slug === 'photo-frame' || (needsDesignChoice && !designNeeded))) return res.status(400).json({ error: svc.slug === 'photo-frame' ? 'Upload the photo to be framed.' : 'Upload your design so we can print it.' });
  if (files.length && details.length < 5) details = (details + ' (see attached files)').trim();
  if (details.length < 5) return res.status(400).json({ error: 'Describe what you need (size, text, colours, quantity).' });
  let neededBy = '';
  if (req.body.neededBy) { const d = new Date(req.body.neededBy); if (!isNaN(d)) neededBy = d.toISOString().slice(0, 10); }
  const o = {
    id: orderId(), clientId: req.user.id, clientName: req.user.name, clientPhone: req.user.phone,
    service: svc.slug, serviceName: svc.name, quantity, details, neededBy, files, designNeeded,
    status: 'awaiting_advance', eta: null, etaNote: '', total: null, staffNote: '',
    advance: advanceFor(svc.slug), balancePaid: false,
    payment: { status: 'unpaid', method: null, utr: '', cashCode: '', attempts: 0, paidAt: null },
    created: Date.now(), history: []
  };
  log(o, 'Order placed. Waiting for advance payment.', req.user.name);
  db.orders.unshift(o); await save();
  res.json({ order: view(o, req.user) });
});

app.get('/api/orders', auth, async (req, res) => {
  let list = isStaff(req.user) ? db.orders : db.orders.filter((o) => o.clientId === req.user.id);
  res.json({ orders: list.map((o) => view(o, req.user)) });
});

function getOrder(req, res) {
  const o = db.orders.find((x) => x.id === req.params.id);
  if (!o || (!isStaff(req.user) && o.clientId !== req.user.id)) { res.status(404).json({ error: 'Order not found.' }); return null; }
  return o;
}
app.get('/api/orders/:id/files/:n', auth, async (req, res) => {
  const o = getOrder(req, res); if (!o) return;
  const x = (o.files || [])[Number(req.params.n)];
  if (!x) return res.status(404).json({ error: 'File not found.' });
  if (store.downloadUrl) return res.redirect(await store.downloadUrl(x.key, x.name));
  res.download(require('path').join(store.filesDir, x.key), x.name);
});
const markPaid = (o, method, by) => {
  o.payment.status = 'paid'; o.payment.method = method; o.payment.paidAt = Date.now(); o.payment.cashCode = '';
  if (o.status === 'awaiting_advance') o.status = 'received';
  log(o, `Advance of ₹${o.advance} received (${method === 'cash' ? 'cash' : 'UPI'}). Work can start.`, by);
  const days = Number((db.settings.leadDays || {})[o.service]);
  if (!o.eta && Number.isFinite(days) && days > 0) { o.eta = new Date(Date.now() + days * 864e5).toISOString(); log(o, `Expected ready time set to about ${days} day${days > 1 ? 's' : ''} from now. The shop may update it.`, 'System'); }
};

/* UPI: generate QR; client then submits their transaction reference for staff to verify */
app.post('/api/orders/:id/pay/upi', auth, needRole('client'), async (req, res) => {
  const o = getOrder(req, res); if (!o) return;
  if (o.payment.status === 'paid') return res.status(400).json({ error: 'Advance already paid.' });
  const upi = db.settings.upiId;
  if (!upi || db.settings.acceptUpi === false) return res.json({ configured: false, message: 'Online payment is not switched on. Pay the advance in cash at the shop.' });
  const link = upiLink(o.advance, o.id, 'Advance ' + o.id);
  res.json({ configured: true, link, qr: await qrPng(link), amount: o.advance, upiId: upi });
});
app.post('/api/orders/:id/pay/upi/submit', auth, needRole('client'), limit('utr', 10, 3600e3), async (req, res) => {
  const o = getOrder(req, res); if (!o) return;
  if (o.payment.status === 'paid') return res.status(400).json({ error: 'Advance already paid.' });
  const utr = clean(req.body.utr, 30).replace(/\s/g, '');
  if (!/^[A-Za-z0-9]{8,30}$/.test(utr)) return res.status(400).json({ error: 'Enter the UPI transaction ID (12 digits for most apps).' });
  o.payment.status = 'upi_submitted'; o.payment.method = 'upi'; o.payment.utr = utr;
  log(o, 'Client submitted a UPI payment reference. Waiting for the shop to confirm.', o.clientName); await save();
  res.json({ order: view(o, req.user) });
});

/* Cash: a code is generated for the owner's panel; the client enters it after paying at the counter */
app.post('/api/orders/:id/pay/cash', auth, needRole('client'), async (req, res) => {
  const o = getOrder(req, res); if (!o) return;
  if (db.settings.acceptCash === false) return res.status(400).json({ error: 'Cash payment is switched off. Pay online by UPI.' });
  if (o.payment.status === 'paid') return res.status(400).json({ error: 'Advance already paid.' });
  o.payment.method = 'cash'; o.payment.status = 'cash_code_issued'; o.payment.attempts = 0;
  o.payment.cashCode = String(crypto.randomInt(100000, 1000000));
  log(o, 'Client chose to pay the advance in cash.', o.clientName); await save();
  res.json({ order: view(o, req.user) });
});
app.post('/api/orders/:id/pay/cash/confirm', auth, needRole('client'), limit('cashcode', 15, 3600e3), async (req, res) => {
  const o = getOrder(req, res); if (!o) return;
  if (o.payment.status !== 'cash_code_issued') return res.status(400).json({ error: 'No cash payment is waiting for a code on this order.' });
  if (o.payment.attempts >= 5) return res.status(423).json({ error: 'Too many wrong codes. Ask the shop to issue a new code.' });
  const code = String(req.body.code || '').replace(/\D/g, '');
  const ok = code.length === 6 && crypto.timingSafeEqual(Buffer.from(code), Buffer.from(o.payment.cashCode));
  if (!ok) { o.payment.attempts++; await save(); return res.status(400).json({ error: `Wrong code. ${5 - o.payment.attempts} tries left.` }); }
  markPaid(o, 'cash', o.clientName); await save();
  res.json({ order: view(o, req.user) });
});

/* ---------- staff actions ---------- */
app.post('/api/orders/:id/payment/verify', auth, needRole('staff', 'admin'), async (req, res) => {
  const o = getOrder(req, res); if (!o) return;
  if (o.payment.status !== 'upi_submitted') return res.status(400).json({ error: 'No UPI payment is waiting for review.' });
  if (req.body.approve) markPaid(o, 'upi', req.user.name);
  else { o.payment.status = 'unpaid'; o.payment.utr = ''; log(o, 'UPI payment could not be confirmed. Client needs to pay again.', req.user.name); }
  await save(); res.json({ order: view(o, req.user) });
});
app.post('/api/orders/:id/payment/reissue-code', auth, needRole('staff', 'admin'), async (req, res) => {
  const o = getOrder(req, res); if (!o) return;
  if (o.payment.status === 'paid') return res.status(400).json({ error: 'Advance already paid.' });
  o.payment.status = 'cash_code_issued'; o.payment.method = 'cash'; o.payment.attempts = 0;
  o.payment.cashCode = String(crypto.randomInt(100000, 1000000));
  log(o, 'New cash code issued.', req.user.name); await save(); res.json({ order: view(o, req.user) });
});

app.patch('/api/orders/:id', auth, needRole('staff', 'admin'), async (req, res) => {
  const o = getOrder(req, res); if (!o) return;
  const b = req.body;
  if (b.status !== undefined) {
    if (!WORK_STATUSES.includes(b.status)) return res.status(400).json({ error: 'Unknown status.' });
    if (o.payment.status !== 'paid' && b.status !== 'cancelled') return res.status(400).json({ error: 'The advance has not been paid yet. Work cannot start.' });
    if (b.status !== o.status) { o.status = b.status; log(o, `Status: ${b.status}.`, req.user.name); }
  }
  if (b.eta !== undefined) {
    if (b.eta === '' || b.eta === null) o.eta = null;
    else { const d = new Date(b.eta); if (isNaN(d)) return res.status(400).json({ error: 'Bad date.' }); o.eta = d.toISOString(); log(o, 'Expected ready time updated.', req.user.name); }
  }
  if (b.quantity !== undefined) { const q = clean(b.quantity, 40); if (q !== o.quantity) { o.quantity = q; log(o, 'Quantity updated.', req.user.name); } }
  if (b.details !== undefined) { const d = clean(b.details, 1500); if (d.length < 5) return res.status(400).json({ error: 'Job details are too short.' }); if (d !== o.details) { o.details = d; log(o, 'Job details updated.', req.user.name); } }
  if (b.cancelReason !== undefined && o.status === 'cancelled') { const r = clean(b.cancelReason, 200); if (r) log(o, 'Cancelled: ' + r, req.user.name); }
  if (b.etaNote !== undefined) o.etaNote = clean(b.etaNote, 200);
  if (b.staffNote !== undefined) o.staffNote = clean(b.staffNote, 500);
  if (b.total !== undefined) {
    const t = b.total === '' || b.total === null ? null : Number(b.total);
    if (t !== null && (!Number.isFinite(t) || t < 0)) return res.status(400).json({ error: 'Total must be a number.' });
    o.total = t; log(o, t === null ? 'Total cleared.' : `Total set to ₹${t}.`, req.user.name);
  }
  if (b.balancePaid !== undefined) { o.balancePaid = !!b.balancePaid; log(o, o.balancePaid ? 'Balance payment received.' : 'Balance marked unpaid.', req.user.name); }
  await save(); res.json({ order: view(o, req.user) });
});

/* ---------- testimonials: only customers with a collected order can write one ---------- */
const reviewUrl = () => (db.settings.shop || {}).reviewUrl || '';
app.get('/api/testimonials', async (req, res) => res.json({
  testimonials: db.testimonials.filter((t) => !t.hidden).slice(0, 12).map(({ name, rating, text, service, created }) => ({ name, rating, text, service, created }))
}));
app.get('/api/testimonials/mine', auth, needRole('client'), async (req, res) => {
  const t = db.testimonials.find((x) => x.userId === req.user.id);
  res.json({ eligible: db.orders.some((o) => o.clientId === req.user.id && o.status === 'completed'), mine: t ? { rating: t.rating, text: t.text } : null, googleUrl: reviewUrl() });
});
app.post('/api/testimonials', auth, needRole('client'), limit('review', 5, 3600e3), async (req, res) => {
  const order = db.orders.find((o) => o.clientId === req.user.id && o.status === 'completed');
  if (!order) return res.status(403).json({ error: 'You can write a review after you collect an order.' });
  const rating = Number(req.body.rating), text = clean(req.body.text, 500);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return res.status(400).json({ error: 'Choose a rating.' });
  if (text.length < 10) return res.status(400).json({ error: 'Write at least a short sentence.' });
  const [first, ...rest] = req.user.name.split(/\s+/);
  const old = db.testimonials.find((x) => x.userId === req.user.id);
  db.testimonials = db.testimonials.filter((x) => x.userId !== req.user.id);
  db.testimonials.unshift({ id: uid(), userId: req.user.id, name: rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first, rating, text, service: order.serviceName, created: Date.now(), hidden: !!(old && old.hidden) });
  await save(); res.json({ ok: true, googleUrl: reviewUrl() });
});
app.get('/api/testimonials/all', auth, needRole('admin'), async (req, res) => res.json({ testimonials: db.testimonials }));
app.patch('/api/testimonials/:id', auth, needRole('admin'), async (req, res) => {
  const t = db.testimonials.find((x) => x.id === req.params.id);
  if (!t) return res.status(404).json({ error: 'Review not found.' });
  t.hidden = !!req.body.hidden; await save(); res.json({ ok: true });
});

/* ---------- admin ---------- */
app.get('/api/staff', auth, needRole('admin'), async (req, res) =>
  res.json({ staff: db.users.filter((u) => u.role !== 'client').map((u) => ({ ...publicUser(u), active: u.active })) }));
app.post('/api/staff', auth, needRole('admin'), async (req, res) => {
  const name = clean(req.body.name, 60), email = clean(req.body.email, 80).toLowerCase(), phone = normPhone(req.body.phone), pw = String(req.body.password || '');
  if (name.length < 2 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: 'Enter a name and a valid email.' });
  if (pw.length < 8 || pw.length > 200) return res.status(400).json({ error: 'Password needs 8 to 200 characters.' });
  if (db.users.some((u) => u.email === email || (phone && u.phone === phone))) return res.status(409).json({ error: 'That email or phone is already used.' });
  const u = { id: uid(), role: 'staff', name, email, phone, pw: hashPw(pw), active: true, created: Date.now() };
  db.users.push(u); await save(); res.json({ staff: publicUser(u) });
});
app.patch('/api/staff/:id', auth, needRole('admin'), async (req, res) => {
  const u = db.users.find((x) => x.id === req.params.id && x.role === 'staff');
  if (!u) return res.status(404).json({ error: 'Staff member not found.' });
  if (req.body.active !== undefined) u.active = !!req.body.active;
  if (req.body.password) { if (String(req.body.password).length < 8) return res.status(400).json({ error: 'Password needs at least 8 characters.' }); u.pw = hashPw(String(req.body.password)); u.tv = (u.tv || 0) + 1; }
  await save(); res.json({ ok: true });
});
app.get('/api/settings', auth, needRole('admin'), async (req, res) => res.json({
  upiId: db.settings.upiId, upiName: db.settings.upiName,
  acceptUpi: db.settings.acceptUpi !== false, acceptCash: db.settings.acceptCash !== false,
  acceptingOrders: db.settings.acceptingOrders !== false, pauseMessage: db.settings.pauseMessage || '',
  shop: { reviewUrl: reviewUrl(), ...shopInfo(), phone: undefined, phoneDisplay: undefined, phoneRaw: (db.settings.shop || {}).phone || '', whatsappRaw: (db.settings.shop || {}).whatsapp || '', defaults: { phone: shop.phoneDisplay, email: shop.email, address: shop.address } },
  advance: Object.fromEntries(services.map((s) => [s.slug, advanceFor(s.slug)])),
  leadDays: Object.fromEntries(services.map((s) => [s.slug, Number((db.settings.leadDays || {})[s.slug]) || 0])),
  services: services.map((s) => ({ slug: s.slug, name: s.name, group: s.group }))
}));

app.put('/api/settings', auth, needRole('admin'), async (req, res) => {
  const b = req.body, st = db.settings;
  if (b.upiId !== undefined) {
    const v = clean(b.upiId, 60);
    if (v && !/^[\w.\-]{2,}@[A-Za-z]{2,}$/.test(v)) return res.status(400).json({ error: 'UPI ID looks wrong. It should look like name@bank.' });
    st.upiId = v;
  }
  if (b.upiName !== undefined) st.upiName = clean(b.upiName, 60) || shop.name;
  for (const k of ['acceptUpi', 'acceptCash', 'acceptingOrders']) if (b[k] !== undefined) st[k] = !!b[k];
  if (st.acceptUpi === false && st.acceptCash === false) return res.status(400).json({ error: 'Keep at least one payment method on, UPI or cash.' });
  if (b.pauseMessage !== undefined) st.pauseMessage = clean(b.pauseMessage, 200);
  if (b.advance && typeof b.advance === 'object') {
    st.advance = st.advance || {};
    for (const [slug, val] of Object.entries(b.advance)) {
      const n = Number(val);
      if (services.some((x) => x.slug === slug) && Number.isFinite(n) && n >= 0 && n <= 100000) st.advance[slug] = Math.round(n);
    }
  }
  if (b.leadDays && typeof b.leadDays === 'object') {
    st.leadDays = st.leadDays || {};
    for (const [slug, val] of Object.entries(b.leadDays)) {
      const n = Number(val);
      if (services.some((x) => x.slug === slug) && Number.isInteger(n) && n >= 0 && n <= 90) st.leadDays[slug] = n;
    }
  }
  if (b.shop && typeof b.shop === 'object') {
    const sh = st.shop = st.shop || {}, i = b.shop;
    for (const k of ['phone', 'whatsapp']) if (i[k] !== undefined) { const v = clean(i[k], 20); if (v && !phoneOk(v)) return res.status(400).json({ error: `${k === 'phone' ? 'Phone' : 'WhatsApp'} number looks wrong.` }); sh[k] = v; }
    if (i.email !== undefined) { const v = clean(i.email, 80).toLowerCase(); if (v && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return res.status(400).json({ error: 'Shop email looks wrong.' }); sh.email = v; }
    if (i.reviewUrl !== undefined) { const v = clean(i.reviewUrl, 300); if (v && !/^https:\/\/(g\.page|search\.google\.com|maps\.app\.goo\.gl|(www\.)?google\.(com|co\.in))\//.test(v)) return res.status(400).json({ error: 'Paste the Google review link from your Business Profile.' }); sh.reviewUrl = v; }
    for (const k of ['address', 'hours', 'announcement']) if (i[k] !== undefined) sh[k] = clean(i[k], 160);
  }
  await save(); res.json({ ok: true });
});

/* QR of the shop's own UPI ID (no amount), to print and keep at the counter */
app.get('/api/settings/qr', auth, needRole('admin'), async (req, res) => {
  if (!db.settings.upiId) return res.status(400).json({ error: 'Add your UPI ID first.' });
  const link = upiLink(0, '', '');
  res.json({ qr: await qrPng(link), upiId: db.settings.upiId, name: db.settings.upiName || shop.name });
});
/* QR for one order's exact advance, shown by staff to a customer standing at the counter */
app.post('/api/orders/:id/staff-qr', auth, needRole('staff', 'admin'), async (req, res) => {
  const o = getOrder(req, res); if (!o) return;
  if (!db.settings.upiId) return res.status(400).json({ error: 'Add the UPI ID in Settings first.' });
  const link = upiLink(o.advance, o.id, 'Advance ' + o.id);
  res.json({ qr: await qrPng(link), amount: o.advance, upiId: db.settings.upiId });
});
/* Staff record the advance themselves (customer paid at the counter) */
app.post('/api/orders/:id/payment/manual', auth, needRole('staff', 'admin'), async (req, res) => {
  const o = getOrder(req, res); if (!o) return;
  if (o.payment.status === 'paid') return res.status(400).json({ error: 'Advance already paid.' });
  if (o.status === 'cancelled') return res.status(400).json({ error: 'This order is cancelled.' });
  const method = req.body.method === 'upi' ? 'upi' : 'cash';
  markPaid(o, method, req.user.name); await save();
  res.json({ order: view(o, req.user) });
});

/* ---------- dashboard numbers ---------- */
app.get('/api/admin/stats', auth, needRole('staff', 'admin'), async (req, res) => {
  const now = Date.now(), ms = new Date(); ms.setDate(1); ms.setHours(0, 0, 0, 0);
  const live = db.orders.filter((o) => !['completed', 'cancelled'].includes(o.status));
  const working = live.filter((o) => ['received', 'designing', 'proof', 'printing'].includes(o.status));
  const etaMs = (o) => (o.eta ? new Date(o.eta).getTime() : null);
  const overdue = working.filter((o) => etaMs(o) !== null && etaMs(o) < now);
  const dueSoon = working.filter((o) => etaMs(o) !== null && etaMs(o) >= now && etaMs(o) < now + 48 * 3600e3);
  const attention = db.orders.filter((o) => ['upi_submitted', 'cash_code_issued'].includes(o.payment.status) && o.status !== 'cancelled');
  const paid = db.orders.filter((o) => o.payment.status === 'paid');
  const sum = (a) => a.reduce((n, o) => n + (o.advance || 0), 0);
  const v = (o) => view(o, req.user);
  res.json({
    counts: { awaitingAdvance: live.filter((o) => o.status === 'awaiting_advance').length, paymentActions: attention.length, inProgress: working.length, ready: live.filter((o) => o.status === 'ready').length, overdue: overdue.length, total: db.orders.length, clients: db.users.filter((u) => u.role === 'client').length },
    money: { advanceMonth: sum(paid.filter((o) => o.payment.paidAt >= ms.getTime())), advanceTotal: sum(paid), ordersMonth: db.orders.filter((o) => o.created >= ms.getTime()).length },
    lists: { attention: attention.slice(0, 8).map(v), overdue: overdue.slice(0, 8).map(v), dueSoon: dueSoon.slice(0, 8).map(v), ready: live.filter((o) => o.status === 'ready').slice(0, 8).map(v) }
  });
});

/* ---------- export (admin) ---------- */
app.get('/api/orders-export', auth, needRole('admin'), async (req, res) => {
  const cell = (x) => { let t = String(x ?? ''); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
  const head = ['Order', 'Placed', 'Client', 'Phone', 'Service', 'Quantity', 'Status', 'Advance', 'Advance status', 'Method', 'Total', 'Balance paid', 'Ready by', 'Needed by'];
  const rows = db.orders.map((o) => [o.id, new Date(o.created).toISOString(), o.clientName, o.clientPhone, o.serviceName, o.quantity, o.status, o.advance, o.payment.status, o.payment.method || '', o.total ?? '', o.balancePaid ? 'yes' : 'no', o.eta || '', o.neededBy || '']);
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="gaur-graphics-orders.csv"' });
  res.send('\ufeff' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n'));
});

/* ---------- error handling ---------- */
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));
app.use((err, req, res, next) => {
  if (err && err.code === 'CONFLICT') return res.status(409).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: err && /environment variables/.test(err.message) ? err.message : 'Something went wrong. Try again.' });
});

/* ---------- local server only: pages, SEO files and static assets ---------- */
function mountSite(siteUrl) {
  const path = require('path');
  const seo = require('./seo');
  const site = seo.make(siteUrl);
  const stat = (dir, opts) => express.static(dir, opts);
  const pages = express.Router();
  pages.get('/services/:slug', (req, res, next) => {
    const s = services.find((x) => x.slug === req.params.slug);
    if (!s) return next();
    res.type('html').send(site.servicePage(s));
  });
  pages.get('/sitemap.xml', (req, res) => res.type('application/xml').send(site.sitemap()));
  pages.get('/robots.txt', (req, res) => res.type('text/plain').send(site.robots()));
  pages.get('/', (req, res) => res.type('html').send(site.layout('index.html')));
  pages.get('/portal', (req, res) => res.type('html').send(site.layout('portal.html')));
  pages.get(['/login', '/signup'], (req, res) => res.type('html').send(site.layout('portal.html')));
  pages.get('/brand', (req, res) => res.type('html').send(site.layout('brand.html')));
  pages.use('/vendor/gsap', stat(path.join(__dirname, 'node_modules/gsap/dist'), { maxAge: '30d' }));
  pages.use('/vendor/lenis', stat(path.join(__dirname, 'node_modules/lenis/dist'), { maxAge: '30d' }));
  pages.use(stat(seo.PUB, { index: false, maxAge: '1d' }));
  pages.use((req, res) => res.status(404).type('html').send(site.layout('404.html')));
  app.use(pages);
}

module.exports = { app, configure, mountSite };
