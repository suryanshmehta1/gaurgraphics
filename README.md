# New Gaur Graphics: website, chatbot and order portal

## Deploy on Netlify (free) with Supabase (free)
Database: the Supabase project `gaur-graphics` is already created and set up (table locked down, owner account created).
Netlify site: `demogg1` (https://demogg1.netlify.app). `SUPABASE_URL` and `SITE_URL` are already set there; you still add `SUPABASE_SECRET_KEY` and `SESSION_SECRET` yourself.
Brand kit (logo, colours, fonts, downloads): open `/brand` on the site. Admin: Dashboard, Orders, Team, Settings (payments and QR, orders, shop details, account).
Netlify's drag-and-drop upload does NOT run the order system. Use a Git deploy:
1. Create a free private GitHub repository and upload this folder's contents (not `node_modules`).
2. On netlify.com: Add new site > Import an existing project > pick the repository. Leave the build settings alone (`netlify.toml` has them).
3. In Site configuration > Environment variables add these four. Mark the secret ones as secret:
   - `SUPABASE_URL` = `https://maaxinhmmdxxbpauslcv.supabase.co`
   - `SUPABASE_SECRET_KEY` = your Supabase **secret key**: supabase.com > project gaur-graphics > Project Settings > API Keys > "Secret keys" > copy (starts with `sb_secret_`). NEVER use it in the browser or commit it.
   - `SESSION_SECRET` = any random text of 40+ characters
   - `SITE_URL` = your final address, `https://demogg1.netlify.app`
4. Deploy, open `/portal`, log in as the owner, and **change the password in Settings straight away**.
5. Settings: add your UPI ID and real advance amounts. Then submit `/sitemap.xml` in Google Search Console.

Security notes
- No password or key is in the source code. The owner password exists only as a hash inside the database.
- The database table has row level security on and no policies, and the public (anon) key has no access. Only the server, with the secret key, can read or write it.
- If the secret key ever leaks, rotate it in Supabase and update the Netlify variable.
- All data is one JSON document with compare-and-set saves. That is fine for a small shop; if you reach thousands of orders, move orders into their own table.
- Supabase free projects pause after a period of inactivity. Visit the site or the Supabase dashboard to wake it if that happens.

## Run it on your own computer or a VPS

## Run it
```
npm install
(local only) ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='choose-a-strong-one' SITE_URL=https://yourdomain.com NODE_ENV=production npm start
```
- No ADMIN_PASSWORD? (local only) A random admin password is printed in the console on first run.
- Needs Node 20+. Data is stored in `data/db.json` (back this file up).
- Put it behind HTTPS (Caddy, nginx, or a host like Railway/Render). Set `SITE_URL` so canonical links, sitemap and schema use the real domain.

## What is where
- `/` home page with 3D CMYK hero, services index, offline chatbot
- `/services/<slug>` 25 SEO pages (one per service) with FAQ + Service schema
- `/portal` login. Clients register with a phone number; staff and admin log in with email
- `/sitemap.xml`, `/robots.txt` generated automatically

## Roles
- **Client**: places orders, pays the advance, sees only their own orders, stage and ready time.
- **Staff**: sees all orders, confirms UPI payments, shows cash codes, updates status, ready time and total.
- **Admin (owner)**: everything staff can do, plus adds staff, sets the UPI ID and the advance per service.

## Advance payment rules (enforced on the server)
- Every order starts as "Waiting for advance". Staff cannot move it forward until the advance is paid.
- **Cash**: client chooses cash, pays at the counter. The owner/staff panel shows a 6-digit code. The client types it in. 5 wrong tries lock it until staff issue a new code.
- **UPI**: add the UPI ID in Admin > Settings. A QR (and a tap-to-pay link) for the exact advance is generated. The client enters the transaction ID, and staff confirm it after checking their bank or UPI app.
  Without a payment gateway the server cannot see your bank, so staff confirmation is the check.

## Before going live
1. Admin > Settings: set your UPI ID and real advance amounts (starting values are placeholders).
2. Confirm shop hours and add them to the chatbot (`public/js/chatbot.js`, intent `hours`).
3. Add real prices if you want the bot to quote them.
4. Claim your Google Business Profile for "New Gaur Graphics, Jodhpur", submit `/sitemap.xml` in Google Search Console, and collect customer reviews. These matter more for local ranking than anything in the code.

## Order files and reviews
- Client files go to a private Supabase Storage bucket, `order-files`, created automatically on the first upload (25 MB per file, 5 per order). The free plan has limited storage, so delete old files from the Supabase dashboard now and then.
- If your Supabase project URL changes, update `connect-src` in `netlify.toml`.
- Reviews: clients with a collected order can post one. Approve it under Reviews in the admin panel.
- Add your Google review link in Settings > Shop details to show the Google buttons.
- The developer credit is the `DEVELOPER` line in `seo.js`.
