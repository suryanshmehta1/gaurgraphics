/* New Gaur Graphics home page: header, live shop details, service filter, reviews, glow pointer. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const get = (url) => fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);

  const bar = $('#bar');
  const onScroll = () => bar.classList.toggle('solid', scrollY > 30);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // signed-in visitors get one account link instead of Log in / Sign up
  get('/api/me').then((d) => {
    if (!d) return;
    const a = document.createElement('a');
    a.className = 'btn small'; a.href = '/portal'; a.textContent = 'My account';
    $('#authLinks').replaceChildren(a);
  });

  // live shop details and notice set by the owner in the admin panel
  get('/api/shop').then((d) => {
    if (!d) return;
    const s = d.shop, set = (id, fn) => { const el = document.getElementById(id); if (el) fn(el); };
    set('c-addr', (e) => (e.textContent = s.address));
    set('c-phone', (e) => { e.textContent = s.phoneDisplay; e.href = 'tel:' + s.phone; });
    set('c-mail', (e) => { e.textContent = s.email; e.href = 'mailto:' + s.email; });
    const wa = 'https://wa.me/' + s.whatsapp.replace(/\D/g, '').replace(/^(\d{10})$/, '91$1');
    set('c-wa', (e) => (e.href = wa + '?text=' + encodeURIComponent('Hi New Gaur Graphics, I need a quote.')));
    set('d-call', (e) => (e.href = 'tel:' + s.phone)); set('d-wa', (e) => (e.href = wa));
    set('c-hours', (e) => { e.textContent = s.hours; e.hidden = !s.hours; if (e.previousElementSibling) e.previousElementSibling.hidden = !s.hours; });
    const msg = !d.acceptingOrders ? (d.pauseMessage || 'Online orders are paused. Please call the shop.') : s.announcement;
    if (msg) set('notice', (e) => { e.textContent = msg; e.hidden = false; });
  });

  get('/api/testimonials').then((d) => {
    if (!d) return;
    if (d.reviewUrl) { const g = $('#googleReviews'); g.href = d.reviewUrl; g.hidden = false; }
    if (!d.testimonials.length) return;
    $('#reviewEmpty').hidden = true;
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; return e; };
    $('#reviewList').append(...d.testimonials.map((t) => {
      const li = el('li', '', '');
      const stars = el('span', 'stars', '★'.repeat(t.rating) + '☆'.repeat(5 - t.rating));
      stars.setAttribute('role', 'img'); stars.setAttribute('aria-label', t.rating + ' out of 5 stars');
      li.append(stars, el('p', '', t.text), el('b', '', t.name), el('small', '', t.service));
      return li;
    }));
  });

  const tabs = $$('.tabs button');
  tabs.forEach((b) => b.addEventListener('click', () => {
    const f = b.dataset.f;
    tabs.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    $$('#index li').forEach((li) => li.classList.toggle('hide', f !== 'all' && li.dataset.g !== f));
  }));

  /* ---- glow pointer: a point of gold light with a short flowing tail (mouse only) ---- */
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'glow'; canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  document.body.append(canvas);
  root.classList.add('has-glow');
  const size = () => { const r = devicePixelRatio || 1; canvas.width = innerWidth * r; canvas.height = innerHeight * r; ctx.setTransform(r, 0, 0, r, 0, 0); };
  size(); addEventListener('resize', size);

  const N = 14;
  let target = null, pts = [], onLight = false, over = false, frame = 0;
  function draw() {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    if (!target) { frame = 0; return; }
    // each point eases toward the one ahead of it, which makes the tail flow
    pts.forEach((p, i) => { const lead = i ? pts[i - 1] : target, k = i ? .45 : .6; p.x += (lead.x - p.x) * k; p.y += (lead.y - p.y) * k; });
    const rgb = onLight ? '168,128,31' : '240,220,142';
    ctx.lineCap = 'round';
    ctx.shadowColor = `rgba(${rgb},.9)`; ctx.shadowBlur = 12;
    for (let i = 1; i < N; i++) {
      const t = 1 - i / N;
      ctx.strokeStyle = `rgba(${rgb},${t * .7})`; ctx.lineWidth = 6 * t;
      ctx.beginPath(); ctx.moveTo(pts[i - 1].x, pts[i - 1].y); ctx.lineTo(pts[i].x, pts[i].y); ctx.stroke();
    }
    const { x, y } = target, halo = over ? 34 : 18;
    const g = ctx.createRadialGradient(x, y, 0, x, y, halo);
    g.addColorStop(0, `rgba(${rgb},.55)`); g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.shadowBlur = 0; ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, halo, 0, 7); ctx.fill();
    ctx.fillStyle = onLight ? '#7A5C10' : '#FFF4C2';
    ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 7); ctx.fill();
    const moving = Math.hypot(pts[N - 1].x - x, pts[N - 1].y - y) > .3;
    frame = moving ? requestAnimationFrame(draw) : 0;
  }
  const wake = () => { if (!frame) frame = requestAnimationFrame(draw); };
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (!target) pts = Array.from({ length: N }, () => ({ x: e.clientX, y: e.clientY }));
    const t = e.target instanceof Element ? e.target : null;
    const typing = t && t.closest('input, textarea');
    target = typing ? null : { x: e.clientX, y: e.clientY };
    over = !!(t && t.closest('a, button, summary, select, label'));
    onLight = !!(t && (t.closest('.chat') || t.closest('[data-theme]')?.dataset.theme === 'light'));
    wake();
  }, { passive: true });
  document.addEventListener('pointerleave', () => { target = null; wake(); });
})();
