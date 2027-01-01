/* New Gaur Graphics: smooth scroll (Lenis), scroll and intro motion (GSAP), custom pointer. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canAnimate = !reduce && window.gsap && window.ScrollTrigger;

  /* ---- things that work with or without motion ---- */
  const bar = $('#bar');
  const onScroll = () => bar.classList.toggle('solid', scrollY > 30);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // live shop details and notice set by the owner in the admin panel
  fetch('/api/shop').then((r) => (r.ok ? r.json() : null)).then((d) => {
    if (!d) return;
    const s = d.shop, set = (id, fn) => { const el = document.getElementById(id); if (el) fn(el); };
    set('c-addr', (e) => (e.textContent = s.address));
    set('c-phone', (e) => { e.textContent = s.phoneDisplay; e.href = 'tel:' + s.phone; });
    set('c-mail', (e) => { e.textContent = s.email; e.href = 'mailto:' + s.email; });
    const wa = 'https://wa.me/' + s.whatsapp.replace(/\D/g, '').replace(/^(\d{10})$/, '91$1');
    set('c-wa', (e) => (e.href = wa + '?text=' + encodeURIComponent('Hi New Gaur Graphics, I need a quote.')));
    set('d-call', (e) => (e.href = 'tel:' + s.phone)); set('d-wa', (e) => (e.href = wa));
    if (s.hours) set('c-hours', (e) => { e.textContent = s.hours; e.hidden = false; if (e.previousElementSibling) e.previousElementSibling.hidden = false; });
    else set('c-hours', (e) => { if (e.previousElementSibling) e.previousElementSibling.hidden = true; });
    const msg = !d.acceptingOrders ? (d.pauseMessage || 'Online orders are paused. Please call the shop.') : s.announcement;
    if (msg) set('notice', (e) => { e.textContent = msg; e.hidden = false; });
  }).catch(() => {});

  const filterBtns = $$('.tabs button');
  const applyFilter = (f) => {
    filterBtns.forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.f === f)));
    const rows = $$('#index li');
    rows.forEach((li) => li.classList.toggle('hide', f !== 'all' && li.dataset.g !== f));
    if (canAnimate) {
      const vis = rows.filter((li) => !li.classList.contains('hide'));
      gsap.fromTo(vis, { opacity: 0, y: 22 }, { opacity: 1, y: 0, duration: .55, stagger: .025, ease: 'power3.out', overwrite: true, clearProps: 'transform' });
      ScrollTrigger.refresh();
    }
  };
  filterBtns.forEach((b) => b.addEventListener('click', () => applyFilter(b.dataset.f)));

  if (!canAnimate) { root.classList.add('rm'); return; }

  /* ---- smooth scroll ---- */
  gsap.registerPlugin(ScrollTrigger);
  const lenis = new Lenis({ lerp: .085, wheelMultiplier: .95, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  $$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
    const id = a.getAttribute('href');
    if (id.length < 2) return;
    const t = $(id); if (!t) return;
    e.preventDefault(); lenis.scrollTo(t, { offset: -60, duration: 1.4, easing: (x) => 1 - Math.pow(1 - x, 4) });
  }));

  /* ---- split text into masked words ---- */
  const splitWords = (el, cls) => {
    const text = el.textContent.trim().split(/\s+/);
    el.setAttribute('aria-label', el.textContent.trim());
    el.textContent = '';
    return text.map((w, i) => {
      const span = document.createElement('span');
      span.setAttribute('aria-hidden', 'true');
      if (cls === 'sw') { span.className = 'sw'; span.textContent = w; }
      else { span.className = 'w'; const inner = document.createElement('i'); inner.textContent = w; span.append(inner); }
      el.append(span); if (i < text.length - 1) el.append(' ');
      return cls === 'sw' ? span : span.firstChild;
    });
  };

  /* ---- hero intro ---- */
  const heroWords = splitWords($('#title'));
  const intro = gsap.timeline({ defaults: { ease: 'power4.out' } });
  gsap.set(heroWords, { yPercent: 115 });
  gsap.set('[data-fade]', { opacity: 0, y: 24 });
  gsap.set('.hero .rule', { scaleX: 0 });
  gsap.set('.ring', { opacity: 0, scale: .92 });
  const pieces = $$('.piece');
  const rot = { 'p-invite': -6, 'p-card': 5, 'p-label': 12 };
  pieces.forEach((p) => { const k = Object.keys(rot).find((c) => p.classList.contains(c)); p._rot = rot[k]; gsap.set(p, { opacity: 0, y: 140, rotation: p._rot + (p._rot > 0 ? 10 : -10) }); });
  intro
    .to('.hero .rule', { scaleX: 1, duration: 1.4, ease: 'power3.inOut' }, 0)
    .to('.ring', { opacity: 1, scale: 1, duration: 1.8, ease: 'power2.out' }, 0)
    .to(heroWords, { yPercent: 0, duration: 1.15, stagger: .07 }, .15)
    .to('[data-fade]', { opacity: 1, y: 0, duration: .9, stagger: .12 }, .75)
    .to(pieces, { opacity: 1, y: 0, rotation: (i, el) => el._rot, duration: 1.3, stagger: .16, ease: 'expo.out' }, .35)
    .add(() => {
      // gentle idle float once settled
      pieces.forEach((p, i) => gsap.to(p, { y: i % 2 ? 9 : -9, duration: 3.2 + i * .7, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: i * .3 }));
    }, '>-0.2');

  // scroll drift on the hero
  gsap.to('.hero .copy', { yPercent: -8, opacity: .15, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
  gsap.to('.stack', { yPercent: -10, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
  gsap.to('.ring', { rotation: 40, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });

  /* ---- pointer parallax on the printed pieces + magnetic buttons ---- */
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (fine) {
    const depth = { 'p-invite': 10, 'p-card': 22, 'p-label': 34 };
    const movers = pieces.map((p) => { const k = Object.keys(depth).find((c) => p.classList.contains(c)); return { x: gsap.quickTo(p, 'x', { duration: 1.1, ease: 'power3.out' }), y: gsap.quickTo(p, 'yPercent', { duration: 1.1, ease: 'power3.out' }), d: depth[k] }; });
    $('.hero').addEventListener('pointermove', (e) => {
      const nx = e.clientX / innerWidth - .5, ny = e.clientY / innerHeight - .5;
      movers.forEach((m) => { m.x(-nx * m.d * 2); m.y(-ny * m.d * .6); });
    });
    $$('.magnet').forEach((b) => {
      const qx = gsap.quickTo(b, 'x', { duration: .5, ease: 'power3.out' }), qy = gsap.quickTo(b, 'y', { duration: .5, ease: 'power3.out' });
      b.addEventListener('pointermove', (e) => { const r = b.getBoundingClientRect(); qx((e.clientX - r.left - r.width / 2) * .28); qy((e.clientY - r.top - r.height / 2) * .35); });
      b.addEventListener('pointerleave', () => { qx(0); qy(0); });
    });
  }

  /* ---- headings: masked word rise ---- */
  $$('[data-split]:not(#title)').forEach((h) => {
    const words = splitWords(h);
    gsap.set(words, { yPercent: 115 });
    ScrollTrigger.create({ trigger: h, start: 'top 88%', once: true, onEnter: () => gsap.to(words, { yPercent: 0, duration: 1.05, stagger: .06, ease: 'power4.out' }) });
  });

  /* ---- services rows ---- */
  gsap.set('#index li', { opacity: 0, y: 36 });
  ScrollTrigger.batch('#index li', { start: 'top 92%', once: true, onEnter: (b) => gsap.to(b, { opacity: 1, y: 0, duration: .9, stagger: .07, ease: 'power3.out', clearProps: 'transform' }) });

  /* ---- process: gold line draws with scroll ---- */
  const mm = gsap.matchMedia();
  const steps = $$('.proc li');
  mm.add('(min-width: 761px)', () => {
    gsap.to('.proc .line i', { scaleX: 1, ease: 'none', scrollTrigger: { trigger: '.proc-grid', start: 'top 72%', end: 'bottom 55%', scrub: .6 } });
    steps.forEach((li, i) => ScrollTrigger.create({ trigger: '.proc-grid', start: `top ${72 - i * 5}%`, onEnter: () => li.classList.add('on'), onLeaveBack: () => li.classList.remove('on') }));
    gsap.from(steps, { y: 30, opacity: 0, duration: .9, stagger: .15, ease: 'power3.out', scrollTrigger: { trigger: '.proc-grid', start: 'top 80%', once: true } });
  });
  mm.add('(max-width: 760px)', () => {
    gsap.to('.proc .line i', { scaleY: 1, ease: 'none', scrollTrigger: { trigger: '.proc-grid', start: 'top 70%', end: 'bottom 60%', scrub: .6 } });
    steps.forEach((li) => ScrollTrigger.create({ trigger: li, start: 'top 70%', onEnter: () => li.classList.add('on'), onLeaveBack: () => li.classList.remove('on') }));
  });

  /* ---- statement: words light up as you read ---- */
  const st = $('[data-words]');
  if (st) {
    const words = splitWords(st, 'sw');
    gsap.to(words, { opacity: 1, stagger: .1, ease: 'none', scrollTrigger: { trigger: st, start: 'top 78%', end: 'bottom 45%', scrub: .4 } });
    gsap.from('.about-more p', { y: 30, opacity: 0, duration: .9, stagger: .15, ease: 'power3.out', scrollTrigger: { trigger: '.about-more', start: 'top 88%', once: true } });
  }
  gsap.from('.contact dl > *', { y: 18, opacity: 0, duration: .7, stagger: .06, ease: 'power3.out', scrollTrigger: { trigger: '.contact dl', start: 'top 88%', once: true } });
  gsap.to('.contact .mark', { yPercent: -14, ease: 'none', scrollTrigger: { trigger: '.contact', start: 'top bottom', end: 'bottom top', scrub: true } });

  /* ---- custom pointer ---- */
  if (fine) {
    root.classList.add('has-cursor');
    const dot = document.createElement('div'), ring = document.createElement('div');
    dot.className = 'cur cur-dot'; ring.className = 'cur cur-ring';
    dot.setAttribute('aria-hidden', 'true'); ring.setAttribute('aria-hidden', 'true');
    document.body.append(ring, dot);
    const dx = gsap.quickTo(dot, 'x', { duration: .12, ease: 'power3.out' }), dy = gsap.quickTo(dot, 'y', { duration: .12, ease: 'power3.out' });
    const rx = gsap.quickTo(ring, 'x', { duration: .5, ease: 'power3.out' }), ry = gsap.quickTo(ring, 'y', { duration: .5, ease: 'power3.out' });
    const LINK = 'a, button, summary, select, label, [role=button]';
    let shown = false;
    addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      if (!shown) { shown = true; gsap.set([dot, ring], { x: e.clientX, y: e.clientY }); dot.classList.add('show'); ring.classList.add('show'); }
      dx(e.clientX); dy(e.clientY); rx(e.clientX); ry(e.clientY);
      const t = e.target instanceof Element ? e.target : null;
      const light = t && t.closest('[data-theme]') ? t.closest('[data-theme]').dataset.theme === 'light' : false;
      const inLight = light || (t && t.closest('.chat, .pwrap, .inner main'));
      root.classList.toggle('cur-light', !!inLight);
      root.classList.toggle('cur-link', !!(t && t.closest(LINK)));
      root.classList.toggle('cur-text', !!(t && t.closest('input, textarea')));
    }, { passive: true });
    document.addEventListener('pointerdown', () => root.classList.add('cur-down'));
    document.addEventListener('pointerup', () => root.classList.remove('cur-down'));
    document.addEventListener('pointerleave', () => { dot.classList.remove('show'); ring.classList.remove('show'); shown = false; });
  }

  addEventListener('load', () => ScrollTrigger.refresh());
})();

/* customer reviews */
fetch('/api/testimonials').then((r) => (r.ok ? r.json() : null)).then((d) => {
  const list = document.getElementById('rv-list');
  if (!list || !d || !d.testimonials.length) return;
  const el = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
  d.testimonials.forEach((t) => {
    const li = document.createElement('li'), stars = el('span', '★'.repeat(t.rating) + '☆'.repeat(5 - t.rating), 'stars');
    stars.setAttribute('role', 'img'); stars.setAttribute('aria-label', t.rating + ' out of 5');
    li.append(stars, el('p', t.text), el('b', t.name), el('small', t.service));
    list.append(li);
  });
  document.getElementById('rv-empty').hidden = true;
  window.ScrollTrigger?.refresh();
}).catch(() => {});
