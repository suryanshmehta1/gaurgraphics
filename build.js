'use strict';
// Netlify build: writes the static site into dist/ (pages, 25 service pages, sitemap, robots, assets, three.js).
const fs = require('fs');
const path = require('path');
const { services } = require('./services');
const seo = require('./seo');

const raw = process.env.SITE_URL || process.env.URL || process.env.DEPLOY_PRIME_URL || 'http://localhost:3000';
const SITE_URL = raw.replace(/\/$/, '');
const out = path.join(__dirname, 'dist');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const site = seo.make(SITE_URL);
const put = (rel, data) => { const f = path.join(out, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); };

// copy assets (css, js, fonts, favicon), but not the template html files
fs.cpSync(seo.PUB, out, { recursive: true, filter: (src) => !/\.html$/.test(src) });
const vend = (from, to, files) => { fs.mkdirSync(path.join(out, to), { recursive: true }); files.forEach((f) => fs.copyFileSync(path.join(__dirname, from, f), path.join(out, to, f))); };
vend('node_modules/gsap/dist', 'vendor/gsap', ['gsap.min.js', 'ScrollTrigger.min.js']);
vend('node_modules/lenis/dist', 'vendor/lenis', ['lenis.min.js']);

put('index.html', site.layout('index.html'));
for (const p of ['portal', 'login', 'signup']) put(`${p}/index.html`, site.layout('portal.html'));
put('brand/index.html', site.layout('brand.html'));
put('404.html', site.layout('404.html'));
services.forEach((s) => put(`services/${s.slug}/index.html`, site.servicePage(s)));
put('sitemap.xml', site.sitemap());
put('robots.txt', site.robots());
console.log(`Built ${services.length + 3} pages for ${SITE_URL} into dist/`);
