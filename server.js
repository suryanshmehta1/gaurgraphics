'use strict';
// Local / VPS server. Netlify uses netlify/functions/api.js instead.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { app, configure, mountSite } = require('./app');
const { fileStore } = require('./store');
const { localFiles } = require('./files');

const PORT = process.env.PORT || 3000;
const SITE_URL = (process.env.SITE_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const DATA_DIR = path.join(__dirname, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const SECRET_FILE = path.join(DATA_DIR, '.secret');
let secret = process.env.SESSION_SECRET;
if (!secret) {
  if (fs.existsSync(SECRET_FILE)) secret = fs.readFileSync(SECRET_FILE, 'utf8');
  else { secret = crypto.randomBytes(48).toString('hex'); fs.writeFileSync(SECRET_FILE, secret, { mode: 0o600 }); }
}

configure({ store: fileStore(DATA_DIR), files: localFiles(path.join(DATA_DIR, 'uploads')), secret });
mountSite(SITE_URL);
app.listen(PORT, () => console.log(`Gaur Graphics running at http://localhost:${PORT}  (SITE_URL=${SITE_URL})`));
