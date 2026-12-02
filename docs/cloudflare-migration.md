# Moving www.vanillasometh.in from Netlify to Cloudflare

Netlify's free plan allows about 16 production deploys a month (15 credits each out of 300), and the site ran out in November 2026. Cloudflare Workers with static assets is free for this site: 3,000 build minutes a month (about 3 minutes per build), unlimited static page views, and 100,000 function requests a day.

The code already runs on both hosts, so Netlify keeps working until the domain moves:

| What | Netlify | Cloudflare |
| --- | --- | --- |
| Static site | `public/` | `public/` as Workers static assets (`wrangler.toml`) |
| Server functions | `netlify/functions/*` | Same files, run by `cloudflare/worker.mjs` at the same `/.netlify/functions/<name>` URLs |
| Private data | Netlify Blobs | R2 bucket `vanillasometh-studio`, bound as `STUDIO_BUCKET` (created) |
| Daily PageSpeed check | Scheduled function | Cron Trigger, 05:00 UTC |
| Redirects, headers | `netlify.toml` + `public/_redirects`, `public/_headers` | `public/_redirects`, `public/_headers` |
| Missing pages | `public/404.html` | `public/404.html`, served with a 404 status |

The domain's DNS is already on Cloudflare (nameservers `laila`/`randall.ns.cloudflare.com`), so email (Hostinger MX records) and `nikah.vanillasometh.in` are not touched. Only `www` moves.

## 1. Create the Worker (about 10 minutes)

1. Cloudflare dashboard, **Workers & Pages**, **Create**, **Import a repository**. Pick GitHub `vanillasomethin/framervs` (authorize the Cloudflare GitHub app if asked).
2. **Project name: `vanillasometh-in`** (it must match `name` in `wrangler.toml`, or the build fails).
3. Production branch: `main`.
4. **Build command:**
   ```
   node scripts/build-site.mjs && node scripts/build-cms.mjs && node scripts/seo/build-cost-guides.mjs && cd vs-calculator && npm ci && npm run build && rm -rf ../public/estimator && cp -r dist ../public/estimator
   ```
   **Deploy command:** `npx wrangler deploy`
5. **Build variables:** `NODE_VERSION` = `22`.
6. Save and deploy. The first build gives an address like `https://vanillasometh-in.<your-subdomain>.workers.dev`.

## 2. Copy the settings (about 10 minutes)

In the Worker: **Settings**, **Variables and secrets**. Copy each value from Netlify (**Project configuration**, **Environment variables**). Add the passwords, tokens and keys as **Secret**.

| Name | Notes |
| --- | --- |
| `ADMIN_PASSWORD` | Secret |
| `SESSION_SECRET` | Secret. A new value only logs everyone out once. |
| `GITHUB_TOKEN` | Secret (admin publishing) |
| `GITHUB_REPO`, `GITHUB_BRANCH`, `SITE_URL` | If set on Netlify |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `GOOGLE_REFRESH_TOKEN` | Search Console. The redirect URI stays the same. |
| `PAGESPEED_API_KEY`, `PAGESPEED_URLS` | Daily PageSpeed check |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Shop |
| `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN` (+ optional domains) | Estimator leads |
| `CRON_SECRET` | New. Any long random text. Only needed to run the PageSpeed check by hand. |
| `DEPLOY_HOOK` | Optional, for the admin's "Rebuild" button: **Settings**, **Builds**, **Deploy hooks**, create one, paste its URL. |

Redeploy after adding them (**Deployments**, latest, **Retry**, or push any commit).

## 3. Copy the data (5 minutes, do it last, just before step 4)

The studio data (CRM, clients, projects, proposals, outbox, HR, photos, shop orders and accounts, PageSpeed history) lives in Netlify Blobs. Netlify deploy previews still run and read the same data, so the copy is made from a preview of this change:

1. Old host: open the Netlify **deploy preview** admin of the pull request that added this guide (`https://deploy-preview-<number>--visionary-semolina-5f3109.netlify.app/admin/#/settings`), log in, **Moving hosts**, **Download complete copy**. Keep the file private.
2. New host: open `https://vanillasometh-in.<subdomain>.workers.dev/admin/#/settings`, log in, **Moving hosts**, **Restore complete copy…**, pick the file, confirm.
3. Check the CRM, a project with photos, and Billing look right.
4. From now on, edit only on the new admin.

## 4. Switch the domain (2 minutes)

1. Worker, **Settings**, **Domains & Routes**, **Add**, **Custom domain**: `www.vanillasometh.in`. Cloudflare replaces the `www` CNAME that points to Netlify.
2. Root domain: **Rules**, **Redirect Rules**, **Create rule**, template **Redirect from root to WWW** (301, keep the path and query). The root `vanillasometh.in` currently points to Netlify (DNS-only A records `98.84.224.111` and `18.208.88.157`, checked 2 Dec 2026): replace them with one proxied (orange-cloud) `AAAA` record, value `100::`, so Cloudflare answers and the rule can run.
3. Visit `https://www.vanillasometh.in`, `/admin`, the contact form and `/estimator`.

## 5. After the switch

- Keep Netlify untouched for a week as a fallback. To go back, point the `www` record to `visionary-semolina-5f3109.netlify.app` again (any edits made on Cloudflare in between would need the same copy in reverse).
- Then, in Netlify, remove the custom domain and **stop builds**, so pull requests don't build twice. Delete the second Netlify project (`vanillasomethin`) if it isn't used.
- Search Console needs no change: the URLs are the same.

## Local development

```
npx wrangler dev
```
runs the Worker, the static site and a local R2 bucket (put local secrets in `.dev.vars`, which is git-ignored). Build `public/` first with the build command above. `node scripts/test-studio-api.cjs` tests the functions without any host.
