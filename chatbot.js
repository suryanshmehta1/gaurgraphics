/* Gaur assistant: rule-based, runs entirely in the browser. No network, no AI API.
   It knows the shop's services, how ordering and the advance work, and replies in
   English or Hinglish depending on how the visitor writes. */
(() => {
  const SHOP = { phone: '+919660590284', phoneShow: '+91 96605 90284', addr: 'Opp. Pal Balaji Temple, Jodhpur', mail: 'gaurgraphics01@gmail.com', hours: '', wa: '919660590284', open: true, pause: '', upi: true, cash: true };

  // slug, name, extra words people use (English, Hinglish, Hindi)
  const SV = [
    ['logo-design', 'Logo design', 'logo lago'], ['branding', 'Branding', 'brand identity'],
    ['catalogue-design', 'Catalogue design', 'catalog catalogue'], ['social-media-design', 'Social media design', 'social instagram facebook post story reel creative'],
    ['brochure-design', 'Brochure design', 'brochure pamphlet leaflet'], ['label-design', 'Label design', 'label design'],
    ['packaging-design', 'Packaging design', 'packaging pack box pouch'], ['poster-design', 'Poster design', 'poster'],
    ['tshirt-design', 'T-shirt design', 'tshirt t-shirt shirt'], ['cup-design', 'Cup design', 'cup mug'],
    ['name-plate-design', 'Name plate design', 'nameplate name plate'], ['photo-design', 'Photo design', 'photo editing collage'],
    ['wedding-card-printing', 'Wedding card printing', 'wedding shadi shaadi vivah invitation card'], ['flex-printing', 'Flex printing', 'flex hoarding'],
    ['visiting-card-printing', 'Visiting card printing', 'visiting business card'], ['product-label-printing', 'Product label printing', 'product label sticker'],
    ['id-card-printing', 'ID card printing', 'id card identity lanyard'], ['vinyl-printing', 'Vinyl printing', 'vinyl vinayl sticker'],
    ['led-board', 'LED board', 'led board bord sign'], ['letterhead-printing', 'Letterhead printing', 'letterhead letter head'],
    ['bill-book-printing', 'Bill book printing', 'bill book invoice receipt'], ['label-printing', 'Label printing', 'label roll'],
    ['customized-gifts', 'Customised gifts', 'gift customized customised personalised'], ['photo-frame', 'Photo frames', 'frame photo frame'],
    ['banner-printing', 'Banner printing', 'banner']
  ].map(([slug, name, words]) => ({ slug, name, words: words.split(' ') }));
  const advance = {};   // filled from the server if reachable; otherwise the bot speaks generally

  const $ = (s) => document.querySelector(s);
  const fab = $('#chatFab'), box = $('#chat'), log = $('#chatLog'), quick = $('#chatQuick'), form = $('#chatForm'), input = $('#chatInput');
  if (!fab) return;

  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
  const mem = { name: store.get('gg_name') || '', lang: 'en', service: null, greeted: false };

  fetch('/api/services').then((r) => r.json()).then((d) => {
    d.services.forEach((s) => { advance[s.slug] = s.advance; });
    if (d.shop) { SHOP.phone = d.shop.phone; SHOP.phoneShow = d.shop.phoneDisplay; SHOP.addr = d.shop.address; SHOP.mail = d.shop.email; SHOP.hours = d.shop.hours || ''; SHOP.wa = String(d.shop.whatsapp).replace(/\D/g, '').replace(/^(\d{10})$/, '91$1'); }
    SHOP.open = d.acceptingOrders !== false; SHOP.pause = d.pauseMessage || '';
    if (d.pay) { SHOP.upi = !!d.pay.upi; SHOP.cash = !!d.pay.cash; }
  }).catch(() => {});

  /* ---------- language + tokens ---------- */
  const HINGLISH = /\b(kya|kaise|kitna|kitne|kab|hai|hain|chahiye|karna|karni|mujhe|mera|meri|aap|aapka|batao|bataiye|paisa|paise|kharcha|dukan|kahan|kahaan|nahi|haan|ji|bhai|bhaiya|shadi|jaldi|din|ghanta|rate|bhav|kitna)\b/i;
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9\u0900-\u097f\s-]/g, ' ').replace(/\s+/g, ' ').trim();
  const has = (t, words) => words.some((w) => (w.includes(' ') ? t.includes(w) : new RegExp('(^|\\s)' + w + '(\\s|$)').test(t)));
  const score = (t, words) => words.reduce((n, w) => n + (t.includes(w) ? (w.length > 4 ? 2 : 1) : 0), 0);
  const pick = (en, hi) => (mem.lang === 'hi' && hi ? hi : en);

  function findService(t) {
    let best = null, bs = 0;
    for (const s of SV) {
      let sc = 0;
      if (t.includes(s.name.toLowerCase())) sc += 5;
      for (const w of s.words) if (t.includes(w)) sc += w.length > 3 ? 2 : 1;
      if (sc > bs) { bs = sc; best = s; }
    }
    return bs >= 2 ? best : null;
  }
  const hiService = /(विजिटिंग|कार्ड)/;
  const devanagari = (t) => {
    if (/विजिटिंग/.test(t)) return SV.find((s) => s.slug === 'visiting-card-printing');
    if (/शादी|विवाह/.test(t)) return SV.find((s) => s.slug === 'wedding-card-printing');
    if (/फ्लेक्स/.test(t)) return SV.find((s) => s.slug === 'flex-printing');
    if (/लोगो/.test(t)) return SV.find((s) => s.slug === 'logo-design');
    return null;
  };

  /* ---------- actions ---------- */
  const A = {
    order: (slug) => ({ label: slug ? 'Order this' : 'Place an order', href: '/portal#new' + (slug ? '/' + slug : '') }),
    track: () => ({ label: 'Track my order', href: '/portal' }),
    call: () => ({ label: 'Call the shop', href: 'tel:' + SHOP.phone }),
    page: (s) => ({ label: s.name, href: '/services/' + s.slug }),
    wa: (text) => ({ label: 'WhatsApp the shop', href: 'https://wa.me/' + SHOP.wa + '?text=' + encodeURIComponent(text) }),
    map: () => ({ label: 'Open map', href: 'https://www.google.com/maps/search/?api=1&query=Pal+Balaji+Temple+Jodhpur' })
  };
  const adv = (s) => (s && advance[s.slug] ? `₹${advance[s.slug]}` : null);

  /* ---------- intents ---------- */
  const intents = [
    { id: 'greet', kw: ['hello', 'hi', 'hey', 'namaste', 'namaskar', 'good morning', 'good evening', 'नमस्ते', 'hii', 'hlo'], min: 1,
      reply: () => ({ t: pick(`Hi${mem.name ? ' ' + mem.name : ''}! I can help with services, the order process, advance payment and tracking. What do you need?`, `Namaste${mem.name ? ' ' + mem.name : ''} ji! Main services, order, advance payment aur tracking mein madad kar sakta hoon. Kya chahiye?`), q: ['What do you make?', 'How do I order?', 'Where is the shop?'] }) },
    { id: 'services', kw: ['services', 'service', 'what do you', 'kya kya', 'kaun si', 'list', 'offer', 'products', 'make', 'sab kuch', 'work'], min: 1,
      reply: () => ({ t: pick('Design: logo, branding, catalogue, social media, brochure, label, packaging, poster, T-shirt, cup, name plate, photo.\n\nPrinting: wedding cards, flex, visiting cards, product labels, ID cards, vinyl, LED boards, letterheads, bill books, labels, customised gifts, photo frames, banners.\n\nTell me which one you need.', 'Design: logo, branding, catalogue, social media, brochure, label, packaging, poster, T-shirt, cup, name plate, photo.\n\nPrinting: wedding card, flex, visiting card, product label, ID card, vinyl, LED board, letterhead, bill book, label, customised gift, photo frame, banner.\n\nBataiye kaunsa kaam chahiye?'), q: ['Visiting card', 'Wedding card', 'Flex banner', 'Logo design'] }) },
    { id: 'price', kw: ['price', 'cost', 'how much', 'rate', 'rates', 'charges', 'kitna paisa', 'kitne paise', 'kitne ka', 'paisa', 'paise', 'kharcha', 'bhav', 'quote', 'quotation', 'estimate', 'कीमत', 'रेट', 'cheap', 'budget'], min: 1,
      reply: () => { const s = mem.service; const a = adv(s);
        return { t: pick(`The price depends on size, paper or material, quantity and design work, so I won't guess a number.${s ? ` For ${s.name.toLowerCase()}, the` : ' The'} quickest way to get an exact quote is to describe the job to the shop. Placing an order costs only a small advance${a ? ` (₹${a} for ${s.name.toLowerCase()})` : ''}, and the shop confirms the total once work is planned.`,
          `Rate size, paper/material, quantity aur design par depend karta hai, isliye main andaaza nahi lagaunga.${s ? ` ${s.name} ke liye exact` : ' Exact'} quote ke liye dukan ko job batayein. Order par sirf chhota advance lagta hai${a ? ` (${a})` : ''}, total dukan confirm karti hai.`),
          a: [A.wa(`Hi, I need a quote${s ? ' for ' + s.name : ''}.`), A.call(), A.order(s && s.slug)], q: ['How does advance work?'] }; } },
    { id: 'how', kw: ['how to order', 'how do i order', 'place order', 'place an order', 'order kaise', 'order karna', 'ordering', 'process', 'steps', 'start', 'order'], min: 1,
      reply: () => ({ t: (!SHOP.open ? (SHOP.pause || 'Online orders are paused right now. Please call the shop.') + '\n\n' : '') + pick('1. Create a free account with your phone number.\n2. Choose the service and describe the job.\n3. Pay the advance, by UPI QR or in cash at the shop.\n4. Staff start work once the advance is confirmed.\n5. Track the stage and the expected ready time. Pay the balance when you collect.', '1. Phone number se free account banayein.\n2. Service chunein aur kaam likhein.\n3. Advance dein: UPI QR se ya dukan par cash.\n4. Advance confirm hote hi kaam shuru.\n5. Tracker mein stage aur kab milega dekhein. Balance collect karte waqt dein.'), a: [A.order(mem.service && mem.service.slug)], q: ['How does cash payment work?', 'Why an advance?'] }) },
    { id: 'advance', kw: ['advance', 'deposit', 'token', 'pay first', 'why pay', 'pehle', 'booking amount', 'advance kitna', 'mandatory'], min: 1,
      reply: () => { const s = mem.service; const a = adv(s);
        return { t: pick(`Every order needs a small advance before work starts. It reserves the job and covers materials.${a ? ` For ${s.name.toLowerCase()} it is ${a}.` : ' The amount depends on the service and is shown when you pick it.'} You can pay by UPI or in cash. The rest is paid when you collect.`, `Har order mein kaam shuru karne se pehle chhota advance dena hota hai.${a ? ` ${s.name} ke liye ${a}.` : ' Amount service ke hisaab se order form mein dikhta hai.'} UPI ya cash se de sakte hain. Baaki collect karte waqt.`), a: [A.order(s && s.slug)], q: ['How does cash payment work?', 'How does UPI work?'] }; } },
    { id: 'cash', kw: ['cash', 'code', 'otp', 'counter', 'naqd', 'cash code', 'cash payment', 'cash me', 'cash se'], min: 1,
      reply: () => ({ t: pick('Pay in cash: choose "Pay in cash" on your order. Go to the shop and hand over the advance. The owner then shows you a 6-digit code from the shop panel. Type that code in your order page and the advance is confirmed.', 'Cash payment: order mein "Pay in cash" chunein. Dukan par advance dein. Malik apne panel se 6-digit code dikhayenge. Wo code order page mein daalein, advance confirm ho jayega.'), a: [A.order()] }) },
    { id: 'upi', kw: ['upi', 'qr', 'online', 'gpay', 'google pay', 'phonepe', 'paytm', 'scan', 'online payment', 'digital'], min: 1,
      reply: () => ({ t: pick('Pay online: choose "Pay by UPI" on your order, scan the QR with any UPI app (GPay, PhonePe, Paytm) and pay the advance. Then enter the transaction ID. The shop checks it and confirms, and work begins.', 'Online payment: order mein "Pay by UPI" chunein, QR ko koi bhi UPI app (GPay, PhonePe, Paytm) se scan karke advance dein. Phir transaction ID daalein. Dukan check karke confirm karegi aur kaam shuru hoga.'), a: [A.order()] }) },
    { id: 'track', kw: ['track', 'status', 'where is my order', 'my order', 'order status', 'ready', 'kab milega', 'kab tak', 'kab ready', 'order kahan', 'pickup', 'collect', 'login', 'sign in', 'account'], min: 1,
      reply: () => ({ t: pick('Log in with your phone number and open your order. You will see each stage (advance, design, proof, printing, ready) and the expected ready time set by the shop.', 'Apne phone number se login karein aur order kholein. Har stage (advance, design, proof, printing, ready) aur shop ka diya hua expected time dikhega.'), a: [A.track()] }) },
    { id: 'time', kw: ['how long', 'time', 'days', 'urgent', 'jaldi', 'fast', 'same day', 'turnaround', 'delivery', 'kitne din', 'kitna time', 'deadline', 'समय'], min: 1,
      reply: () => { const s = mem.service; return { t: pick(`${s ? s.name + ' timing' : 'Timing'} depends on size, quantity and whether design is needed. Small jobs are quick; large or custom jobs take longer. If you need it by a date, put it in the order form and the shop will confirm a ready time you can see in your tracker. For something urgent, call.`, `Time kaam ke size, quantity aur design par depend karta hai. Chhote kaam jaldi ho jaate hain. Order form mein date likhein, shop ready time confirm karegi jo tracker mein dikhega. Urgent ho to call karein.`), a: [A.call(), A.order(s && s.slug)] }; } },
    { id: 'where', kw: ['where', 'address', 'location', 'shop', 'kahan', 'kahaan', 'dukan', 'map', 'direction', 'temple', 'pal balaji', 'near', 'पता', 'दुकान'], min: 1,
      reply: () => ({ t: pick(`New Gaur Graphics is at ${SHOP.addr}.`, `New Gaur Graphics: ${SHOP.addr}.`), a: [A.map(), A.call()] }) },
    { id: 'hours', kw: ['open', 'close', 'timing', 'hours', 'sunday', 'holiday', 'kab khulta', 'khula', 'band'], min: 1,
      reply: () => SHOP.hours ? ({ t: pick('Shop hours: ' + SHOP.hours + '.', 'Dukan ka time: ' + SHOP.hours + '.'), a: [A.map(), A.call()] }) : ({ t: pick('I do not have the shop hours saved, and I would rather not guess. Call or message the shop to confirm before you visit.', 'Mere paas dukan ka time save nahi hai, andaaza nahi lagaunga. Aane se pehle call ya WhatsApp karke confirm kar lein.'), a: [A.call(), A.wa('Hi, what are your shop timings?')] }) },
    { id: 'contact', kw: ['contact', 'phone', 'number', 'call', 'whatsapp', 'email', 'mail', 'talk', 'baat', 'owner', 'sunil', 'speak', 'human', 'sampark'], min: 1,
      reply: () => ({ t: pick(`Sunil Gaur, ${SHOP.phoneShow}\n${SHOP.mail}`, `Sunil Gaur, ${SHOP.phoneShow}\n${SHOP.mail}`), a: [A.call(), A.wa('Hi New Gaur Graphics'), ] }) },
    { id: 'files', kw: ['file', 'send', 'cdr', 'coreldraw', 'pdf', 'ai file', 'psd', 'artwork', 'design ready', 'my design', 'already have', 'resolution', 'upload'], min: 1,
      reply: () => ({ t: pick('If you already have a design, keep it high resolution (300 dpi) and send it as PDF, CorelDRAW, Illustrator or Photoshop. Share it on WhatsApp after placing the order. If you do not have one, the shop can design it for you.', 'Agar design ready hai to high resolution (300 dpi) mein PDF, CorelDRAW, Illustrator ya Photoshop file bhejein. Order ke baad WhatsApp par share karein. Design nahi hai to shop bana dega.'), a: [A.wa('Hi, I want to send my design file.')] }) },
    { id: 'design', kw: ['design', 'designer', 'designing', 'make for me', 'create', 'banwana', 'banana', 'new design'], min: 2,
      reply: () => ({ t: pick('Yes, Sunil Gaur and the team design as well as print: logos, brochures, posters, packaging, social media posts and more. Tell me what you need.', 'Haan, Sunil Gaur aur team design bhi karte hain aur print bhi: logo, brochure, poster, packaging, social media post aur bahut kuch. Bataiye kya chahiye.'), q: ['Logo design', 'Brochure', 'Poster'] }) },
    { id: 'bulk', kw: ['bulk', 'wholesale', 'quantity', 'large order', 'hundred', 'thousand', 'dealer', 'reseller', 'repeat'], min: 1,
      reply: () => ({ t: pick('Bulk and repeat orders are welcome. Larger quantities usually bring the per-piece cost down. Put the quantity in your order, or message the shop for a bulk quote.', 'Bulk aur repeat orders ka swagat hai. Quantity zyada ho to per-piece rate kam hota hai. Order mein quantity likhein ya bulk quote ke liye WhatsApp karein.'), a: [A.wa('Hi, I need a bulk quote.'), A.order()] }) },
    { id: 'pay-balance', kw: ['balance', 'remaining', 'baaki', 'rest of the payment', 'final payment', 'refund', 'cancel', 'cancellation'], min: 1,
      reply: () => ({ t: pick('The balance is paid at the shop when you collect. For changes or cancellation, call the shop as early as you can: once printing starts, material cost is already spent, so the advance may not be refundable.', 'Balance collect karte waqt dukan par dena hota hai. Change ya cancel ke liye jaldi call karein: printing shuru hone ke baad material kharch ho chuka hota hai, isliye advance refund nahi bhi ho sakta.'), a: [A.call()] }) },
    { id: 'thanks', kw: ['thanks', 'thank you', 'thx', 'shukriya', 'dhanyavad', 'धन्यवाद', 'ok thanks', 'great'], min: 1,
      reply: () => ({ t: pick('Happy to help. Anything else?', 'Khushi hui madad karke. Aur kuch?') }) },
    { id: 'bye', kw: ['bye', 'goodbye', 'see you', 'alvida', 'ok bye'], min: 1, reply: () => ({ t: pick('Bye. We are at ' + SHOP.addr + ' whenever you need print.', 'Phir milenge. ' + SHOP.addr + ' par aapka intezaar rahega.') }) },
    { id: 'who', kw: ['who are you', 'are you a bot', 'are you ai', 'real person', 'robot', 'tum kaun', 'aap kaun'], min: 1,
      reply: () => ({ t: pick('I am the shop assistant on this site. I run on this page with no internet needed, so I only know about New Gaur Graphics. For anything custom, the owner is a call away.', 'Main is site ka shop assistant hoon. Mujhe chalne ke liye internet nahi chahiye, isliye main sirf New Gaur Graphics ke baare mein jaanta hoon. Custom baat ke liye malik se call par baat karein.'), a: [A.call()] }) }
  ];

  function answer(raw) {
    const text = raw.trim();
    const t = norm(text);
    if (/[\u0900-\u097f]/.test(text) || HINGLISH.test(t)) mem.lang = 'hi'; else if (t.split(' ').length > 2) mem.lang = 'en';

    // learn the name
    const nm = text.match(/(?:my name is|i am|i'm|mera naam|naam hai|main)\s+([A-Za-z\u0900-\u097f]{2,20})/i);
    if (nm && !/looking|need|want|from|here|trying|not|a |an /i.test(nm[1])) {
      mem.name = nm[1][0].toUpperCase() + nm[1].slice(1); store.set('gg_name', mem.name);
      return { t: pick(`Nice to meet you, ${mem.name}. What can I help you print or design?`, `Aapse milkar achha laga, ${mem.name} ji. Kya print ya design karwana hai?`), q: ['What do you make?', 'How do I order?'] };
    }

    const svc = findService(t) || devanagari(text);
    // pure service mention: describe it
    let best = null, bs = 0;
    for (const it of intents) { const s = score(t, it.kw.filter((k) => !/^[a-z]{2}$/.test(k) || has(t, [k]))); if (s > bs) { bs = s; best = it; } }
    if (svc && (!best || bs < 4 || ['services', 'how'].includes(best.id) === false && bs < 5)) {
      mem.service = svc;
      if (best && ['price', 'time', 'advance'].includes(best.id) && bs >= 1) return best.reply();
      const a = adv(svc);
      return { t: pick(`Yes, we do ${svc.name.toLowerCase()}. Tell me the size and quantity, or place the order and describe it there.${a ? ` The advance is ${a}.` : ''}`, `Ji haan, ${svc.name.toLowerCase()} karte hain. Size aur quantity bataiye, ya order mein likh dein.${a ? ` Advance ${a}.` : ''}`), a: [A.order(svc.slug), A.page(svc)], q: ['How much will it cost?', 'How long will it take?'] };
    }
    if (best && bs >= best.min) {
      if (svc) mem.service = svc;
      return best.reply();
    }
    return { t: pick('I am not sure I got that. I can help with services, how to order, advance payment, tracking and where the shop is. For anything else, the owner is happy to talk.', 'Main samajh nahi paya. Main services, order kaise karein, advance payment, tracking aur dukan ka pata bata sakta hoon. Baaki baat ke liye malik se baat karein.'), a: [A.call(), A.wa(raw.slice(0, 120))], q: ['What do you make?', 'How do I order?', 'Where is the shop?'] };
  }

  /* ---------- UI ---------- */
  const add = (who, text, acts) => {
    const d = document.createElement('div'); d.className = 'msg ' + who; d.textContent = text;
    if (acts && acts.length) {
      const w = document.createElement('div'); w.className = 'acts';
      acts.forEach((a) => { const l = document.createElement('a'); l.href = a.href; l.textContent = a.label; if (/^https?:/.test(a.href)) l.rel = 'noopener'; w.append(l); });
      d.append(w);
    }
    log.append(d); log.scrollTop = log.scrollHeight; return d;
  };
  const setQuick = (list) => {
    quick.replaceChildren();
    (list || []).forEach((q) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = q; b.addEventListener('click', () => send(q)); quick.append(b); });
  };
  function send(text) {
    if (!text.trim()) return;
    add('me', text); setQuick([]);
    const typing = document.createElement('div'); typing.className = 'msg bot typing'; typing.innerHTML = '<i></i><i></i><i></i>'; log.append(typing); log.scrollTop = log.scrollHeight;
    const r = answer(text);
    setTimeout(() => { typing.remove(); add('bot', r.t, r.a); setQuick(r.q || ['What do you make?', 'How do I order?', 'Contact']); }, 350 + Math.min(r.t.length * 4, 600));
  }
  const open = (v) => {
    box.classList.toggle('open', v); fab.setAttribute('aria-expanded', String(v));
    if (v) {
      if (!mem.greeted) { mem.greeted = true; add('bot', mem.name ? `Welcome back, ${mem.name}. What do you need today?` : 'Hi, I am the Gaur Graphics assistant. Ask me about services, how ordering and the advance work, or where to find the shop.'); setQuick(['What do you make?', 'How do I order?', 'How does advance work?', 'Where is the shop?']); }
      setTimeout(() => input.focus(), 50);
    } else fab.focus();
  };
  fab.addEventListener('click', () => open(!box.classList.contains('open')));
  $('#chatClose').addEventListener('click', () => open(false));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && box.classList.contains('open')) open(false); });
  form.addEventListener('submit', (e) => { e.preventDefault(); const v = input.value; input.value = ''; send(v); });
  // quick chips that name a service/question go through the same engine
  window.__gaurBot = { answer };   // exposed for testing
})();
