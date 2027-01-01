'use strict';
// Three interchangeable stores. Each has: load() -> { db, version }, save(db, version) -> newVersion.
// save() throws an error with code 'CONFLICT' if someone else saved since load() (blob store only).
const fs = require('fs');
const path = require('path');

const emptyDb = () => ({ users: [], orders: [], settings: { upiId: '', upiName: 'New Gaur Graphics', advance: {} } });

function fileStore(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'db.json');
  return {
    kind: 'file',
    filesDir: path.join(dir, 'uploads'),
    reloadEachRequest: false,
    allowRandomAdmin: true,
    async load() { return { db: fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : emptyDb(), version: null }; },
    async save(db) { const tmp = file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(db, null, 1)); fs.renameSync(tmp, file); return null; }
  };
}

// Supabase Postgres, reached ONLY from the server with the secret (service role) key.
// The key lives in environment variables, never in source. The table has row level security on
// with no policies, so the public/anon key can read nothing. Writes are compare-and-set in SQL.
function supabaseStore({ url, key, fetchImpl }) {
  const base = String(url).replace(/\/$/, '') + '/rest/v1/rpc/';
  const doFetch = fetchImpl || fetch;
  const headers = { apikey: key, 'Content-Type': 'application/json', 'Accept-Profile': 'public', 'Content-Profile': 'public' };
  if (key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key;   // legacy JWT keys; new sb_secret_ keys go in apikey only
  async function rpc(name, body) {
    const r = await doFetch(base + name, { method: 'POST', headers, body: JSON.stringify(body || {}) });
    if (!r.ok) { const e = new Error('Database error ' + r.status); e.code = 'DB'; throw e; }
    return r.json();
  }
  const root = String(url).replace(/\/$/, '') + '/storage/v1';
  const BUCKET = 'order-files';
  async function storage(p, body) {
    const r = await doFetch(root + '/object/' + p, { method: 'POST', headers: { ...headers }, body: JSON.stringify(body) });
    if (!r.ok) { const e = new Error('File storage error ' + r.status); e.code = 'DB'; throw e; }
    return r.json();
  }
  return {
    kind: 'supabase', reloadEachRequest: true, allowRandomAdmin: false,
    // Customer files go straight from the browser to a private bucket, using short-lived signed links.
    async uploadUrl(key2) { return root + (await storage('upload/sign/' + BUCKET + '/' + key2, {})).url; },
    async downloadUrl(key2, name) { return root + (await storage('sign/' + BUCKET + '/' + key2, { expiresIn: 300 })).signedURL + '&download=' + encodeURIComponent(name); },
    async load() {
      const rows = await rpc('app_load');
      return rows && rows[0] ? { db: rows[0].data, version: String(rows[0].version) } : { db: emptyDb(), version: null };
    },
    async save(db, version) {
      const v = await rpc('app_save', { expected: version === null ? null : Number(version), new_data: db });
      if (v === null || v === undefined) { const e = new Error('Someone else just changed this. Please try again.'); e.code = 'CONFLICT'; throw e; }
      return String(v);
    }
  };
}

// In-memory store with the same conflict behaviour, used for tests.
function memoryStore() {
  let data = null, v = 0;
  return {
    kind: 'memory', reloadEachRequest: true, allowRandomAdmin: false,
    async load() { return { db: data ? JSON.parse(data) : emptyDb(), version: data ? String(v) : null }; },
    async save(db, version) {
      if ((data ? String(v) : null) !== version) { const e = new Error('Someone else just changed this. Please try again.'); e.code = 'CONFLICT'; throw e; }
      data = JSON.stringify(db); v++; return String(v);
    }
  };
}

module.exports = { fileStore, supabaseStore, memoryStore, emptyDb };
