'use strict';
// The whole /api/* backend as one Netlify Function. Data lives in Supabase (server-side only).
// All three secrets come from Netlify environment variables. If any is missing, the API refuses to run.
const serverless = require('serverless-http');
const { app, configure } = require('../../app');
const { supabaseStore } = require('../../store');
const { supabaseFiles } = require('../../files');

const { SESSION_SECRET: secret, SUPABASE_URL: url, SUPABASE_SECRET_KEY: key } = process.env;
const problems = [];
if (!secret || secret.length < 32) problems.push('SESSION_SECRET (32+ characters)');
if (!url || !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url)) problems.push('SUPABASE_URL');
if (!key || key.length < 20) problems.push('SUPABASE_SECRET_KEY');

if (problems.length) {
  console.error('Missing or invalid environment variables:', problems.join(', '));
  exports.handler = async () => ({ statusCode: 503, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, body: JSON.stringify({ error: 'The server is not set up yet. The site owner needs to finish the Netlify settings.' }) });
} else {
  configure({ store: supabaseStore({ url, key }), files: supabaseFiles({ url, key }), secret });
  exports.handler = serverless(app);
}
