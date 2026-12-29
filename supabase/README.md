# uko back end (Supabase)

- `migrations/` builds the whole database: tables, row level security, view, RPCs, storage bucket. Run in filename order.
- `seed.sql` is **fake test data for the dev project only** (test users, products `B0TEST00xx`, posts).
- `functions/` holds the Edge Functions `contact`, `subscribe`, `confirm-subscription`, `unsubscribe` and the shared `_shared/http.ts`.
- `tests/` has the security tests (Node 22): `npm install`, then `npm test`.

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

Authentication:
- **Sign In / Providers > Email:** turn off "Allow new users to sign up". Staff accounts are invited by an admin.
- **Bot and Abuse Protection:** turn on CAPTCHA, provider Turnstile, with your real Turnstile secret key.
- **Passwords:** minimum length 12; require letters and digits. Leaked password protection, if your plan offers it.
- **Multi-Factor:** TOTP enabled (it is by default).
- **URL Configuration:** Site URL = your live address; Redirect URLs = live address and `http://localhost:4321` for dev.
- **Rate Limits:** keep the defaults or lower them.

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
