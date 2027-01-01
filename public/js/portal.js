(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const app = $('#app'), nav = $('#nav');
  let me = null, services = [], orders = [], meta = { acceptingOrders: true, pauseMessage: '', pay: { upi: true, cash: true }, shop: {} };

  /* ---------- helpers ---------- */
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === false || v == null) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else if (k === 'value') el.value = v;
      else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'required') el[k] = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    kids.flat(Infinity).forEach((c) => { if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c))); });
    return el;
  }
  async function api(method, url, body) {
    const res = await fetch(url, { method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { const e = new Error(data.error || 'Something went wrong.'); e.status = res.status; throw e; }
    return data;
  }
  let toastT;
  function toast(msg, bad) { const t = $('#toast'); t.textContent = msg; t.className = 'toast show' + (bad ? ' bad' : ''); clearTimeout(toastT); toastT = setTimeout(() => (t.className = 'toast'), 3200); }
  const inr = (n) => '₹' + Number(n).toLocaleString('en-IN');
  const fmt = (iso) => new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
  const fmtShort = (ms) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(ms));
  function rel(iso) {
    const d = (new Date(iso) - Date.now()) / 864e5;
    if (d < -0.04) return 'time has passed';
    if (d < 1 && new Date(iso).toDateString() === new Date().toDateString()) return 'today';
    const n = Math.ceil(d); return n <= 1 ? 'tomorrow' : `in ${n} days`;
  }
  const isStaff = () => me && (me.role === 'staff' || me.role === 'admin');
  const go = (hash) => { if (location.hash === hash) render(); else location.hash = hash; };

  const STEPS = [['awaiting_advance', 'Placed'], ['received', 'Paid'], ['designing', 'Design'], ['proof', 'Proof'], ['printing', 'Print'], ['ready', 'Ready'], ['completed', 'Done']];
  const STATUS_LABEL = { awaiting_advance: 'Waiting for advance', received: 'Advance paid', designing: 'Designing', proof: 'Proof ready', printing: 'Printing', ready: 'Ready to collect', completed: 'Collected', cancelled: 'Cancelled' };
  const statusClass = (s) => ({ awaiting_advance: 'warn', ready: 'ok', completed: 'ok', cancelled: 'bad' }[s] || 'info');
  const pill = (o) => h('span', { class: 'pill ' + statusClass(o.status) }, STATUS_LABEL[o.status]);

  /* ---------- nav ---------- */
  function renderNav() {
    nav.replaceChildren();
    if (!me) return;
    const add = (label, hash) => nav.append(h('a', { href: hash }, label));
    if (isStaff()) { add('Dashboard', '#dash'); add('Orders', '#staff'); if (me.role === 'admin') { add('Reviews', '#reviews'); add('Team', '#team'); add('Settings', '#settings'); } }
    else { add('My orders', '#orders'); add('New order', '#new'); add('Write a review', '#review'); }
    nav.append(h('button', { class: 'btn small ghost', onclick: async () => { await api('POST', '/api/auth/logout'); me = null; location.hash = ''; render(); } }, 'Log out'));
  }

  /* ---------- auth ---------- */
  function authView(mode = 'login') {
    const signup = mode === 'signup';
    const err = h('p', { class: 'err', role: 'alert' });
    const f = (label, name, type = 'text', extra = {}) => [h('label', { for: name }, label), h('input', { id: name, name, type, ...extra })];
    const showPw = h('input', { type: 'checkbox', onchange: (e) => form.querySelectorAll('[data-pw]').forEach((i) => (i.type = e.target.checked ? 'text' : 'password')) });
    const pw = (label, name, auto, extra = {}) => f(label, name, 'password', { autocomplete: auto, 'data-pw': true, ...extra });
    const form = h('form', { novalidate: true, onsubmit: async (e) => {
      e.preventDefault(); err.textContent = '';
      const d = Object.fromEntries(new FormData(form));
      if (signup && d.password !== d.confirm) { err.textContent = 'The two passwords do not match.'; return; }
      try {
        const r = signup ? await api('POST', '/api/auth/register', { name: d.name, phone: d.phone, email: d.email, password: d.password }) : await api('POST', '/api/auth/login', { id: d.id, password: d.password });
        me = r.user; await boot();
        const want = location.hash;
        go(isStaff() ? '#dash' : /^#(new|review|order)/.test(want) ? want : '#orders');
      } catch (x) { err.textContent = x.message; }
    } },
      signup ? [f('Full name', 'name', 'text', { autocomplete: 'name' }), f('Mobile number', 'phone', 'tel', { autocomplete: 'tel', inputmode: 'numeric', placeholder: '10 digits' }), f('Email (optional)', 'email', 'email', { autocomplete: 'email' }), pw('Password', 'password', 'new-password', { placeholder: 'At least 8 characters' }), pw('Confirm password', 'confirm', 'new-password')]
        : [f('Phone or email', 'id', 'text', { autocomplete: 'username' }), pw('Password', 'password', 'current-password')],
      h('label', { class: 'check' }, showPw, 'Show password'),
      err, h('button', { class: 'btn wide', type: 'submit' }, signup ? 'Sign up' : 'Log in'));
    app.replaceChildren(h('div', { class: 'auth' },
      h('h1', {}, signup ? 'Create your account' : 'Welcome back'),
      h('p', { class: 'muted' }, signup ? 'Order online, upload your files and track when your job will be ready.' : 'Log in to see your orders.'),
      form,
      h('p', { class: 'switch' }, signup ? 'Already have an account? ' : 'New here? ', h('a', { href: signup ? '#login' : '#signup' }, signup ? 'Log in' : 'Sign up'))));
  }

  /* ---------- order data ---------- */
  async function loadOrders() { orders = (await api('GET', '/api/orders')).orders; }
  const needsAttention = (o) => o.payment.status === 'upi_submitted' || o.payment.status === 'cash_code_issued';

  function stepper(o) {
    const idx = Math.max(0, STEPS.findIndex(([k]) => k === o.status));
    if (o.status === 'cancelled') return h('p', { class: 'banner' }, 'This order was cancelled. Call the shop if this is a mistake.');
    return h('ol', { class: 'stepper', 'aria-label': 'Order progress' }, STEPS.map(([k, l], i) => h('li', { class: i < idx ? 'done' : i === idx ? 'now' : '', 'aria-current': i === idx ? 'step' : false }, l)));
  }
  function etaBlock(o) {
    if (o.status === 'completed') return h('p', { class: 'eta' }, 'Collected. Thank you.');
    if (o.status === 'awaiting_advance') return h('p', { class: 'muted' }, 'Pay the advance to start. The ready time is set once work begins.');
    if (!o.eta) return h('p', { class: 'muted' }, 'The shop will set your ready time soon.');
    return h('div', {}, h('p', { class: 'muted' }, 'Expected ready'), h('p', { class: 'eta' }, fmt(o.eta), ' (', rel(o.eta), ')'), o.etaNote ? h('p', {}, o.etaNote) : null);
  }
  function money(o) {
    const rows = [['Advance', inr(o.advance) + (o.payment.status === 'paid' ? ' paid' : ' due')]];
    if (o.total != null) { rows.push(['Total', inr(o.total)]); rows.push(['Balance', o.balancePaid ? 'Paid' : inr(Math.max(0, o.total - o.advance)) + ' at collection']); }
    return h('dl', { class: 'kv' }, rows.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
  }
  const history = (o) => h('ul', { class: 'hist' }, [...o.history].reverse().map((x) => h('li', {}, x.text, h('time', {}, fmtShort(x.t) + (x.by ? ' · ' + x.by : '')))));

  /* ---------- client: list + new ---------- */
  function clientList() {
    const list = orders.length ? h('div', { class: 'orders' }, orders.map((o) => h('a', { class: 'ocard', href: '#order/' + o.id },
      h('b', {}, o.serviceName), pill(o),
      h('span', { class: 'muted' }, o.id + ' · ' + fmtShort(o.created)),
      h('span', {}, o.status === 'awaiting_advance' ? 'Pay ' + inr(o.advance) + ' to start' : o.eta && o.status !== 'completed' ? 'Ready ' + rel(o.eta) : '')))) :
      h('div', { class: 'panel' }, h('h2', {}, 'No orders yet'), h('p', { class: 'muted' }, 'Choose a service, describe the job and pay a small advance. Your tracker appears here.'), h('p', {}, h('a', { class: 'btn', href: '#new' }, 'Place your first order')));
    app.replaceChildren(h('div', { class: 'row between' }, h('div', {}, h('h1', {}, 'Hi ' + me.name.split(' ')[0]), h('p', { class: 'muted' }, 'Your orders')), h('a', { class: 'btn', href: '#new' }, 'New order')), list);
  }

  function newOrder(slug) {
    if (!meta.acceptingOrders) {
      app.replaceChildren(h('h1', {}, 'Orders are paused'), h('div', { class: 'panel' }, h('p', {}, meta.pauseMessage || 'The shop is not taking online orders right now.'), h('p', { class: 'row' }, meta.shop.phone ? h('a', { class: 'btn', href: 'tel:' + meta.shop.phone }, 'Call the shop') : null, h('a', { class: 'btn ghost', href: '#orders' }, 'My orders'))));
      return;
    }
    const sel = h('select', { id: 'service', required: true },
      h('option', { value: '' }, 'Choose a service'),
      ['design', 'print'].map((g) => h('optgroup', { label: g === 'design' ? 'Design' : 'Printing' }, services.filter((s) => s.group === g).map((s) => h('option', { value: s.slug, selected: s.slug === slug }, s.name)))));
    const advNote = h('p', { class: 'hint' });
    const radio = (value, label) => h('label', { class: 'check' }, h('input', { type: 'radio', name: 'design', value, onchange: () => upd() }), label);
    const designBox = h('fieldset', {}, h('legend', {}, 'Do you need a design made?'), radio('needed', 'Yes, design it for me'), radio('ready', 'No, I have a file to print'));
    const fileLabel = h('label', { for: 'files' });
    const fileInput = h('input', { id: 'files', type: 'file', multiple: true, accept: '.jpg,.jpeg,.png,.webp,.heic,.pdf,.cdr,.psd,.ai' });
    const fileHint = h('p', { class: 'hint' });
    const detailsLabel = h('label', { for: 'details' });
    const details = h('textarea', { id: 'details', maxlength: '1500' });
    const fileBox = h('div', {}, fileLabel, fileInput, fileHint);
    const picked = () => services.find((x) => x.slug === sel.value);
    const design = () => designBox.querySelector('input:checked')?.value || '';
    function upd() {
      const s = picked(), photo = s?.upload === 'photo', ready = design() === 'ready';
      advNote.textContent = s ? `Advance to pay now: ${inr(s.advance)}. Work starts after it is confirmed.` : '';
      designBox.hidden = !s || s.group !== 'print' || photo;
      // print jobs: the upload appears only after the client answers "No"
      fileBox.hidden = !designBox.hidden && !ready;
      fileLabel.textContent = photo ? 'Upload your photo' : !designBox.hidden && ready ? 'Upload what to print' : 'Photos or reference files (optional)';
      fileHint.textContent = 'JPG, PNG, PDF, CDR, PSD or AI. Up to 5 files, 25 MB each.';
      detailsLabel.textContent = photo || (!designBox.hidden && ready) ? 'Notes (size, finish, anything else)' : 'What do you need?';
      details.placeholder = photo ? 'Frame size and style, e.g. 12x18 inch, black' : 'Size, text to print, colours, paper type';
    }
    sel.addEventListener('change', upd);
    const err = h('p', { class: 'err', role: 'alert' });
    const submit = h('button', { class: 'btn', type: 'submit' }, 'Place order');
    const today = new Date().toISOString().slice(0, 10);
    const uploaded = new Map(); // keeps finished uploads if the order needs a retry
    async function upload(file) {
      if (uploaded.has(file)) return uploaded.get(file);
      const u = await api('POST', '/api/uploads', { name: file.name, size: file.size });
      const res = await fetch(u.url, { method: 'PUT', headers: { 'Content-Type': u.type }, body: file });
      if (!res.ok) throw new Error(`Could not upload ${file.name}. Check your connection and try again.`);
      uploaded.set(file, u.token);
      return u.token;
    }
    const form = h('form', { novalidate: true, onsubmit: async (e) => {
      e.preventDefault(); err.textContent = '';
      const list = fileBox.hidden ? [] : [...fileInput.files];
      if (!picked()) { err.textContent = 'Choose a service.'; return; }
      if (!designBox.hidden && !design()) { err.textContent = 'Choose whether you need a design made.'; return; }
      if (!designBox.hidden && design() === 'ready' && !list.length) { err.textContent = 'Upload the file you want printed.'; return; }
      if (list.length > 5) { err.textContent = 'Attach up to 5 files.'; return; }
      if (picked().upload === 'photo' && !list.length) { err.textContent = 'Upload the photo you want framed.'; return; }
      submit.disabled = true;
      try {
        const tokens = [];
        for (const [i, file] of list.entries()) { submit.textContent = `Uploading ${i + 1} of ${list.length}…`; tokens.push(await upload(file)); }
        submit.textContent = 'Placing order…';
        const r = await api('POST', '/api/orders', { service: sel.value, quantity: $('#qty').value, neededBy: $('#need').value, details: details.value, design: design(), files: tokens });
        await loadOrders(); toast('Order placed. Now pay the advance.'); go('#order/' + r.order.id);
      } catch (x) { err.textContent = x.message; submit.disabled = false; submit.textContent = 'Place order'; }
    } },
      h('label', { for: 'service' }, 'Service'), sel, advNote, designBox, fileBox,
      h('div', { class: 'grid2' }, h('div', {}, h('label', { for: 'qty' }, 'Quantity'), h('input', { id: 'qty', placeholder: 'e.g. 500 cards, 1 frame' })),
        h('div', {}, h('label', { for: 'need' }, 'Needed by (optional)'), h('input', { id: 'need', type: 'date', min: today }))),
      detailsLabel, details,
      err, h('p', { class: 'row' }, submit, h('a', { class: 'btn ghost', href: '#orders' }, 'Cancel')));
    app.replaceChildren(h('h1', {}, 'New order'), h('p', { class: 'muted' }, 'You will pay the advance on the next screen.'), h('div', { class: 'panel' }, form));
    upd();
  }

  /* ---------- client review ---------- */
  async function reviewView() {
    const d = await api('GET', '/api/testimonials/mine');
    const title = h('h1', {}, 'Write a review');
    if (!d.canPost) { app.replaceChildren(title, h('div', { class: 'panel' }, h('p', {}, 'You can write a review after you have collected an order.'), h('p', {}, h('a', { class: 'btn', href: '#orders' }, 'My orders')))); return; }
    const text = h('textarea', { id: 'rtext', maxlength: '600' }, d.testimonial?.text || '');
    const err = h('p', { class: 'err', role: 'alert' });
    // shown to every reviewer, whatever rating they gave
    const google = (url) => url ? h('div', { class: 'panel' }, h('h2', {}, 'Post it on Google too'), h('p', {}, 'Google only accepts reviews from your own account. Copy your text, then paste it on Google and choose your stars.'),
      h('p', { class: 'row' }, h('button', { class: 'btn ghost', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(text.value); toast('Copied.'); } catch { text.select(); toast('Select and copy your text.', true); } } }, 'Copy my review'),
        h('a', { class: 'btn', href: url, target: '_blank', rel: 'noopener' }, 'Open Google review'))) : null;
    const stars = h('fieldset', {}, h('legend', {}, 'Your rating'), h('div', { class: 'rate' }, [1, 2, 3, 4, 5].map((n) => h('label', {}, h('input', { type: 'radio', name: 'rating', value: String(n), checked: d.testimonial?.rating === n }), n + ' ★'))));
    const after = h('div', {}, d.testimonial ? google(d.reviewUrl) : null);
    const form = h('form', { novalidate: true, onsubmit: async (e) => {
      e.preventDefault(); err.textContent = '';
      try {
        const r = await api('POST', '/api/testimonials', { rating: Number(stars.querySelector('input:checked')?.value), text: text.value });
        toast('Thank you. It will appear on the website after the shop approves it.');
        after.replaceChildren(google(r.reviewUrl) || '');
      } catch (x) { err.textContent = x.message; }
    } }, stars, h('label', { for: 'rtext' }, 'Your experience'), text, h('p', { class: 'hint' }, 'Your first name, service and review are shown on the website.'), err, h('p', {}, h('button', { class: 'btn', type: 'submit' }, d.testimonial ? 'Update review' : 'Post review')));
    app.replaceChildren(title, h('div', { class: 'panel' }, form), after);
  }

  /* ---------- admin: reviews ---------- */
  async function reviewsAdmin() {
    const { testimonials } = await api('GET', '/api/admin/testimonials');
    app.replaceChildren(h('h1', {}, 'Reviews'), h('p', { class: 'muted' }, 'Approved reviews appear on the home page.'),
      ...(testimonials.length ? testimonials.map((t) => h('div', { class: 'panel' }, h('h2', {}, `${t.name}, ${t.rating} of 5`), h('p', { class: 'muted' }, t.serviceName + ' · ' + fmtShort(t.created)), h('p', {}, t.text),
        h('p', {}, h('button', { class: t.approved ? 'btn small ghost' : 'btn small', type: 'button', onclick: async () => { try { await api('PATCH', '/api/admin/testimonials/' + t.id, { approved: !t.approved }); render(); } catch (x) { toast(x.message, true); } } }, t.approved ? 'Hide from website' : 'Approve'))))
        : [h('div', { class: 'panel' }, h('p', { class: 'muted' }, 'No reviews yet.'))]));
  }

  /* ---------- order files ---------- */
  function filesBlock(o) {
    if (!o.files.length) return null;
    return h('div', {}, h('p', { class: 'muted' }, 'Files'), h('p', { class: 'row' }, o.files.map((f, i) => h('button', { class: 'btn small ghost', type: 'button', onclick: async () => {
      try { const r = await api('GET', `/api/orders/${o.id}/files/${i}`); const a = h('a', { href: r.url, download: r.name }); document.body.append(a); a.click(); a.remove(); } catch (x) { toast(x.message, true); }
    } }, 'Download ' + f.name))));
  }

  /* ---------- order detail ---------- */
  function paymentPanelClient(o) {
    if (o.payment.status === 'paid') return h('div', { class: 'panel' }, h('h2', {}, 'Advance paid'), h('p', { class: 'muted' }, `${inr(o.advance)} received by ${o.payment.method === 'cash' ? 'cash' : 'UPI'}. The shop can start work.`));
    const box = h('div', { id: 'paybox' });
    const wrap = h('div', { class: 'panel' },
      h('h2', {}, 'Pay the advance: ' + inr(o.advance)),
      h('div', { class: 'banner' }, 'Work starts only after the advance is confirmed.'),
      box);
    const err = h('p', { class: 'err', role: 'alert' });
    const choose = () => box.replaceChildren(h('p', { class: 'row' },
      meta.pay.upi ? h('button', { class: 'btn', type: 'button', onclick: upi }, 'Pay by UPI') : null, meta.pay.cash ? h('button', { class: meta.pay.upi ? 'btn ghost' : 'btn', type: 'button', onclick: cash }, 'Pay in cash') : null), !meta.pay.upi && !meta.pay.cash ? h('p', { class: 'muted' }, 'The shop is not accepting online advance payments right now. Please call the shop.') : null, err);

    async function upi() {
      err.textContent = '';
      try {
        const r = await api('POST', `/api/orders/${o.id}/pay/upi`);
        if (!r.configured) { err.textContent = r.message; return; }
        const utr = h('input', { id: 'utr', placeholder: 'UPI transaction ID', autocomplete: 'off', inputmode: 'text' });
        box.replaceChildren(
          h('p', {}, 'Scan with any UPI app and pay exactly ', h('b', {}, inr(r.amount)), '.'),
          h('img', { class: 'qr', src: r.qr, alt: `UPI QR code for ${inr(r.amount)}` }),
          h('p', { class: 'hint' }, 'Paying to ', r.upiId),
          h('p', {}, h('a', { class: 'btn ghost small', href: r.link }, 'Open UPI app on this phone')),
          h('label', { for: 'utr' }, 'After paying, enter the transaction ID'), utr,
          h('p', { class: 'hint' }, 'Find it in your UPI app under payment details (also called UTR or reference number).'),
          err, h('p', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: async () => {
            err.textContent = '';
            try { await api('POST', `/api/orders/${o.id}/pay/upi/submit`, { utr: utr.value }); await loadOrders(); toast('Sent. The shop will confirm your payment.'); render(); } catch (x) { err.textContent = x.message; }
          } }, 'I have paid'), h('button', { class: 'btn ghost', type: 'button', onclick: choose }, 'Back')));
      } catch (x) { err.textContent = x.message; }
    }
    async function cash() {
      err.textContent = '';
      try { await api('POST', `/api/orders/${o.id}/pay/cash`); await loadOrders(); render(); } catch (x) { err.textContent = x.message; }
    }
    if (o.payment.status === 'upi_submitted') {
      box.replaceChildren(h('p', {}, 'You sent a UPI payment. The shop is checking it and will confirm soon. This page updates by itself.'),
        h('p', { class: 'row' }, h('button', { class: 'btn ghost small', type: 'button', onclick: choose }, 'Pay a different way')));
    } else if (o.payment.status === 'cash_code_issued') {
      const code = h('input', { id: 'code', inputmode: 'numeric', maxlength: '6', placeholder: '6-digit code', autocomplete: 'off' });
      box.replaceChildren(
        h('ol', { class: 'steps' }, h('li', {}, 'Go to the shop and pay ', h('b', {}, inr(o.advance)), ' in cash.'), h('li', {}, 'The owner shows you a 6-digit code on the shop panel.'), h('li', {}, 'Enter that code here.')),
        h('label', { for: 'code' }, 'Code from the shop'), code, err,
        h('p', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: async () => {
          err.textContent = '';
          try { await api('POST', `/api/orders/${o.id}/pay/cash/confirm`, { code: code.value }); await loadOrders(); toast('Advance confirmed. Work can start.'); render(); } catch (x) { err.textContent = x.message; }
        } }, 'Confirm payment'), h('button', { class: 'btn ghost', type: 'button', onclick: choose }, 'Pay by UPI instead')));
    } else choose();
    return wrap;
  }

  function staffPanel(o) {
    const err = h('p', { class: 'err', role: 'alert' });
    const parts = [];
    const act = async (method, url, body, msg) => { try { await api(method, url, body); await loadOrders(); toast(msg); render(); } catch (x) { toast(x.message, true); } };
    const paid = o.payment.status === 'paid', cancelled = o.status === 'cancelled';
    const patch = (body, msg) => act('PATCH', `/api/orders/${o.id}`, body, msg);

    /* payment */
    if (paid) {
      parts.push(h('div', { class: 'panel' }, h('h2', {}, 'Advance received'),
        h('p', { class: 'muted' }, `${inr(o.advance)} by ${o.payment.method === 'cash' ? 'cash' : 'UPI'}${o.payment.paidAt ? ' on ' + fmtShort(o.payment.paidAt) : ''}.`)));
    } else if (!cancelled) {
      const qrBox = h('div', { class: 'qrout' });
      const title = o.payment.status === 'upi_submitted' ? 'UPI payment to confirm' : o.payment.status === 'cash_code_issued' ? 'Cash advance code' : 'Advance not paid';
      const body = [];
      if (o.payment.status === 'upi_submitted') {
        body.push(h('p', {}, 'Client says they paid ', h('b', {}, inr(o.advance)), '. Transaction ID: ', h('b', {}, o.payment.utr)),
          h('p', { class: 'hint' }, 'Check this ID in your bank or UPI app before confirming.'),
          h('p', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: () => act('POST', `/api/orders/${o.id}/payment/verify`, { approve: true }, 'Payment confirmed.') }, 'Payment received'),
            h('button', { class: 'btn ghost', type: 'button', onclick: () => act('POST', `/api/orders/${o.id}/payment/verify`, { approve: false }, 'Marked as not received.') }, 'Not received')));
      } else if (o.payment.status === 'cash_code_issued') {
        body.push(h('p', {}, 'Take ', h('b', {}, inr(o.advance)), ' in cash from ', o.client.name, ', then show them this code:'),
          h('p', {}, h('span', { class: 'code' }, o.payment.cashCode)),
          h('p', { class: 'hint' }, 'Show it only after you have the cash. The client types it in to confirm.'));
      } else {
        body.push(h('p', { class: 'muted' }, `Work cannot start until the ${inr(o.advance)} advance is paid.`));
      }
      body.push(h('p', { class: 'row' },
        h('button', { class: 'btn small', type: 'button', onclick: () => { if (confirm(`Record ${inr(o.advance)} as received in cash?`)) act('POST', `/api/orders/${o.id}/payment/manual`, { method: 'cash' }, 'Cash advance recorded.'); } }, 'Cash received at counter'),
        h('button', { class: 'btn small ghost', type: 'button', onclick: async () => {
          try { const r = await api('POST', `/api/orders/${o.id}/staff-qr`); qrBox.replaceChildren(h('img', { class: 'qr', src: r.qr, alt: `UPI QR for ${inr(r.amount)}` }), h('p', { class: 'hint' }, `Customer scans and pays ${inr(r.amount)} to ${r.upiId}.`),
            h('p', {}, h('button', { class: 'btn small', type: 'button', onclick: () => { if (confirm('Only confirm after the money shows in your UPI app. Record as received?')) act('POST', `/api/orders/${o.id}/payment/manual`, { method: 'upi' }, 'UPI advance recorded.'); } }, 'UPI received'))); } catch (x) { toast(x.message, true); } } }, 'Show UPI QR'),
        o.payment.status !== 'cash_code_issued' ? h('button', { class: 'btn small ghost', type: 'button', onclick: () => act('POST', `/api/orders/${o.id}/payment/reissue-code`, {}, 'Cash code issued. Show it after taking cash.') }, 'Give cash code') : h('button', { class: 'btn small ghost', type: 'button', onclick: () => act('POST', `/api/orders/${o.id}/payment/reissue-code`, {}, 'New code issued.') }, 'New code')), qrBox);
      parts.push(h('div', { class: 'panel' }, h('h2', {}, title), body));
    }

    /* quick status */
    if (paid && !cancelled && o.status !== 'completed') {
      const flow = [['received', 'Received'], ['designing', 'Designing'], ['proof', 'Proof'], ['printing', 'Printing'], ['ready', 'Ready'], ['completed', 'Collected']];
      parts.push(h('div', { class: 'panel' }, h('h2', {}, 'Move this order'),
        h('div', { class: 'qs' }, flow.map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(o.status === k), onclick: () => o.status !== k && patch({ status: k }, 'Status: ' + l) }, l)),
          h('button', { type: 'button', class: 'dangerq', onclick: () => { const r = prompt('Why is this order being cancelled?'); if (r !== null) patch({ status: 'cancelled', cancelReason: r }, 'Order cancelled.'); } }, 'Cancel order'))));
    }

    /* edit form */
    const status = h('select', { id: 'st', disabled: !paid && o.status === 'awaiting_advance' },
      (!paid ? [['awaiting_advance', 'Waiting for advance']] : []).concat(['received', 'designing', 'proof', 'printing', 'ready', 'completed', 'cancelled'].map((k) => [k, STATUS_LABEL[k]])).map(([k, l]) => h('option', { value: k, selected: k === o.status }, l)));
    const local = (iso) => { if (!iso) return ''; const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
    parts.push(h('div', { class: 'panel' }, h('h2', {}, 'Edit order'),
      h('div', { class: 'grid2' },
        h('div', {}, h('label', { for: 'st' }, 'Status'), status, !paid ? h('p', { class: 'hint' }, 'Unlocks once the advance is paid.') : null),
        h('div', {}, h('label', { for: 'eta' }, 'Ready by'), h('input', { id: 'eta', type: 'datetime-local', value: local(o.eta) })),
        h('div', {}, h('label', { for: 'etan' }, 'Note for client'), h('input', { id: 'etan', maxlength: '200', value: o.etaNote || '', placeholder: 'e.g. Proof on WhatsApp by 4 pm' })),
        h('div', {}, h('label', { for: 'tot' }, 'Total price (₹)'), h('input', { id: 'tot', type: 'number', min: '0', inputmode: 'decimal', value: o.total ?? '' })),
        h('div', {}, h('label', { for: 'qty' }, 'Quantity'), h('input', { id: 'qty', maxlength: '40', value: o.quantity || '' }))),
      h('label', { for: 'det' }, 'Job details'), h('textarea', { id: 'det', maxlength: '1500' }, o.details),
      h('label', { for: 'snote' }, 'Private staff note (client cannot see)'), h('input', { id: 'snote', maxlength: '500', value: o.staffNote || '' }),
      h('label', { class: 'check' }, h('input', { id: 'bal', type: 'checkbox', checked: o.balancePaid }), 'Balance received'),
      err, h('p', {}, h('button', { class: 'btn', type: 'button', onclick: async () => {
        err.textContent = '';
        const body = { etaNote: $('#etan').value, staffNote: $('#snote').value, total: $('#tot').value, balancePaid: $('#bal').checked, quantity: $('#qty').value, details: $('#det').value, eta: $('#eta').value ? new Date($('#eta').value).toISOString() : '' };
        if (!status.disabled) body.status = status.value;
        try { await api('PATCH', `/api/orders/${o.id}`, body); await loadOrders(); toast('Saved.'); render(); } catch (x) { err.textContent = x.message; }
      } }, 'Save changes'))));
    return parts;
  }

  function orderView(id) {
    const o = orders.find((x) => x.id === id);
    if (!o) { app.replaceChildren(h('a', { class: 'back', href: isStaff() ? '#staff' : '#orders' }, '← Back'), h('h1', {}, 'Order not found')); return; }
    const staff = isStaff();
    app.replaceChildren(
      h('a', { class: 'back', href: staff ? '#staff' : '#orders' }, '← All orders'),
      h('div', { class: 'row between' }, h('div', {}, h('h1', {}, o.serviceName), h('p', { class: 'muted' }, o.id + ' · placed ' + fmtShort(o.created) + (staff ? ' · ' + o.client.name + ' · ' + o.client.phone : ''))), pill(o)),
      stepper(o),
      h('div', { class: 'panel' }, etaBlock(o)),
      ...(staff ? staffPanel(o) : [paymentPanelClient(o)]),
      h('div', { class: 'panel' }, h('h2', {}, 'Job details'),
        h('dl', { class: 'kv' }, h('dt', {}, 'Quantity'), h('dd', {}, o.quantity || 'Not given'), h('dt', {}, 'Needed by'), h('dd', {}, o.neededBy || 'Not given'), h('dt', {}, 'Design'), h('dd', {}, o.design === 'needed' ? 'Needs to be made' : o.design === 'ready' ? 'Client has a design' : 'Not applicable'), h('dt', {}, 'Details'), h('dd', {}, o.details || 'None')),
        filesBlock(o), money(o)),
      h('div', { class: 'panel' }, h('h2', {}, 'History'), history(o)));
  }

  /* ---------- staff list ---------- */
  function staffList(filter = { status: 'active', q: '' }) {
    const now = Date.now(), open = (o) => !['completed', 'cancelled'].includes(o.status);
    const match = (o) => (filter.status === 'active' ? open(o) : filter.status === 'attention' ? needsAttention(o) && o.status !== 'cancelled'
      : filter.status === 'overdue' ? ['received', 'designing', 'proof', 'printing'].includes(o.status) && o.eta && new Date(o.eta).getTime() < now
      : filter.status === 'all' || o.status === filter.status) &&
      (!filter.q || (o.id + o.client.name + o.client.phone + o.serviceName).toLowerCase().includes(filter.q.toLowerCase()));
    const rows = orders.filter(match);
    const attn = orders.filter((o) => needsAttention(o) && o.status !== 'cancelled').length;
    const st = h('select', { 'aria-label': 'Filter by status', onchange: (e) => staffList({ ...filter, status: e.target.value }) },
      [['active', 'Open orders'], ['attention', `Payments to handle (${attn})`], ['overdue', 'Overdue'], ['all', 'All'], ...Object.entries(STATUS_LABEL)].map(([k, l]) => h('option', { value: k, selected: k === filter.status }, l)));
    const q = h('input', { type: 'search', placeholder: 'Search name, phone, order ID', 'aria-label': 'Search orders', value: filter.q, onchange: (e) => staffList({ ...filter, q: e.target.value }) });
    const exp = me.role === 'admin' ? h('button', { class: 'btn small ghost', type: 'button', onclick: async () => {
      try { const r = await fetch('/api/orders-export', { credentials: 'same-origin' }); if (!r.ok) throw new Error('Export failed.'); const blob = await r.blob(); const a = h('a', { href: URL.createObjectURL(blob), download: 'gaur-graphics-orders.csv' }); document.body.append(a); a.click(); a.remove(); } catch (x) { toast(x.message, true); } } }, 'Export CSV') : null;
    app.replaceChildren(
      h('div', { class: 'row between' }, h('div', {}, h('h1', {}, 'Orders'), h('p', { class: 'muted' }, `${rows.length} shown. ${attn ? attn + ' waiting on a payment step.' : 'No payments waiting.'}`)), exp),
      h('div', { class: 'filters' }, st, q),
      rows.length ? h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['Order', 'Client', 'Service', 'Advance', 'Status', 'Ready by'].map((t) => h('th', {}, t)))),
        h('tbody', {}, rows.map((o) => h('tr', {},
          h('td', { 'data-l': 'Order' }, h('a', { href: '#order/' + o.id }, o.id)), h('td', { 'data-l': 'Client' }, o.client.name, h('br'), h('span', { class: 'muted' }, o.client.phone)),
          h('td', { 'data-l': 'Service' }, o.serviceName),
          h('td', { 'data-l': 'Advance' }, o.payment.status === 'paid' ? h('span', { class: 'pill ok' }, 'Paid') : o.payment.status === 'cash_code_issued' ? h('span', { class: 'pill warn' }, 'Cash code') : o.payment.status === 'upi_submitted' ? h('span', { class: 'pill warn' }, 'Verify UPI') : h('span', { class: 'pill bad' }, 'Unpaid')),
          h('td', { 'data-l': 'Status' }, pill(o)), h('td', { 'data-l': 'Ready by' }, o.eta ? fmt(o.eta) : '–'))))) : h('div', { class: 'panel' }, h('p', { class: 'muted' }, 'No orders match. Change the filter or wait for new orders; this list refreshes by itself.')));
    staffList.filter = filter;
  }

  /* ---------- admin dashboard ---------- */
  async function dashView() {
    const d = await api('GET', '/api/admin/stats'), c = d.counts, m = d.money;
    const dt = (label, val, href) => h('a', { class: 'dt', href }, h('b', {}, val), h('span', {}, label));
    const mini = (title, list, empty) => h('div', { class: 'panel' }, h('h2', {}, title),
      list.length ? h('ul', { class: 'mini' }, list.map((o) => h('li', {}, h('a', { href: '#order/' + o.id }, h('b', {}, o.serviceName), h('span', { class: 'muted' }, ' ' + o.client.name)), h('span', { class: 'muted' }, o.eta ? fmtShort(new Date(o.eta).getTime()) : STATUS_LABEL[o.status])))) : h('p', { class: 'muted' }, empty));
    app.replaceChildren(
      h('h1', {}, 'Hello ' + me.name.split(' ')[0]), h('p', { class: 'muted' }, 'Here is the shop right now.'),
      h('div', { class: 'dts' },
        dt('Payments to handle', c.paymentActions, '#staff/attention'), dt('In progress', c.inProgress, '#staff/active'), dt('Ready to collect', c.ready, '#staff/ready'),
        dt('Overdue', c.overdue, '#staff/overdue'), dt('Waiting for advance', c.awaitingAdvance, '#staff/awaiting_advance'),
        dt('Advance collected this month', inr(m.advanceMonth), '#staff/all'), dt('Orders this month', m.ordersMonth, '#staff/all'), dt('Customers', c.clients, '#staff/all')),
      mini('Needs your action', d.lists.attention, 'No payments are waiting.'),
      mini('Overdue', d.lists.overdue, 'Nothing is late.'),
      mini('Due in the next 48 hours', d.lists.dueSoon, 'Nothing due soon.'),
      mini('Ready to collect', d.lists.ready, 'Nothing is waiting for pickup.'));
  }

  async function teamView() {
    const { staff } = await api('GET', '/api/staff');
    const err = h('p', { class: 'err', role: 'alert' });
    const form = h('form', { novalidate: true, onsubmit: async (e) => { e.preventDefault(); err.textContent = ''; const d = Object.fromEntries(new FormData(form));
      try { await api('POST', '/api/staff', d); toast('Staff account created.'); render(); } catch (x) { err.textContent = x.message; } } },
      h('div', { class: 'grid2' }, h('div', {}, h('label', { for: 'sn' }, 'Name'), h('input', { id: 'sn', name: 'name' })), h('div', {}, h('label', { for: 'se' }, 'Email (their login)'), h('input', { id: 'se', name: 'email', type: 'email' })),
        h('div', {}, h('label', { for: 'sp' }, 'Mobile (optional)'), h('input', { id: 'sp', name: 'phone', type: 'tel' })), h('div', {}, h('label', { for: 'spw' }, 'Temporary password'), h('input', { id: 'spw', name: 'password', type: 'text', autocomplete: 'off' }))),
      err, h('p', {}, h('button', { class: 'btn', type: 'submit' }, 'Add staff member')));
    app.replaceChildren(h('h1', {}, 'Staff'), h('p', { class: 'muted' }, 'Staff can see all orders, confirm payments and update progress. Only you can add staff or change settings.'),
      h('div', { class: 'panel' }, h('h2', {}, 'Add staff'), form),
      h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['Name', 'Login', 'Role', ''].map((t) => h('th', {}, t)))),
        h('tbody', {}, staff.map((u) => h('tr', {}, h('td', { 'data-l': 'Name' }, u.name), h('td', { 'data-l': 'Login' }, u.email), h('td', { 'data-l': 'Role' }, u.role),
          h('td', {}, u.role === 'staff' ? h('button', { class: 'btn small ghost', type: 'button', onclick: async () => { await api('PATCH', '/api/staff/' + u.id, { active: u.active === false }); render(); } }, u.active === false ? 'Enable' : 'Disable') : ''))))));
  }
  async function settingsView(tab = 'pay') {
    const s = await api('GET', '/api/settings');
    const err = h('p', { class: 'err', role: 'alert' });
    const save = async (body, msg = 'Settings saved.') => { err.textContent = ''; try { await api('PUT', '/api/settings', body); toast(msg); } catch (x) { err.textContent = x.message; } };
    const chk = (label, val) => { const i = h('input', { type: 'checkbox', checked: val }); return { i, el: h('label', { class: 'check' }, i, label) }; };
    const field = (id, label, val, extra = {}) => { const i = h('input', { id, value: val ?? '', autocomplete: 'off', ...extra }); return { i, el: h('div', {}, h('label', { for: id }, label), i, extra.hint ? h('p', { class: 'hint' }, extra.hint) : null) }; };
    const numTable = (obj, title, unit, max) => {
      const inputs = {};
      const rows = ['design', 'print'].flatMap((g) => [h('tr', { class: 'grp' }, h('th', { colspan: '2' }, g === 'design' ? 'Design' : 'Printing')),
        ...s.services.filter((x) => x.group === g).map((x) => { const i = h('input', { type: 'number', min: '0', max: String(max), value: obj[x.slug], 'aria-label': `${title} for ${x.name}` }); inputs[x.slug] = i; return h('tr', {}, h('td', { 'data-l': 'Service' }, x.name), h('td', { 'data-l': unit }, i)); })]);
      const bulk = h('input', { type: 'number', min: '0', max: String(max), placeholder: 'Same for all', 'aria-label': 'Set every service to this value', class: 'bulk' });
      return { values: () => Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.value])),
        el: h('div', {}, h('p', { class: 'row' }, bulk, h('button', { class: 'btn small ghost', type: 'button', onclick: () => { if (bulk.value !== '') Object.values(inputs).forEach((i) => (i.value = bulk.value)); } }, 'Apply to all')),
          h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, h('th', {}, 'Service'), h('th', {}, unit))), h('tbody', {}, rows))) };
    };
    const tabBtn = (k, l) => h('button', { type: 'button', 'aria-pressed': String(tab === k), onclick: () => settingsView(k) }, l);
    let body;

    if (tab === 'pay') {
      const up = chk('Accept UPI (QR code) payments', s.acceptUpi), ca = chk('Accept cash payments (the customer enters a code you show them)', s.acceptCash);
      const upi = field('upi', 'Your UPI ID', s.upiId, { placeholder: 'name@bank' }), upn = field('upn', 'Name shown in the UPI app', s.upiName);
      const tbl = numTable(s.advance, 'Advance', 'Advance (₹)', 100000);
      const qrOut = h('div', { class: 'qrout' });
      body = [
        h('div', { class: 'panel' }, h('h2', {}, 'Payment methods'), h('p', { class: 'muted' }, 'Customers must pay an advance before work starts. Keep at least one method on.'), up.el, ca.el,
          h('div', { class: 'grid2' }, upi.el, upn.el)),
        h('div', { class: 'panel' }, h('h2', {}, 'Your shop QR'), h('p', { class: 'muted' }, 'Print this and keep it at the counter. Customers who order online get a separate QR with the exact advance amount.'),
          h('p', { class: 'row' }, h('button', { class: 'btn small', type: 'button', onclick: async () => {
            try { await api('PUT', '/api/settings', { upiId: upi.i.value, upiName: upn.i.value }); const r = await api('GET', '/api/settings/qr');
              qrOut.replaceChildren(h('img', { class: 'qr', src: r.qr, alt: 'Shop UPI QR code' }), h('p', {}, h('b', {}, r.name), ' · ', r.upiId), h('p', {}, h('a', { class: 'btn small ghost', href: r.qr, download: 'gaur-graphics-upi-qr.png' }, 'Download QR'), ' ', h('button', { class: 'btn small ghost', type: 'button', onclick: () => print() }, 'Print')));
            } catch (x) { err.textContent = x.message; } } }, 'Show my shop QR')), qrOut),
        h('div', { class: 'panel' }, h('h2', {}, 'Advance for each service'), h('p', { class: 'muted' }, 'The amount a customer pays up front. Starting values are placeholders: set your own.'), tbl.el),
        err, h('p', {}, h('button', { class: 'btn', type: 'button', onclick: () => save({ upiId: upi.i.value, upiName: upn.i.value, acceptUpi: up.i.checked, acceptCash: ca.i.checked, advance: tbl.values() }) }, 'Save payment settings'))];
    } else if (tab === 'orders') {
      const acc = chk('Accept new online orders', s.acceptingOrders), msg = field('pm', 'Message shown when orders are paused', s.pauseMessage, { maxlength: '200', placeholder: 'e.g. Closed for Diwali until 5 Nov. Call us for urgent work.' });
      const tbl = numTable(s.leadDays, 'Days to finish', 'Days to finish', 90);
      body = [
        h('div', { class: 'panel' }, h('h2', {}, 'Taking orders'), acc.el, msg.el),
        h('div', { class: 'panel' }, h('h2', {}, 'Usual time to finish'), h('p', { class: 'muted' }, 'When an advance is confirmed, the ready time is filled in automatically this many days ahead. Staff can still change it on each order. Use 0 to leave it empty.'), tbl.el),
        err, h('p', {}, h('button', { class: 'btn', type: 'button', onclick: () => save({ acceptingOrders: acc.i.checked, pauseMessage: msg.i.value, leadDays: tbl.values() }) }, 'Save order settings'))];
    } else if (tab === 'shop') {
      const f = (id, l, v, e) => field(id, l, v, e);
      const ph = f('sp', 'Phone', s.shop.phoneRaw, { placeholder: s.shop.defaults.phone }), wa = f('sw', 'WhatsApp number', s.shop.whatsappRaw, { placeholder: 'Same as phone' });
      const em = f('se', 'Email', s.shop.email === s.shop.defaults.email ? '' : s.shop.email, { placeholder: s.shop.defaults.email });
      const rv = f('sr', 'Google review link', s.shop.reviewUrl, { placeholder: 'https://g.page/r/…/review' });
      const ad = f('sa', 'Address', s.shop.address === s.shop.defaults.address ? '' : s.shop.address, { placeholder: s.shop.defaults.address, maxlength: '160' });
      const ho = f('sh', 'Opening hours', s.shop.hours, { placeholder: 'e.g. Mon to Sat, 10 am to 8 pm', maxlength: '160' });
      const an = f('sn', 'Notice on the home page', s.shop.announcement, { placeholder: 'e.g. Wedding card orders open for the season', maxlength: '160' });
      body = [
        h('div', { class: 'panel' }, h('h2', {}, 'Shop details'), h('p', { class: 'muted' }, 'These appear in the contact section, the chat assistant and the call buttons. Leave a field empty to use the default shown in grey.'),
          h('div', { class: 'grid2' }, ph.el, wa.el, em.el, ad.el, ho.el, an.el, rv.el)),
        err, h('p', {}, h('button', { class: 'btn', type: 'button', onclick: () => save({ shop: { phone: ph.i.value, whatsapp: wa.i.value, email: em.i.value, address: ad.i.value, hours: ho.i.value, announcement: an.i.value, reviewUrl: rv.i.value } }) }, 'Save shop details'))];
    } else {
      body = [h('div', { class: 'panel' }, h('h2', {}, 'Signed in'), h('p', { class: 'muted' }, `${me.name}, ${me.email}`)), h('div', { class: 'panel' }, h('h2', {}, 'Change my password'), pwForm())];
    }
    app.replaceChildren(h('h1', {}, 'Settings'), h('div', { class: 'tabs set-tabs', role: 'group', 'aria-label': 'Settings sections' }, tabBtn('pay', 'Payments and QR'), tabBtn('orders', 'Orders'), tabBtn('shop', 'Shop details'), tabBtn('account', 'Account')), ...body);
  }

  function pwForm() {
    const err = h('p', { class: 'err', role: 'alert' });
    const cur = h('input', { type: 'password', autocomplete: 'current-password', 'aria-label': 'Current password', placeholder: 'Current password' });
    const nxt = h('input', { type: 'password', autocomplete: 'new-password', 'aria-label': 'New password', placeholder: 'New password (8+ characters)' });
    return h('div', {}, cur, h('div', { class: 'hint' }), nxt, err, h('p', {}, h('button', { class: 'btn small', type: 'button', onclick: async () => { err.textContent = ''; try { await api('POST', '/api/me/password', { current: cur.value, next: nxt.value }); cur.value = nxt.value = ''; toast('Password changed.'); } catch (x) { err.textContent = x.message; } } }, 'Change password')));
  }

  /* ---------- router ---------- */
  async function render() {
    renderNav();
    const [route, arg] = location.hash.replace(/^#/, '').split('/');
    if (!me) return authView(route === 'signup' || route === 'new' ? 'signup' : 'login');
    try {
      if (isStaff()) {
        if (route === 'order') return orderView(arg);
        if (route === 'team' && me.role === 'admin') return await teamView();
        if (route === 'settings' && me.role === 'admin') return await settingsView();
        if (route === 'reviews' && me.role === 'admin') return await reviewsAdmin();
        if (route === 'staff') return staffList(arg ? { status: arg, q: '' } : staffList.filter);
        return await dashView();
      }
      if (route === 'new') return newOrder(arg);
      if (route === 'review') return await reviewView();
      if (route === 'order') return orderView(arg);
      return clientList();
    } catch (e) { toast(e.message, true); }
    app.focus({ preventScroll: true });
  }

  async function boot() {
    const s = await api('GET', '/api/services'); services = s.services; meta = { acceptingOrders: s.acceptingOrders, pauseMessage: s.pauseMessage, pay: s.pay, shop: s.shop };
    if (me) await loadOrders();
  }
  addEventListener('hashchange', () => { render(); scrollTo(0, 0); });

  // refresh order data in the background, but never while someone is typing
  setInterval(async () => {
    if (!me || document.hidden || !['staff', 'orders', 'order', 'dash', ''].includes(location.hash.replace(/^#/, '').split('/')[0])) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) return;
    try { await loadOrders(); render(); } catch (e) { if (e.status === 401) { me = null; render(); } }
  }, 20000);

  (async () => {
    try { me = (await api('GET', '/api/me')).user; } catch { me = null; }
    try { await boot(); } catch {}
    render();
  })();
})();
