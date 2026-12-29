# Front end ↔ back end contract (owned by lead, do not edit)

Supabase project: `affiliate-site-dev` (ref `rpvxedvvqsmebphyjcsr`, us-east-1)
- URL: `https://rpvxedvvqsmebphyjcsr.supabase.co`
- Publishable key (safe for browser): `sb_publishable_6dXBMgu4Uvq8RQENugya6A_v8ZrNEoK`
- Front end reads these from `PUBLIC_SUPABASE_URL` / `PUBLIC_SUPABASE_PUBLISHABLE_KEY` (with an `.env.example`). No other key ever goes in `src/`, `public/` or git.
- Turnstile: `PUBLIC_TURNSTILE_SITE_KEY` (browser). Use Cloudflare's test site key `1x00000000000000000000AA` in dev. Secret lives only in Edge Function secrets (`TURNSTILE_SECRET`), test secret `1x0000000000000000000000000000000AA`.

## Stack
- Front end: Astro 7.5 (Astro 5 failed npm audit), `output: 'server'`, `@astrojs/cloudflare` 15 adapter (build output `.cloudflare/output/`), TypeScript, `@supabase/supabase-js` v2. No CSS framework required; vanilla CSS with custom properties is fine.
- Back end: Supabase Postgres + Auth (email/password + TOTP MFA) + Storage + Edge Functions (Deno).

## Tables (schema `public`) — the shapes the front end may rely on
```
profiles(id uuid pk = auth.users.id, display_name text, role text check in ('admin','author'), created_at)
settings(id int pk = 1, amazon_tag text, marketplace_domain text default 'www.amazon.com', updated_at)
categories(id uuid pk, name text, slug text unique, sort int)
products(id uuid pk, slug text unique, name text, brand text, asin text check '^[A-Z0-9]{10}$',
         image_url text null, image_path text null, image_alt text,
         verdict text, pros text[], cons text[], fit_note text null,
         category_id uuid fk, top_pick_rank int null (1 = first on home page; null = not a top pick; admin only),
         created_by uuid fk profiles, created_at, updated_at)
posts(id uuid pk, slug text unique, type text check in ('review','guide'), title text, excerpt text,
      body_md text, hero_image_url text null, hero_image_path text null, hero_image_alt text,
      category_id uuid fk, author_id uuid fk profiles, status text check in ('draft','published'),
      published_at timestamptz null, seo_title text null, seo_description text null, created_at, updated_at)
post_products(post_id uuid fk, product_id uuid fk, position int, note text null, pk(post_id, product_id))
clicks(id bigint pk, product_id uuid, post_id uuid null, created_at)     -- admin read only
subscribers(id uuid, email citext unique, status text in ('pending','confirmed','unsubscribed'),
            consent_at, confirmed_at, created_at)                          -- admin read only
messages(id uuid, name text, email text, body text, handled bool, created_at) -- admin read/update(handled) only
```
Storage bucket `images` (public read). Object path `{auth.uid()}/{uuid}.{jpg|png|webp}`, ≤ 2 MB, mime jpeg/png/webp. Public URL: `${URL}/storage/v1/object/public/images/${path}`.

## Views / RPCs for the public site
- `public_products` view: products + computed `amazon_url` = `https://{marketplace_domain}/dp/{asin}?tag={amazon_tag}` (built in SQL, never by the browser). Front end must render buttons from `amazon_url` only. Home page top picks = `top_pick_rank is not null order by top_pick_rank limit 8`.
- Published posts are read from `posts` directly (RLS returns only `status='published' and published_at <= now()` to anon).
- `rpc('record_click', { p_product_slug text, p_post_slug text|null })` → void. Callable by anon. Unknown slugs are ignored. Front end calls it with `navigator.sendBeacon` or `fetch(..., {keepalive:true})` on button press and never blocks navigation.

## Edge Functions (POST JSON, `Content-Type: application/json`)
Base: `${URL}/functions/v1/<name>`, header `apikey: <publishable key>`.
| name | body | success | errors |
|---|---|---|---|
| `contact` | `{name (1-100), email, message (10-5000), turnstileToken, website (honeypot, must be empty)}` | `200 {ok:true}` | `400 {ok:false, error:'validation', fields:{...}}`, `403 {error:'captcha'}`, `403 {error:'origin'}`, `429 {error:'rate_limited'}` |
| `subscribe` | `{email, consent:true, turnstileToken, website}` | `200 {ok:true}` (same answer whether new or existing: no email enumeration) | same as above |
| `confirm-subscription` | `{token}` | `200 {ok:true}` | `400 {error:'invalid_token'}` |
| `unsubscribe` | `{token}` | `200 {ok:true}` | `400 {error:'invalid_token'}` |

Every function: CORS allowlist from `ALLOWED_ORIGINS` secret, rejects other `Origin`s, validates on server, rate-limits by hashed IP (contact 5/hour, subscribe 5/hour), checks Turnstile, returns no stack traces.
Confirmation/unsubscribe links in email: `${SITE_URL}/subscribe/confirm?token=...` and `${SITE_URL}/unsubscribe?token=...`. Emails send only if `RESEND_API_KEY` is set (not set until user approves).

## Admin (browser, signed-in staff)
- Sign in: `supabase.auth.signInWithPassword` with Turnstile `captchaToken`, then `auth.mfa.challengeAndVerify` (TOTP). First sign-in enrolls TOTP (`auth.mfa.enroll`).
- All staff writes go straight to tables with the user's session; RLS requires `role in ('admin','author')` and `aal2`. Authors: insert/update/delete own posts & products; admin: everything. Settings, categories, messages, subscribers, clicks: admin + aal2.
- Dashboard chart data: `rpc('click_stats', {p_days int})` → `[{product_slug, product_name, clicks}]`, admin + aal2 only.
- Admin pages are rendered by Astro with `noindex`, and the page script redirects to `/admin/login` unless `getAuthenticatorAssuranceLevel().currentLevel === 'aal2'`. This is convenience only; RLS is the real guard.
- Markdown is rendered on the server with `marked` + `sanitize-html` (allowlist), never `set:html` on raw input.

## Ownership
- Front end: `src/**`, `public/**`, `astro.config.mjs`, `package.json`, `package-lock.json`, `tsconfig.json`, `.env.example`
- Back end: `supabase/**`, `.github/workflows/backup.yml`, `docs/BACKUP.md`
- Security/testing: `tests/e2e/**`, `reports/**`
- Lead: `docs/PLAN.md`, `docs/CONTRACT.md`, `docs/PUBLISHING.md`, `README.md`, `.gitignore`
Changes to this contract go through the lead.
