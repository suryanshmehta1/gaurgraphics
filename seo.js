'use strict';
// Builds every page that needs the services list or the site URL. Used by the local
// server and by build.js (which writes the same pages out as static files for Netlify).
const fs = require('fs');
const path = require('path');
const { services, shop } = require('./services');

const PUB = path.join(__dirname, 'public');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const FONT_PRELOAD = '<link rel="preload" href="/fonts/cormorant-garamond-latin-600-normal.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="/fonts/hanken-grotesk-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>';
const icons = (SITE_URL) => `<link rel="icon" href="/favicon.ico" sizes="48x48"><link rel="icon" type="image/png" sizes="32x32" href="/brand/favicon-32.png"><link rel="icon" type="image/png" sizes="192x192" href="/brand/icon-192.png"><link rel="apple-touch-icon" href="/brand/apple-touch-icon.png"><link rel="manifest" href="/manifest.webmanifest"><meta property="og:image" content="${SITE_URL}/brand/og-image.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">${FONT_PRELOAD}`;
const DEVELOPER = { name: 'Suryansh Mehta', url: 'https://github.com/suryanshmehta1' };
const footer = () => {
  const popular = ['visiting-card-printing', 'wedding-card-printing', 'flex-printing', 'photo-frame', 'logo-design', 'id-card-printing'].map((slug) => services.find((s) => s.slug === slug));
  const col = (title, links) => `<nav aria-label="${title}"><h2>${title}</h2>${links.map(([href, label]) => `<a href="${href}">${esc(label)}</a>`).join('')}</nav>`;
  return `<footer class="foot" data-theme="dark"><div class="foot-grid">
<div><p class="foot-name">${esc(shop.name)}</p><address>${esc(shop.address)}<br><a href="tel:${shop.phone}">${shop.phoneDisplay}</a><br><a href="mailto:${shop.email}">${shop.email}</a></address></div>
${col('Quick links', [['/#services', 'Services'], ['/#how', 'How ordering works'], ['/#reviews', 'Reviews'], ['/#contact', 'Find us'], ['/portal#new', 'Place an order']])}
${col('Popular', popular.map((s) => ['/services/' + s.slug, s.name]))}
</div><div class="foot-base"><p>© ${new Date().getFullYear()} ${esc(shop.name)}</p><p>Developed by <a href="${DEVELOPER.url}" rel="noopener">${esc(DEVELOPER.name)}</a></p></div></footer>`;
};
const BRAND = '<a class="brand" href="/" aria-label="New Gaur Graphics home"><img src="/brand/logo-emblem.png" alt="" width="36" height="37"><span>Gaur Graphics</span></a>';

