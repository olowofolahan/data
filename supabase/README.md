# uko back end (Supabase)

- `migrations/` builds the whole database: tables, row level security, view, RPCs, storage bucket, nightly click pruning. Run in filename order.
- `seed.sql` is **fake test data for the dev project only** (test users, products `B0TEST00xx`, posts).
- `functions/` holds the Edge Functions `contact`, `subscribe`, `confirm-subscription`, `unsubscribe` and the shared `_shared/http.ts`.
- `tests/` has the security tests (Node 22): `npm install`, then `npm test`.

> **Warning for new migrations: SECURITY DEFINER.** A `security definer` function runs as `postgres`, which bypasses row level security and is trusted by `private.is_trusted_backend()`, so it also skips the guard triggers that protect `author_id`, `created_by`, `top_pick_rank` and `role`. Prefer `security invoker`. If you truly need definer: set `search_path = ''`, check the caller yourself (`private.is_admin()` etc.), never write to `posts`, `products` or `profiles` from it, revoke `execute` from `public` and grant only the roles that need it, and run the security advisor afterwards.

Amazon marketplaces accepted in `settings.marketplace_domain` (migration 000006): www.amazon.com, .co.uk, .ca, .de, .fr, .it, .es, .nl, .se, .pl, .com.be, .ie, .co.jp, .com.au, .in, .com.mx, .com.br, .sg, .ae, .sa, .eg, .com.tr (all as `www.amazon.<suffix>`).

Clicks: `record_click` counts at most 5 clicks per product per minute and 60 per minute in total from one network (IPv4 /24, IPv6 /64), using salted hashes, so no IP is stored. A pg_cron job (`uko-prune-clicks`, 04:23 UTC daily) deletes clicks older than 13 months. If pg_cron is ever unavailable, run by hand: `delete from public.clicks where created_at < now() - interval '13 months';`

## Edge Function secrets (Dashboard > Edge Functions > Secrets)

Until `ALLOWED_ORIGINS` is set, every function answers 403 to everyone. Until `TURNSTILE_SECRET` is set, every form answers 403 captcha.

| Name | Dev value | Live value |
|---|---|---|
| `ALLOWED_ORIGINS` | `http://localhost:4321` | your site address, e.g. `https://uko.pages.dev` (comma-separate several) |
| `SITE_URL` | `http://localhost:4321` | `https://uko.pages.dev` |
| `TURNSTILE_SECRET` | `1x0000000000000000000000000000000AA` (Cloudflare's public test secret) | your real Turnstile secret key, from Cloudflare |
| `RESEND_API_KEY`, `EMAIL_FROM` | leave unset (emails are skipped) | only after you approve sending email |

`SUPABASE_URL` and the service key are provided to functions automatically; never add them yourself.

## Dashboard settings to set by hand

**1. Turn off public sign-up** (stops strangers creating accounts and using your email quota):
Dashboard > your project > **Authentication** > **Sign In / Providers** > **Email** > switch off **Allow new users to sign up** > **Save**.
Staff are added with Authentication > Users > **Invite user** instead.

**2. Turn on the sign-in CAPTCHA** (makes Supabase itself check the Turnstile token, not just the browser):
Dashboard > your project > **Authentication** > **Attack Protection** (called **Bot and Abuse Protection** in some versions) > switch on **Enable CAPTCHA protection** > Provider **Turnstile by Cloudflare** > Secret key:
- dev project: `1x0000000000000000000000000000000AA` (Cloudflare's public test secret)
- live project: your real Turnstile **secret** key from Cloudflare dashboard > Turnstile > your site > Settings. Type it into the dashboard yourself; never paste it in chat or a file.
Then **Save**. The site key the browser uses (`PUBLIC_TURNSTILE_SITE_KEY`) must belong to the same Turnstile widget.

Also:
- **Authentication > Sign In / Providers > Email > Passwords:** minimum length 12; require letters and digits. Leaked password protection is only on paid plans.
- **Authentication > Multi-Factor:** TOTP enabled (default).
- **Authentication > URL Configuration:** Site URL = your live address; Redirect URLs = live address and `http://localhost:4321` for dev.
- **Authentication > Rate Limits:** keep the defaults or lower them.

Making a staff member: invite them (Authentication > Users > Invite), then in the SQL Editor:
`insert into public.profiles (id, display_name, role) values ('<their user id>', 'Their Name', 'author');`
Use role `admin` only for you. Nobody gets staff access until they also turn on 2-step sign-in.

## Running the tests against the dev project

```
cd supabase/tests
npm install
node setup-users.mjs > ../.temp/set-passwords.sql   # new random passwords into supabase/.env.test
# run ../.temp/set-passwords.sql in the dev project's SQL Editor (it holds hashes only), then delete it
npm run enroll                                       # 2-step codes for the test users, saved to .env.test
npm test
```
The contact form allows 5 messages an hour per network, so to re-run the function tests within the hour, run `tests/reset-rate-limits.sql` in the dev SQL Editor first.
`supabase/.env.test` holds the test passwords and must never be committed (it is git-ignored).
