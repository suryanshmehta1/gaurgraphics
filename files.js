'use strict';
// Order file uploads. On Netlify the browser uploads straight to a PRIVATE Supabase Storage
// bucket through a one-time signed URL (functions cannot take large bodies). Locally, files go to data/uploads.
const fs = require('fs');
const path = require('path');

const MAX_BYTES = 25 * 1024 * 1024;
const TYPES = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic',
  pdf: 'application/pdf', cdr: 'application/octet-stream', psd: 'application/octet-stream', ai: 'application/octet-stream'
};

function supabaseFiles({ url, key, fetchImpl }) {
  const base = String(url).replace(/\/$/, '') + '/storage/v1';
  const bucket = 'order-files';
  const doFetch = fetchImpl || fetch;
  const headers = { apikey: key, 'Content-Type': 'application/json' };
  if (key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key;
  const call = (method, p, body) => doFetch(base + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
  let ready = false;
  async function ensureBucket() {
    if (ready) return;
    const found = await call('GET', '/bucket/' + bucket);
    if (!found.ok) {
      const made = await call('POST', '/bucket', { id: bucket, name: bucket, public: false, file_size_limit: MAX_BYTES });
      if (!made.ok && !(await call('GET', '/bucket/' + bucket)).ok) throw new Error('Could not create the storage bucket: ' + made.status);
    }
    ready = true;
  }
  return {
    async uploadUrl(file) {
      await ensureBucket();
      const r = await call('POST', `/object/upload/sign/${bucket}/${file}`, {});
      if (!r.ok) throw new Error('Storage error ' + r.status);
      return base + (await r.json()).url;
    },
    async exists(file) { return (await call('GET', `/object/info/${bucket}/${file}`)).ok; },
    async downloadUrl(file, name) {
      const r = await call('POST', `/object/sign/${bucket}/${file}`, { expiresIn: 300 });
      if (!r.ok) throw new Error('Storage error ' + r.status);
      return base + (await r.json()).signedURL + '&download=' + encodeURIComponent(name);
    }
  };
}

function localFiles(dir) {
  const full = (file) => {
    const p = path.resolve(dir, file);
    if (!p.startsWith(path.resolve(dir) + path.sep)) throw new Error('Bad path.');
    return p;
  };
  return {
    local: true, full,
    async uploadUrl(file) { return '/api/uploads/local?file=' + encodeURIComponent(file); },
    async exists(file) { return fs.existsSync(full(file)); },
    async downloadUrl(file) { return '/api/uploads/local?file=' + encodeURIComponent(file); }
  };
}

module.exports = { supabaseFiles, localFiles, MAX_BYTES, TYPES };