function make(SITE_URL) {
  const layout = (file) => {
    const list = services.map((s) => `<li data-g="${s.group}"><a href="/services/${s.slug}"><span class="n">${esc(s.name)}</span><span class="a" aria-hidden="true">&rarr;</span><span class="d">${esc(s.blurb)}</span></a></li>`).join('');
    const offers = services.map((s) => JSON.stringify({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: s.name, url: `${SITE_URL}/services/${s.slug}` } })).join(',');
    return fs.readFileSync(path.join(PUB, file), 'utf8')
      .replace(/%SERVICE_LIST%/g, list).replace(/%FOOTER%/g, footer()).replace(/%JSONLD_OFFERS%/g, offers)
      .replace(/%HEAD_ICONS%/g, icons(SITE_URL)).replace(/%BRAND%/g, BRAND)
      .replace(/%SITE_URL%/g, SITE_URL);
  };

  function servicePage(s) {
    const others = services.filter((x) => x.group === s.group && x.slug !== s.slug).slice(0, 8);
    const title = `${s.name} in Jodhpur | New Gaur Graphics`;
    const desc = `${s.name} in Jodhpur at New Gaur Graphics, opposite Pal Balaji Temple. ${s.blurb} Call ${shop.phoneDisplay}.`;
    const faq = [
      [`Where can I get ${s.name.toLowerCase()} in Jodhpur?`, 'New Gaur Graphics is opposite Pal Balaji Temple, Jodhpur. You can also place the order online and track it from your phone.'],
      [`How long does ${s.name.toLowerCase()} take?`, 'It depends on size, quantity and design. After you place an order, the shop sets an expected ready time that you can see in your order tracker.'],
      ['Do I pay before the work starts?', 'Yes. A small advance is paid when you place the order, online by UPI or in cash at the shop. Work starts once the advance is confirmed.']
    ];
    const ld = [
      { '@context': 'https://schema.org', '@type': 'Service', name: `${s.name} in Jodhpur`, serviceType: s.name, description: s.blurb, areaServed: { '@type': 'City', name: 'Jodhpur' }, provider: { '@type': 'LocalBusiness', name: shop.name, telephone: shop.phone, url: SITE_URL } },
      { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL + '/' }, { '@type': 'ListItem', position: 2, name: s.name, item: `${SITE_URL}/services/${s.slug}` }] }
    ];
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><meta name="keywords" content="${esc(s.kw.join(', '))}, New Gaur Graphics, printing shop Jodhpur">
<link rel="canonical" href="${SITE_URL}/services/${s.slug}"><meta name="theme-color" content="#05241F">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website"><meta property="og:url" content="${SITE_URL}/services/${s.slug}">
${icons(SITE_URL)}
<link rel="stylesheet" href="/css/style.css">
${ld.map((j) => `<script type="application/ld+json">${JSON.stringify(j)}</script>`).join('\n')}
</head><body class="inner"><a class="skip" href="#main">Skip to content</a>
<header class="bar solid">${BRAND}<nav><a href="/#services">Services</a><a href="/portal#login">Log in</a><a class="btn small" href="/portal#new/${s.slug}">Order this</a></nav></header>
<main id="main" class="wrap narrow">
<p class="crumbs"><a href="/">Home</a> / <a href="/#services">Services</a> / ${esc(s.name)}</p>
<h1 class="page-title">${esc(s.name)} in Jodhpur</h1>
<p class="lead">${esc(s.blurb)} Done at our counter opposite Pal Balaji Temple, with a tracker so you know when to come.</p>
<div class="cta-row"><a class="btn" href="/portal#new/${s.slug}">Place an order</a><a class="btn ghost" href="tel:${shop.phone}">Call ${shop.phoneDisplay}</a></div>
<h2>How ordering works</h2>
<ol class="steps"><li><b>Tell us what you need.</b> Size, quantity, text and the date you need it.</li><li><b>Pay a small advance.</b> By UPI or in cash. Work starts once it is confirmed.</li><li><b>Watch the tracker.</b> You see each stage and the expected ready time.</li><li><b>Collect it.</b> Pay the balance at the counter.</li></ol>
<h2>Questions</h2>${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}
<h2>More ${s.group === 'design' ? 'design' : 'printing'} work</h2>
<p class="chips">${others.map((x) => `<a href="/services/${x.slug}">${esc(x.name)}</a>`).join('')}</p>
<h2>Find us</h2><address>${esc(shop.name)}<br>${esc(shop.address)}<br><a href="tel:${shop.phone}">${shop.phoneDisplay}</a><br><a href="mailto:${shop.email}">${shop.email}</a></address>
</main>${footer()}</body></html>`;
  }

  const sitemap = () => {
    const urls = ['/', ...services.map((s) => '/services/' + s.slug)];
    return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${SITE_URL}${u}</loc><changefreq>monthly</changefreq><priority>${u === '/' ? '1.0' : '0.8'}</priority></url>`).join('')}</urlset>`;
  };
  const robots = () => `User-agent: *\nAllow: /\nDisallow: /portal\nDisallow: /api/\nSitemap: ${SITE_URL}/sitemap.xml\n`;

  return { layout, servicePage, sitemap, robots };
}

module.exports = { make, PUB, BRAND };
